import Link from "next/link";
import { isDemoMode, site } from "@/lib/config";
import { whatsappLink } from "@/lib/format";

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.64-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.2 4.24-9.43 9.45-9.43a9.4 9.4 0 0 1 6.68 2.77 9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.44-9.45 9.44M20.1 3.9A11.3 11.3 0 0 0 12.05.55C5.77.55.66 5.66.66 11.94c0 2 .53 3.96 1.52 5.69L.57 23.45l5.95-1.56a11.36 11.36 0 0 0 5.43 1.38h.01c6.27 0 11.38-5.11 11.39-11.39 0-3.04-1.18-5.9-3.33-8.05" />
    </svg>
  );
}

export function TreeIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 2 6 10h3l-4 6h5v6h4v-6h5l-4-6h3z" />
    </svg>
  );
}

export function DemoBanner() {
  if (!isDemoMode) return null;
  return (
    <div className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900">
      <strong>Modo demo:</strong> datos de ejemplo en memoria. Conecta Supabase (ver README) para usar datos reales.
    </div>
  );
}

export function SiteHeader() {
  return (
    <>
      <DemoBanner />
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream md:bg-cream/90 md:backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-pine">
            <TreeIcon />
            <span className="font-display text-lg font-semibold">{site.name}</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm sm:gap-4">
            <Link href="/cabanas" className="rounded-full px-3 py-1.5 font-medium text-ink hover:bg-pine/5">
              Cabañas
            </Link>
            <Link href="/#como-reservar" className="hidden rounded-full px-3 py-1.5 font-medium text-ink hover:bg-pine/5 sm:inline">
              Cómo reservar
            </Link>
            <a
              href={whatsappLink(site.whatsappNumber, "Hola, quiero información de las cabañas")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp px-3! py-1.5!"
            >
              <WhatsAppIcon className="h-4 w-4" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          </nav>
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-pine text-cream/90">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-lg font-semibold text-cream">{site.name}</p>
          <p className="mt-2 text-sm text-cream/70">{site.tagline}.</p>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-cream">Reserva directo</p>
          <ul className="mt-2 space-y-1 text-cream/70">
            <li><Link href="/cabanas" className="hover:text-cream">Ver cabañas</Link></li>
            <li><Link href="/#preguntas" className="hover:text-cream">Preguntas frecuentes</Link></li>
            <li><Link href="/admin" className="hover:text-cream">Acceso administrador</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-cream">Contacto</p>
          <ul className="mt-2 space-y-1 text-cream/70">
            <li><a href={whatsappLink(site.whatsappNumber)} className="hover:text-cream">WhatsApp</a></li>
            <li><a href={`mailto:${site.email}`} className="hover:text-cream">{site.email}</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={whatsappLink(site.whatsappNumber, "Hola, quiero cotizar una cabaña")}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      className="fixed right-4 bottom-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lg shadow-black/20 transition hover:scale-105"
    >
      <WhatsAppIcon className="h-7 w-7" />
    </a>
  );
}
