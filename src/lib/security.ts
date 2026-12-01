import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { repo } from "./data";
import { log } from "./log";

/**
 * IP del cliente. En Vercel `x-real-ip` / `x-forwarded-for` los pone la
 * plataforma (el cliente no puede falsificar el primer valor). Detrás de otro
 * proxy, asegúrate de que sobrescriba estas cabeceras.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconocida";
}

/** Hash corto para registrar o limitar sin guardar datos personales en claro. */
export function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

export type RateLimitRule = { name: string; limit: number; windowSeconds: number };

export const RATE_LIMITS = {
  /** Reservas nuevas por IP. */
  bookingPerIp: { name: "booking:ip", limit: 5, windowSeconds: 60 * 60 },
  /** Intentos de inicio de sesión por IP. */
  loginPerIp: { name: "login:ip", limit: 10, windowSeconds: 15 * 60 },
  /** Intentos de inicio de sesión por cuenta (frena ataques distribuidos a un correo). */
  loginPerAccount: { name: "login:account", limit: 5, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimitRule>;

/** Devuelve true si se permite; registra en bitácora cuando se bloquea. */
export async function rateLimit(rule: RateLimitRule, identifier: string): Promise<boolean> {
  const key = `${rule.name}:${hashId(identifier)}`;
  const allowed = await repo.hitRateLimit(key, rule.limit, rule.windowSeconds);
  if (!allowed) {
    await log.security("ratelimit.blocked", { rule: rule.name, key });
  }
  return allowed;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Token de sesión del panel en modo demo, derivado de la contraseña. */
export function demoSessionToken(password: string): string {
  return createHmac("sha256", password).update("smart-rent:demo-admin:v1").digest("hex");
}

/**
 * Serializa JSON para incrustarlo en `<script type="application/ld+json">`.
 * `JSON.stringify` no escapa `<`, así que un texto con `</script>` cerraría la
 * etiqueta y permitiría inyectar HTML/JS (XSS).
 */
export function jsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
