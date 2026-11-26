import Link from "next/link";
import { connection } from "next/server";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth";
import { repo } from "@/lib/data";
import { addDays, formatDateShort, todayInMexico } from "@/lib/dates";
import { formatMXN } from "@/lib/format";

export default async function AdminHome() {
  await requireAdmin();
  await connection();
  const today = todayInMexico();
  const [cabins, upcoming, pending] = await Promise.all([
    repo.listCabins({ includeInactive: true }),
    repo.listBookings({ status: "confirmed", from: today, limit: 50 }),
    repo.listBookings({ status: "pending_payment", from: today, limit: 50 }),
  ]);
  const cabinName = new Map(cabins.map((c) => [c.id, c.name]));
  const next30 = upcoming.filter((b) => b.checkIn <= addDays(today, 30));
  const arrivalsToday = upcoming.filter((b) => b.checkIn === today);
  const pendingBalance = upcoming.reduce((s, b) => s + Math.max(0, b.total - b.amountPaid), 0);
  const attention = [...upcoming, ...pending].filter((b) => b.needsAttention);

  const stats = [
    { label: "Llegadas hoy", value: String(arrivalsToday.length) },
    { label: "Reservas próximos 30 días", value: String(next30.length) },
    { label: "Apartados sin pagar", value: String(pending.length) },
    { label: "Saldo por cobrar al llegar", value: formatMXN(pendingBalance) },
  ];

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-semibold text-pine">Resumen</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className="card animate-pop p-5" style={{ animationDelay: `${i * 80}ms` }}>
            <p className="text-sm text-muted">{s.label}</p>
            <p className="font-display mt-1 text-3xl font-semibold text-ink">{s.value}</p>
          </div>
        ))}
      </div>

      {attention.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">⚠️ Reservas que requieren atención</p>
          <ul className="mt-2 list-disc pl-5">
            {attention.map((b) => (
              <li key={b.id}>{b.code} — {b.notes}</li>
            ))}
          </ul>
        </div>
      )}

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Próximas llegadas</h2>
          <Link href="/admin/reservas" className="text-sm font-semibold text-clay hover:underline">Ver todas →</Link>
        </div>
        <div className="card mt-3 divide-y divide-line">
          {[...upcoming, ...pending].sort((a, b) => a.checkIn.localeCompare(b.checkIn)).slice(0, 10).map((b) => (
            <div key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm">
              <span className="w-32 font-semibold">{formatDateShort(b.checkIn)}</span>
              <span className="flex-1">{cabinName.get(b.cabinId)} · {b.guestName} · {b.guestsCount} pers.</span>
              <span className="font-mono text-xs text-muted">{b.code}</span>
              <BookingStatusBadge status={b.status} />
            </div>
          ))}
          {upcoming.length + pending.length === 0 && <p className="p-4 text-sm text-muted">Aún no hay reservas próximas.</p>}
        </div>
      </section>
    </div>
  );
}
