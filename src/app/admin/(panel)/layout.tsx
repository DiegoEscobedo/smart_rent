import Link from "next/link";
import { Suspense } from "react";
import { DemoBanner, TreeIcon } from "@/components/site-chrome";
import { requireAdmin } from "@/lib/auth";
import { logoutAction } from "../actions";

// El panel siempre depende de la sesión: se permite que bloquee la navegación.
export const instant = false;

const NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/reservas", label: "Reservas" },
  { href: "/admin/cabanas", label: "Cabañas" },
  { href: "/admin/whatsapp", label: "WhatsApp" },
  { href: "/admin/bitacora", label: "Bitácora" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream">
      <DemoBanner />
      <header className="border-b border-line bg-pine text-cream">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2 font-semibold">
            <TreeIcon className="h-5 w-5" /> Panel
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-full px-3 py-1 hover:bg-white/10">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/" className="text-cream/80 hover:text-cream">Ver sitio ↗</Link>
            <Suspense>
              <AdminBadge />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Suspense fallback={<div className="card h-64 animate-pulse" />}>{children}</Suspense>
      </main>
    </div>
  );
}

async function AdminBadge() {
  const admin = await requireAdmin();
  return (
    <form action={logoutAction} className="flex items-center gap-2">
      <span className="hidden text-cream/70 sm:inline">{admin.email}</span>
      <button className="rounded-full border border-white/20 px-3 py-1 hover:bg-white/10">Salir</button>
    </form>
  );
}
