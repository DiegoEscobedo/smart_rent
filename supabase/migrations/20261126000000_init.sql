-- Smart Rent: esquema inicial
-- Cabañas propias en Estado de México / CDMX con reservas directas,
-- pagos de anticipo (Mercado Pago) y bot de WhatsApp.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Administradores (usuarios de Supabase Auth con acceso al panel)
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cabañas
-- ---------------------------------------------------------------------------
create table public.cabins (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  location text not null,
  short_description text not null default '',
  description text not null default '',
  max_guests int not null check (max_guests > 0),
  included_guests int not null check (included_guests > 0),
  bedrooms int not null default 1,
  beds int not null default 1,
  bathrooms numeric(3, 1) not null default 1,
  base_price numeric(10, 2) not null check (base_price >= 0),
  weekend_price numeric(10, 2) check (weekend_price >= 0),
  extra_guest_fee numeric(10, 2) not null default 0 check (extra_guest_fee >= 0),
  cleaning_fee numeric(10, 2) not null default 0 check (cleaning_fee >= 0),
  min_nights int not null default 1 check (min_nights >= 1),
  amenities text[] not null default '{}',
  images text[] not null default '{}',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  check_in_time text not null default '15:00',
  check_out_time text not null default '12:00',
  house_rules text not null default '',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (included_guests <= max_guests)
);

create trigger cabins_updated_at before update on public.cabins
  for each row execute function public.set_updated_at();

-- Tarifas por temporada (Navidad, Semana Santa, puentes...). Fechas inclusivas.
create table public.seasonal_rates (
  id uuid primary key default gen_random_uuid(),
  cabin_id uuid not null references public.cabins (id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  nightly_price numeric(10, 2) not null check (nightly_price >= 0),
  min_nights int check (min_nights >= 1),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index seasonal_rates_cabin_idx on public.seasonal_rates (cabin_id, start_date);

-- Fechas bloqueadas manualmente (mantenimiento, uso personal, reservas de Airbnb...).
-- end_date es exclusiva, igual que check_out.
create table public.blocked_dates (
  id uuid primary key default gen_random_uuid(),
  cabin_id uuid not null references public.cabins (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text not null default '',
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
create index blocked_dates_cabin_idx on public.blocked_dates (cabin_id, start_date);

-- ---------------------------------------------------------------------------
-- Reservas
-- ---------------------------------------------------------------------------
create type public.booking_status as enum ('pending_payment', 'confirmed', 'cancelled', 'completed');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  cabin_id uuid not null references public.cabins (id) on delete restrict,
  guest_name text not null,
  guest_email text not null,
  guest_phone text not null,
  guests_count int not null check (guests_count > 0),
  check_in date not null,
  check_out date not null,
  nights int not null check (nights > 0),
  subtotal numeric(10, 2) not null,
  extra_guest_total numeric(10, 2) not null default 0,
  cleaning_fee numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  deposit_amount numeric(10, 2) not null,
  amount_paid numeric(10, 2) not null default 0,
  status public.booking_status not null default 'pending_payment',
  source text not null default 'web',
  notes text not null default '',
  needs_attention boolean not null default false,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  stay daterange generated always as (daterange(check_in, check_out, '[)')) stored,
  check (check_out > check_in),
  -- Imposible tener dos reservas activas que se traslapen en la misma cabaña.
  constraint bookings_no_overlap exclude using gist (cabin_id with =, stay with &&)
    where (status in ('pending_payment', 'confirmed'))
);
create index bookings_cabin_dates_idx on public.bookings (cabin_id, check_in);
create index bookings_status_idx on public.bookings (status, check_in);

create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  provider text not null,
  provider_payment_id text not null,
  status text not null,
  amount numeric(10, 2) not null,
  raw jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);

create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Crea una reserva de forma atómica: libera apartados vencidos, valida bloqueos
-- y deja que la restricción de exclusión impida traslapes.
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
begin
  update public.bookings
     set status = 'cancelled', notes = trim(notes || ' [apartado vencido]')
   where cabin_id = p_cabin_id
     and status = 'pending_payment'
     and hold_expires_at is not null
     and hold_expires_at < now();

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

-- Rangos ocupados de una cabaña (sin datos personales).
create or replace function public.cabin_busy_ranges(p_cabin_id uuid, p_from date, p_to date)
returns table (start_date date, end_date date)
language sql
stable
security definer
set search_path = public
as $$
  select check_in, check_out
    from public.bookings
   where cabin_id = p_cabin_id
     and check_out > p_from and check_in < p_to
     and (status = 'confirmed'
          or (status = 'pending_payment' and (hold_expires_at is null or hold_expires_at > now())))
  union all
  select start_date, end_date
    from public.blocked_dates
   where cabin_id = p_cabin_id
     and end_date > p_from and start_date < p_to
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- WhatsApp: estado de conversación del bot y bitácora de mensajes (CRM ligero)
-- ---------------------------------------------------------------------------
create table public.whatsapp_sessions (
  phone text primary key,
  contact_name text,
  state jsonb not null default '{}',
  human_until timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  direction text not null check (direction in ('in', 'out')),
  body text not null,
  wa_message_id text unique,
  created_at timestamptz not null default now()
);
create index whatsapp_messages_phone_idx on public.whatsapp_messages (phone, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- El servidor usa la service role key para operaciones públicas (crear
-- reservas, webhooks). Desde el navegador sólo se puede leer el catálogo.
-- ---------------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.cabins enable row level security;
alter table public.seasonal_rates enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_messages enable row level security;

create policy "admins se ven a sí mismos" on public.admins
  for select using (user_id = auth.uid());

create policy "catálogo público" on public.cabins
  for select using (is_active or public.is_admin());
create policy "admin gestiona cabañas" on public.cabins
  for all using (public.is_admin()) with check (public.is_admin());

create policy "tarifas públicas" on public.seasonal_rates
  for select using (true);
create policy "admin gestiona tarifas" on public.seasonal_rates
  for all using (public.is_admin()) with check (public.is_admin());

create policy "admin gestiona bloqueos" on public.blocked_dates
  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin gestiona reservas" on public.bookings
  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin ve pagos" on public.payments
  for select using (public.is_admin());
create policy "admin ve sesiones whatsapp" on public.whatsapp_sessions
  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin ve mensajes whatsapp" on public.whatsapp_messages
  for select using (public.is_admin());

revoke execute on function public.create_booking from public, anon, authenticated;
revoke execute on function public.cabin_busy_ranges from public, anon, authenticated;
grant execute on function public.create_booking to service_role;
grant execute on function public.cabin_busy_ranges to service_role;
