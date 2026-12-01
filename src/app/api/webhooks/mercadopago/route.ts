import { after } from "next/server";
import { extendHoldForPendingPayment, registerPayment } from "@/lib/bookings";
import { isProduction, mercadoPago } from "@/lib/config";
import { repo } from "@/lib/data";
import { formatDateShort } from "@/lib/dates";
import { formatMXN } from "@/lib/format";
import { log } from "@/lib/log";
import { getPayment, verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { notifyOwner } from "@/lib/whatsapp/client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Notificaciones de Mercado Pago (Webhooks). Configura la URL
 * `https://TU-DOMINIO/api/webhooks/mercadopago` con el evento "Pagos".
 *
 * Defensa en dos capas:
 *  1. Firma `x-signature` (HMAC con la clave secreta del webhook). Obligatoria en producción.
 *  2. Nunca se confía en el cuerpo: el pago se consulta directamente a la API de
 *     Mercado Pago con nuestro token, y se registra de forma idempotente.
 */
export async function POST(request: Request) {
  if (!mercadoPago.accessToken) return new Response("Mercado Pago no configurado", { status: 503 });
  if (!mercadoPago.webhookSecret && isProduction) {
    log.error("mercadopago.webhook_secret_missing");
    return new Response("Webhook no configurado", { status: 503 });
  }

  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as { type?: string; action?: string; data?: { id?: string | number } };
  const type = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !/^\d{1,20}$/.test(dataId)) return new Response("ignorado", { status: 200 });

  if (mercadoPago.webhookSecret) {
    const valid = verifyWebhookSignature({
      signatureHeader: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId,
      secret: mercadoPago.webhookSecret,
    });
    if (!valid) {
      await log.security("webhook.mercadopago.invalid_signature", { dataId });
      return new Response("firma inválida", { status: 401 });
    }
  }

  const payment = await getPayment(dataId);
  const bookingId = payment.external_reference ?? "";
  if (!UUID_RE.test(bookingId)) return new Response("sin referencia", { status: 200 });
  const booking = await repo.getBookingById(bookingId);
  if (!booking) return new Response("reserva no encontrada", { status: 200 });

  // Sólo cuentan pagos en pesos; cualquier otra moneda queda para revisión.
  const status = payment.currency_id === "MXN" ? payment.status : `review_${payment.currency_id}_${payment.status}`;
  const { booking: updated, changed } = await registerPayment(booking, {
    provider: "mercadopago",
    providerPaymentId: String(payment.id),
    status,
    amount: payment.transaction_amount,
    raw: payment,
  });
  if (!changed) return new Response("ok", { status: 200 });

  if (status === "approved") {
    const cabin = await repo.getCabinById(booking.cabinId);
    after(() =>
      notifyOwner(
        `✅ Pago recibido ${updated.code}\n${cabin?.name ?? ""}\n${formatDateShort(updated.checkIn)} → ${formatDateShort(updated.checkOut)} · ${updated.guestsCount} pers.\n${updated.guestName} · +${updated.guestPhone}\nPagado ${formatMXN(updated.amountPaid)} de ${formatMXN(updated.total)}${updated.needsAttention ? "\n⚠️ REQUIERE ATENCIÓN: revisa la reserva en el panel" : ""}`,
      ),
    );
  } else if (status === "pending" || status === "in_process") {
    // OXXO / SPEI: el pago puede tardar; se extiende el apartado.
    await extendHoldForPendingPayment(updated);
  }

  return new Response("ok", { status: 200 });
}
