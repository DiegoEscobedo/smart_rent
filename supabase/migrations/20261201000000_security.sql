-- Smart Rent: endurecimiento de seguridad
--  1. Pagos atómicos: amount_paid = suma de pagos aprobados (sin doble conteo
--     cuando llegan webhooks repetidos o en paralelo).
--  2. Límite de peticiones (rate limit) en base de datos, compartido entre
--     instancias serverless.
--  3. Tope de apartados activos por teléfono (evita acaparar el calendario).
--  4. Bitácora de auditoría (quién hizo qué y cuándo).

-- ---------------------------------------------------------------------------
-- 1. Pagos
-- ---------------------------------------------------------------------------
create or replace function public.record_payment(
  p_booking_id uuid,
  p_provider text,
  p_provider_payment_id text,
  p_status text,
  p_amount numeric,
  p_raw jsonb
)
returns table (changed boolean, amount_paid numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text;
  v_paid numeric;
begin
  -- Serializa el procesamiento de pagos de la misma reserva.
  perform 1 from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;

  select status into v_prev
    from public.payments
   where provider = p_provider and provider_payment_id = p_provider_payment_id;

  insert into public.payments (booking_id, provider, provider_payment_id, status, amount, raw)
  values (p_booking_id, p_provider, p_provider_payment_id, p_status, p_amount, coalesce(p_raw, '{}'::jsonb))
  on conflict (provider, provider_payment_id) do update
     set status = excluded.status, amount = excluded.amount, raw = excluded.raw;

  select coalesce(sum(p.amount), 0) into v_paid
    from public.payments p
   where p.booking_id = p_booking_id and p.status = 'approved';

  update public.bookings b set amount_paid = v_paid where b.id = p_booking_id;

  return query select (v_prev is distinct from p_status), v_paid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Rate limit (ventana fija). La llave llega ya cifrada con SHA-256 desde la
--    app, así no se guardan IPs ni correos en claro.
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count int not null
);

create or replace function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update
     set count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end,
         window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning r.count into v_count;

  -- Limpieza oportunista de ventanas viejas.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_count <= p_limit;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Tope de apartados activos por teléfono
-- ---------------------------------------------------------------------------
create or replace function public.create_booking(
  p_code text,
  p_cabin_id uuid,
  p_guest_name text,
  p_guest_email text,
  p_guest_phone text,
  p_guests_count int,
  p_check_in date,
  p_check_out date,
  p_nights int,
  p_subtotal numeric,
  p_extra_guest_total numeric,
  p_cleaning_fee numeric,
  p_total numeric,
  p_deposit_amount numeric,
  p_source text,
  p_notes text,
  p_hold_minutes int
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  c_max_holds_per_phone constant int := 2;
begin
  update public.bookings
     set status = 'cancelled', notes = trim(notes || ' [apartado vencido]')
   where cabin_id = p_cabin_id
     and status = 'pending_payment'
     and hold_expires_at is not null
     and hold_expires_at < now();

  if (select count(*) from public.bookings
       where guest_phone = p_guest_phone
         and status = 'pending_payment'
         and hold_expires_at > now()) >= c_max_holds_per_phone then
    raise exception 'TOO_MANY_HOLDS' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.blocked_dates
     where cabin_id = p_cabin_id
       and daterange(start_date, end_date, '[)') && daterange(p_check_in, p_check_out, '[)')
  ) then
    raise exception 'UNAVAILABLE' using errcode = 'P0001';
  end if;

  begin
    insert into public.bookings (
      code, cabin_id, guest_name, guest_email, guest_phone, guests_count,
      check_in, check_out, nights, subtotal, extra_guest_total, cleaning_fee,
      total, deposit_amount, source, notes, hold_expires_at
    ) values (
      p_code, p_cabin_id, p_guest_name, p_guest_email, p_guest_phone, p_guests_count,
      p_check_in, p_check_out, p_nights, p_subtotal, p_extra_guest_total, p_cleaning_fee,
      p_total, p_deposit_amount, p_source, coalesce(p_notes, ''),
      case when p_hold_minutes is null then null else now() + make_interval(mins => p_hold_minutes) end
    )
    returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'UNAVAILABLE' using errcode = 'P0001';
  end;

  return v_booking;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Bitácora de auditoría (sólo se agrega; nadie la edita desde la app)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text,
  ip_hash text,
  details jsonb not null default '{}'
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_action_idx on public.audit_log (action, at desc);

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
alter table public.rate_limits enable row level security;
alter table public.audit_log enable row level security;

create policy "admin lee bitácora" on public.audit_log
  for select using (public.is_admin());

revoke execute on function public.record_payment from public, anon, authenticated;
revoke execute on function public.hit_rate_limit from public, anon, authenticated;
revoke execute on function public.create_booking from public, anon, authenticated;
grant execute on function public.record_payment to service_role;
grant execute on function public.hit_rate_limit to service_role;
grant execute on function public.create_booking to service_role;
