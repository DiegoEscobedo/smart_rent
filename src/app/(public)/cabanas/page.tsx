import type { Metadata } from "next";
import { CabinCard } from "@/components/cabin-card";
import { Reveal } from "@/components/motion";
import { getActiveCabins } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Cabañas en renta cerca de la CDMX",
  description: "Todas nuestras cabañas en Valle de Bravo, Malinalco, La Marquesa y Ajusco con precios y disponibilidad en línea.",
};

export default function CabinsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <Reveal>
        <p className="text-sm font-semibold tracking-widest text-clay uppercase">Reserva directo</p>
        <h1 className="font-display mt-2 text-4xl font-semibold text-pine sm:text-5xl">Nuestras cabañas</h1>
        <p className="mt-2 max-w-2xl text-muted">Elige tu cabaña, revisa el calendario y aparta tus fechas con anticipo. Sin comisiones de plataformas.</p>
      </Reveal>
      <CabinGrid />
    </div>
  );
}

async function CabinGrid() {
  const cabins = await getActiveCabins();
  return (
    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {cabins.map((c, i) => (
        <Reveal key={c.id} delay={(i % 3) * 120}>
          <CabinCard cabin={c} />
        </Reveal>
      ))}
    </div>
  );
}
