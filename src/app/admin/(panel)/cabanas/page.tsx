import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { repo } from "@/lib/data";
import { formatMXN } from "@/lib/format";

export default async function AdminCabinsPage() {
  await requireAdmin();
  const cabins = await repo.listCabins({ includeInactive: true });
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold text-pine">Cabañas</h1>
        <Link href="/admin/cabanas/nueva" className="btn-primary">+ Nueva cabaña</Link>
      </div>
      <div className="card mt-6 divide-y divide-line">
        {cabins.map((c) => (
          <Link key={c.id} href={`/admin/cabanas/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm hover:bg-cream">
            <span className="flex-1 font-semibold">{c.name}</span>
            <span className="text-muted">{c.location}</span>
            <span>{formatMXN(c.basePrice)} / noche</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.isActive ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-600"}`}>
              {c.isActive ? "Publicada" : "Oculta"}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
