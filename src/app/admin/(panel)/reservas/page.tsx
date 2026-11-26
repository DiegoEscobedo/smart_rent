import { BookingStatusBadge } from "@/components/admin/status-badge";
import { requireAdmin } from "@/lib/auth";
import { repo } from "@/lib/data";
import { formatDateShort } from "@/lib/dates";
import { formatMXN, whatsappLink } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";
import { registerPaymentAction, setBookingStatusAction } from "../../actions";

const FILTERS: Array<{ key: string; label: string }> = [
  { key: "active", label: "Activas" },
  { key: "pending_payment", label: "Pendientes" },
  { key: "confirmed", label: "Confirmadas" },
  { key: "completed", label: "Completadas" },
  { key: "cancelled", label: "Canceladas" },
];

export default async function BookingsPage({ searchParams }: PageProps<"/admin/reservas">) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = FILTERS.some((f) => f.key === sp.estado) ? (sp.estado as BookingStatus | "active") : "active";
  const [bookings, cabins] = await Promise.all([repo.listBookings({ status: filter, limit: 300 }), repo.listCabins({ includeInactive: true })]);
  const cabinName = new Map(cabins.map((c) => [c.id, c.name]));

  return (
    <div>
      <h1 className="font-display text-3xl font-semibold text-pine">Reservas</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <a
            key={f.key}
            href={`?estado=${f.key}`}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${filter === f.key ? "bg-pine text-white" : "border border-line bg-paper hover:border-pine"}`}
          >
            {f.label}
          </a>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {bookings.length === 0 && <p className="text-sm text-muted">No hay reservas con este filtro.</p>}
        {bookings.map((b) => (
          <details key={b.id} className="card group p-4">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-mono text-xs text-muted">{b.code}</span>
              <span className="font-semibold">{formatDateShort(b.checkIn)} → {formatDateShort(b.checkOut)}</span>
              <span className="flex-1">{cabinName.get(b.cabinId)} · {b.guestName}</span>
              <span>{formatMXN(b.amountPaid)} / {formatMXN(b.total)}</span>
              <BookingStatusBadge status={b.status} />
              {b.needsAttention && <span title="Requiere atención">⚠️</span>}
            </summary>
            <div className="mt-4 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
              <div>
                <p className="label">Huésped</p>
                <p>{b.guestName}</p>
                <p className="text-muted">{b.guestEmail}</p>
                <a className="font-semibold text-whatsapp hover:underline" href={whatsappLink(b.guestPhone, `Hola ${b.guestName.split(" ")[0]}, te escribimos sobre tu reserva ${b.code}`)} target="_blank" rel="noopener noreferrer">
                  WhatsApp +{b.guestPhone}
                </a>
              </div>
              <div>
                <p className="label">Detalle</p>
                <p>{b.nights} noches · {b.guestsCount} huéspedes · origen: {b.source}</p>
                <p>Anticipo requerido: {formatMXN(b.depositAmount)}</p>
                {b.notes && <p className="mt-1 text-muted">{b.notes}</p>}
              </div>
              <div className="space-y-2">
                <p className="label">Acciones</p>
                <div className="flex flex-wrap gap-2">
                  {b.status !== "confirmed" && (
                    <form action={async () => { "use server"; await setBookingStatusAction(b.id, "confirmed"); }}>
                      <button className="btn-secondary px-3! py-1!">Confirmar</button>
                    </form>
                  )}
                  {b.status === "confirmed" && (
                    <form action={async () => { "use server"; await setBookingStatusAction(b.id, "completed"); }}>
                      <button className="btn-secondary px-3! py-1!">Completada</button>
                    </form>
                  )}
                  {b.status !== "cancelled" && (
                    <form action={async () => { "use server"; await setBookingStatusAction(b.id, "cancelled"); }}>
                      <button className="btn px-3! py-1! text-red-700 hover:bg-red-50">Cancelar</button>
                    </form>
                  )}
                </div>
                <form action={registerPaymentAction.bind(null, b.id)} className="flex gap-2">
                  <input name="amount" type="number" min="1" step="1" placeholder="Monto recibido" className="input py-1!" />
                  <button className="btn-secondary px-3! py-1!">Registrar pago</button>
                </form>
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
