import Link from "next/link";
import { notFound } from "next/navigation";
import { CabinForm } from "@/components/admin/cabin-form";
import { requireAdmin } from "@/lib/auth";
import { repo } from "@/lib/data";
import { formatDateShort } from "@/lib/dates";
import { formatMXN } from "@/lib/format";
import {
  addBlockAction,
  addSeasonalRateAction,
  deleteBlockAction,
  deleteSeasonalRateAction,
  saveCabinAction,
} from "../../../actions";

export default async function EditCabinPage({ params }: PageProps<"/admin/cabanas/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const cabin = await repo.getCabinById(id);
  if (!cabin) notFound();
  const [rates, blocks] = await Promise.all([repo.listSeasonalRates(id), repo.listBlocks(id)]);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold text-pine">{cabin.name}</h1>
        <Link href={`/cabanas/${cabin.slug}`} className="text-sm font-semibold text-clay hover:underline">Ver en el sitio ↗</Link>
      </div>

      <CabinForm cabin={cabin} action={saveCabinAction.bind(null, cabin.id)} />

      <section>
        <h2 className="text-lg font-semibold">Tarifas por temporada</h2>
        <p className="text-sm text-muted">Navidad, Semana Santa, puentes… Tienen prioridad sobre la tarifa base y la de fin de semana.</p>
        <div className="card mt-3 divide-y divide-line text-sm">
          {rates.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 p-3">
              <span className="flex-1 font-semibold">{r.name}</span>
              <span>{formatDateShort(r.startDate)} – {formatDateShort(r.endDate)}</span>
              <span>{formatMXN(r.nightlyPrice)} / noche</span>
              <span className="text-muted">{r.minNights ? `mín. ${r.minNights} noches` : ""}</span>
              <form action={deleteSeasonalRateAction.bind(null, r.id)}>
                <button className="text-red-700 hover:underline">Eliminar</button>
              </form>
            </div>
          ))}
          <form action={addSeasonalRateAction.bind(null, cabin.id)} className="grid gap-2 p-3 sm:grid-cols-6">
            <input name="name" placeholder="Nombre" className="input sm:col-span-2" required />
            <input name="startDate" type="date" className="input" required aria-label="Desde" />
            <input name="endDate" type="date" className="input" required aria-label="Hasta (inclusive)" />
            <input name="nightlyPrice" type="number" min="0" placeholder="Precio" className="input" required />
            <input name="minNights" type="number" min="1" placeholder="Mín. noches" className="input" />
            <button className="btn-secondary sm:col-span-6 sm:justify-self-start">+ Agregar temporada</button>
          </form>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Fechas bloqueadas</h2>
        <p className="text-sm text-muted">Mantenimiento, uso personal o reservas tomadas por fuera (Airbnb, Booking…).</p>
        <div className="card mt-3 divide-y divide-line text-sm">
          {blocks.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center gap-4 p-3">
              <span className="font-semibold">{formatDateShort(b.start)} → {formatDateShort(b.end)}</span>
              <span className="flex-1 text-muted">{b.reason}</span>
              <form action={deleteBlockAction.bind(null, b.id)}>
                <button className="text-red-700 hover:underline">Quitar</button>
              </form>
            </div>
          ))}
          <form action={addBlockAction.bind(null, cabin.id)} className="grid gap-2 p-3 sm:grid-cols-4">
            <input name="start" type="date" className="input" required aria-label="Desde" />
            <input name="end" type="date" className="input" required aria-label="Hasta (día de salida)" />
            <input name="reason" placeholder="Motivo" className="input" />
            <button className="btn-secondary">+ Bloquear fechas</button>
          </form>
        </div>
      </section>
    </div>
  );
}
