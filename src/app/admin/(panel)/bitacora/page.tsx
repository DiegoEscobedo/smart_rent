import { requireAdmin } from "@/lib/auth";
import { repo } from "@/lib/data";

const LABELS: Record<string, string> = {
  "admin.login": "Inicio de sesión",
  "admin.booking.status": "Cambio de estado de reserva",
  "admin.payment.manual": "Pago manual registrado",
  "admin.cabin.create": "Cabaña creada",
  "admin.cabin.update": "Cabaña editada",
  "admin.rate.create": "Temporada agregada",
  "admin.rate.delete": "Temporada eliminada",
  "admin.block.create": "Fechas bloqueadas",
  "admin.block.delete": "Bloqueo eliminado",
  "booking.created": "Reserva creada",
  "payment.recorded": "Pago registrado",
  "payment.dates_taken": "Pago con fechas ocupadas",
  "security.login.failed": "Login fallido",
  "security.ratelimit.blocked": "Bloqueado por exceso de intentos",
  "security.webhook.mercadopago.invalid_signature": "Webhook de pago con firma inválida",
  "security.webhook.whatsapp.invalid_signature": "Webhook de WhatsApp con firma inválida",
};

export default async function AuditPage() {
  await requireAdmin();
  const entries = await repo.listAudit(200);
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold text-pine">Bitácora</h1>
      <p className="mt-1 text-sm text-muted">Últimos 200 eventos de seguridad, pagos y acciones de administración.</p>
      <div className="card mt-6 divide-y divide-line text-sm">
        {entries.length === 0 && <p className="p-4 text-muted">Sin eventos todavía.</p>}
        {entries.map((e, i) => {
          const isSecurity = e.action.startsWith("security.");
          return (
            <div key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 p-3">
              <time className="w-44 font-mono text-xs text-muted" dateTime={e.at}>
                {new Date(e.at).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })}
              </time>
              <span className={`font-semibold ${isSecurity ? "text-red-700" : "text-ink"}`}>{LABELS[e.action] ?? e.action}</span>
              {e.target && <span className="font-mono text-xs text-muted">{e.target}</span>}
              <span className="text-xs text-muted">por {e.actor}</span>
              {e.details && Object.keys(e.details).length > 0 && (
                <code className="w-full truncate text-xs text-muted">{JSON.stringify(e.details)}</code>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
