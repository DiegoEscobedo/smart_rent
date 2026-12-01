import "server-only";
import { repo } from "./data";
import type { AuditEntry } from "./data/repo";

/**
 * Bitácora estructurada.
 *  - Cada evento sale como una línea JSON en los logs del servidor (Vercel los
 *    reenvía a un "log drain" para guardarlos más tiempo; ver docs/SEGURIDAD.md).
 *  - Los eventos de seguridad y las acciones de administración también se
 *    guardan en la tabla `audit_log` para poder investigar después.
 * Nunca registres contraseñas, tokens ni datos de tarjeta.
 */

type Level = "info" | "warn" | "error";
type Data = Record<string, unknown>;

function emit(level: Level, event: string, data: Data = {}) {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...data });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

async function persist(entry: AuditEntry) {
  try {
    await repo.audit(entry);
  } catch (e) {
    emit("error", "audit.write_failed", { message: e instanceof Error ? e.message : String(e) });
  }
}

export const log = {
  info: (event: string, data?: Data) => emit("info", event, data),
  warn: (event: string, data?: Data) => emit("warn", event, data),
  error: (event: string, data?: Data) => emit("error", event, data),

  /** Acción de un administrador (crear, editar, cancelar, registrar pago...). */
  async admin(actor: string, action: string, target: string | null, details: Data = {}) {
    emit("info", `admin.${action}`, { actor, target, ...details });
    await persist({ actor, action: `admin.${action}`, target, details });
  },

  /** Evento de seguridad (firma inválida, rate limit, login fallido...). */
  async security(event: string, details: Data = {}) {
    emit("warn", `security.${event}`, details);
    await persist({ actor: "sistema", action: `security.${event}`, target: null, details });
  },

  /** Evento de negocio importante (pago aplicado, reserva creada...). */
  async business(event: string, target: string | null, details: Data = {}) {
    emit("info", event, { target, ...details });
    await persist({ actor: "sistema", action: event, target, details });
  },
};
