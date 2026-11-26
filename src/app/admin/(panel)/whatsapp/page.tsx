import { requireAdmin } from "@/lib/auth";
import { isWhatsAppConfigured } from "@/lib/config";
import { repo } from "@/lib/data";
import { whatsappLink } from "@/lib/format";

export default async function WhatsAppPage() {
  await requireAdmin();
  const contacts = await repo.listWhatsAppContacts(100);
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold text-pine">Contactos de WhatsApp</h1>
      <p className="mt-1 text-sm text-muted">
        Personas que han escrito al bot. Úsalo como lista de prospectos para dar seguimiento.
        {!isWhatsAppConfigured && " (WhatsApp Cloud API aún no está configurada: ver README)"}
      </p>
      <div className="card mt-6 divide-y divide-line text-sm">
        {contacts.length === 0 && <p className="p-4 text-muted">Aún no hay conversaciones.</p>}
        {contacts.map((c) => {
          const human = c.humanUntil && c.humanUntil > new Date().toISOString();
          return (
            <div key={c.phone} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
              <span className="w-48 font-semibold">{c.contactName ?? "Sin nombre"}</span>
              <span className="flex-1 truncate text-muted">{c.lastMessage}</span>
              {human && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Pidió asesor</span>}
              <a href={whatsappLink(c.phone)} target="_blank" rel="noopener noreferrer" className="font-semibold text-whatsapp hover:underline">
                +{c.phone}
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
