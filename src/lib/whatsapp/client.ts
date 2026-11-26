import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { whatsapp } from "../config";
import { repo } from "../data";

/** Envía un mensaje de texto por la API de WhatsApp Cloud (Meta). */
export async function sendWhatsAppText(to: string, body: string): Promise<boolean> {
  if (!whatsapp.accessToken || !whatsapp.phoneNumberId) {
    console.info(`[whatsapp:demo] → ${to}: ${body}`);
    await repo.logWhatsAppMessage({ phone: to, direction: "out", body });
    return false;
  }
  const res = await fetch(`https://graph.facebook.com/${whatsapp.graphVersion}/${whatsapp.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${whatsapp.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: true, body },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    console.error(`[whatsapp] Error ${res.status} enviando a ${to}: ${await res.text()}`);
    return false;
  }
  await repo.logWhatsAppMessage({ phone: to, direction: "out", body });
  return true;
}

/**
 * Avisa al encargado. Nota: fuera de la ventana de 24 h de WhatsApp los
 * mensajes de texto libre no se entregan; para avisos garantizados hay que
 * registrar una plantilla en Meta (ver README).
 */
export async function notifyOwner(body: string): Promise<void> {
  if (!whatsapp.ownerPhone) {
    console.info(`[aviso al encargado] ${body}`);
    return;
  }
  await sendWhatsAppText(whatsapp.ownerPhone, body);
}

/** Valida la cabecera X-Hub-Signature-256 que firma Meta con el App Secret. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const received = Buffer.from(header.slice(7), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
