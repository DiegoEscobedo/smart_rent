import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Pruebas del esquema real (migraciones + seed) en un Postgres embebido.
 * Se simulan los esquemas y roles que Supabase ya trae (auth.users, auth.uid(),
 * anon, authenticated, service_role) y los permisos por defecto de Supabase,
 * para comprobar que RLS es lo que protege los datos.
 */
const CABIN = "00000000-0000-4000-8000-000000000001";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist, pgcrypto } });
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create role anon; create role authenticated; create role service_role;
    -- auth.uid() lee el usuario "en sesión" de una variable, como lo haría Supabase con el JWT.
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  const dir = join(__dirname, "..", "migrations");
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), "utf8"));
  await db.exec(readFileSync(join(__dirname, "..", "seed.sql"), "utf8"));
  // Permisos por defecto de Supabase: anon/authenticated tienen acceso a las tablas;
  // lo que los limita es RLS.
  await db.exec(`
    grant usage on schema public to anon, authenticated, service_role;
    grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  `);
});

const book = (code: string, checkIn: string, checkOut: string, phone = "525512345678") =>
  db.query<{ id: string; code: string }>(
    `select id, code from public.create_booking($1, $2, 'Ana', 'a@b.c', $3, 2, $4, $5, 2, 4800, 0, 450, 5250, 2625, 'web', '', 60)`,
    [code, CABIN, phone, checkIn, checkOut],
  );

async function asRole<T>(role: "anon" | "authenticated", uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set test.uid = '${uid ?? ""}'; set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set test.uid = '';`);
  }
}

describe("reservas", () => {
  it("impide traslapes, respeta bloqueos y permite salida/llegada el mismo día", async () => {
    await book("T-A", "2027-02-01", "2027-02-03", "525500000001");
    await expect(book("T-B", "2027-02-02", "2027-02-04", "525500000002")).rejects.toThrow("UNAVAILABLE");
    await expect(book("T-C", "2027-02-03", "2027-02-05", "525500000003")).resolves.toBeTruthy();
    await db.exec(`insert into public.blocked_dates (cabin_id, start_date, end_date) values ('${CABIN}', '2027-03-01', '2027-03-03')`);
    await expect(book("T-D", "2027-03-02", "2027-03-04", "525500000004")).rejects.toThrow("UNAVAILABLE");
  });

  it("limita los apartados activos por teléfono (anti acaparamiento)", async () => {
    const phone = "525599999999";
    await book("T-H1", "2027-04-01", "2027-04-02", phone);
    await book("T-H2", "2027-04-05", "2027-04-06", phone);
    await expect(book("T-H3", "2027-04-10", "2027-04-11", phone)).rejects.toThrow("TOO_MANY_HOLDS");
  });
});

describe("pagos atómicos", () => {
  it("no cuenta dos veces el mismo pago y suma sólo pagos aprobados", async () => {
    const { rows } = await book("T-P", "2027-05-01", "2027-05-03", "525500000010");
    const id = rows[0].id;
    const record = (pid: string, status: string, amount: number) =>
      db.query<{ changed: boolean; amount_paid: string }>(`select * from public.record_payment($1, 'mercadopago', $2, $3, $4, '{}')`, [id, pid, status, amount]);

    expect((await record("1", "pending", 2625)).rows[0]).toMatchObject({ changed: true });
    expect(Number((await record("1", "approved", 2625)).rows[0].amount_paid)).toBe(2625);
    // Webhook repetido: no cambia nada.
    const again = (await record("1", "approved", 2625)).rows[0];
    expect(again.changed).toBe(false);
    expect(Number(again.amount_paid)).toBe(2625);
    // Un segundo pago distinto sí suma; un reembolso lo descuenta.
    expect(Number((await record("2", "approved", 1000)).rows[0].amount_paid)).toBe(3625);
    expect(Number((await record("2", "refunded", 1000)).rows[0].amount_paid)).toBe(2625);
    const { rows: b } = await db.query<{ amount_paid: string }>(`select amount_paid from public.bookings where id = $1`, [id]);
    expect(Number(b[0].amount_paid)).toBe(2625);
  });
});

describe("rate limit", () => {
  it("bloquea al superar el límite dentro de la ventana", async () => {
    const hit = async () => (await db.query<{ ok: boolean }>(`select public.hit_rate_limit('k1', 3, 60) as ok`)).rows[0].ok;
    expect([await hit(), await hit(), await hit(), await hit()]).toEqual([true, true, true, false]);
  });
});

describe("RLS con la llave pública (anon)", () => {
  it("no deja leer reservas, pagos, bitácora ni conversaciones de WhatsApp", async () => {
    for (const table of ["bookings", "payments", "audit_log", "whatsapp_sessions", "whatsapp_messages", "blocked_dates", "admins", "rate_limits"]) {
      const { rows } = await asRole("anon", null, () => db.query(`select * from public.${table}`));
      expect(rows, table).toHaveLength(0);
    }
  });

  it("sólo muestra cabañas publicadas", async () => {
    await db.exec(`update public.cabins set is_active = false where slug = 'cabana-ajusco'`);
    const { rows } = await asRole("anon", null, () => db.query<{ slug: string }>(`select slug from public.cabins`));
    expect(rows.map((r) => r.slug)).not.toContain("cabana-ajusco");
    await db.exec(`update public.cabins set is_active = true where slug = 'cabana-ajusco'`);
  });

  it("no deja modificar precios ni ejecutar funciones internas", async () => {
    await asRole("anon", null, () => db.query(`update public.cabins set base_price = 1 where slug = 'cabana-ajusco'`));
    const { rows } = await db.query<{ base_price: string }>(`select base_price from public.cabins where slug = 'cabana-ajusco'`);
    expect(Number(rows[0].base_price)).toBe(1600);
    await expect(asRole("anon", null, () => db.query(`select public.record_payment(gen_random_uuid(), 'x', 'y', 'approved', 1, '{}')`))).rejects.toThrow(/permission denied/);
    await expect(asRole("anon", null, () => db.query(`select * from public.create_booking('X', '${CABIN}', 'a', 'b', 'c', 1, '2027-09-01', '2027-09-02', 1, 1, 0, 0, 1, 1, 'web', '', 60)`))).rejects.toThrow(/permission denied/);
  });
});

describe("escalamiento a administrador (prueba: registrarse con role=admin)", () => {
  const attacker = "11111111-1111-4111-8111-111111111111";
  const owner = "22222222-2222-4222-8222-222222222222";

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${attacker}', 'atacante@x.com'), ('${owner}', 'dueno@x.com')`);
    await db.exec(`insert into public.admins (user_id) values ('${owner}')`);
  });

  it("un usuario registrado no puede agregarse a la tabla de administradores", async () => {
    await expect(asRole("authenticated", attacker, () => db.query(`insert into public.admins (user_id) values ('${attacker}')`))).rejects.toThrow(
      /row-level security/,
    );
    const { rows } = await asRole("authenticated", attacker, () => db.query<{ a: boolean }>(`select public.is_admin() as a`));
    expect(rows[0].a).toBe(false);
  });

  it("un usuario registrado no ve reservas; el administrador sí", async () => {
    const attackerRows = await asRole("authenticated", attacker, () => db.query(`select * from public.bookings`));
    expect(attackerRows.rows).toHaveLength(0);
    const ownerRows = await asRole("authenticated", owner, () => db.query(`select * from public.bookings`));
    expect(ownerRows.rows.length).toBeGreaterThan(0);
  });
});
