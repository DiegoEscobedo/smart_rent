import { after } from "next/server";
import { applyApprovedPayment, extendHoldForPendingPayment } from "@/lib/bookings";
import { mercadoPago } from "@/lib/config";
import { repo } from "@/lib/data";
import { formatDateShort } from "@/lib/dates";
import { formatMXN } from "@/lib/format";
import { getPayment, verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { notifyOwner } from "@/lib/whatsapp/client";

/**
 * Notificaciones de Mercado Pago (Webhooks). Configura la URL
 * `https://TU-DOMINIO/api/webhooks/mercadopago` con el evento "Pagos".
 */
export async function POST(request: Request) {
  if (!mercadoPago.accessToken) return new Response("Mercado Pago no configurado", { status: 503 });

  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as { type?: string; action?: string; data?: { id?: string | number } };
  const type = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !dataId) return new Response("ignorado", { status: 200 });

  if (mercadoPago.webhookSecret) {
    const valid = verifyWebhookSignature({
      signatureHeader: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId,
      secret: mercadoPago.webhookSecret,
    });
    if (!valid) return new Response("firma inválida", { status: 401 });
  }

  // Nunca confiar en el cuerpo del webhook: se consulta el pago directamente a Mercado Pago.
  const payment = await getPayment(dataId);
  if (!payment.external_reference) return new Response("sin referencia", { status: 200 });
  const booking = await repo.getBookingById(payment.external_reference);
  if (!booking) return new Response("reserva no encontrada", { status: 200 });

  const { alreadyProcessed } = await repo.upsertPayment({
    bookingId: booking.id,
    provider: "mercadopago",
    providerPaymentId: String(payment.id),
    status: payment.status,
    amount: payment.transaction_amount,
    raw: payment,
  });
  if (alreadyProcessed) return new Response("ok", { status: 200 });

  if (payment.status === "approved") {
    const updated = await applyApprovedPayment(booking, payment.transaction_amount);
    const cabin = await repo.getCabinById(booking.cabinId);
    after(() =>
      notifyOwner(
        `✅ Anticipo recibido ${updated.code}\n${cabin?.name ?? ""}\n${formatDateShort(updated.checkIn)} → ${formatDateShort(updated.checkOut)} · ${updated.guestsCount} pers.\n${updated.guestName} · +${updated.guestPhone}\nPagado ${formatMXN(updated.amountPaid)} de ${formatMXN(updated.total)}${updated.needsAttention ? "\n⚠️ REQUIERE ATENCIÓN: fechas ocupadas" : ""}`,
      ),
    );
  } else if (payment.status === "pending" || payment.status === "in_process") {
    // OXXO / SPEI: el pago puede tardar; se extiende el apartado.
    await extendHoldForPendingPayment(booking);
  }

  return new Response("ok", { status: 200 });
}
