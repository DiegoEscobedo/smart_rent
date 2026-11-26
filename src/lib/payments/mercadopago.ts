import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mercadoPago, site } from "../config";
import type { Booking, Cabin } from "../types";

const API = "https://api.mercadopago.com";

async function mpFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!mercadoPago.accessToken) throw new Error("Mercado Pago no está configurado");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${mercadoPago.accessToken}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Mercado Pago ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

/**
 * Crea una preferencia de Checkout Pro por el anticipo y devuelve la URL de pago.
 * Checkout Pro acepta tarjeta, OXXO, SPEI y saldo de Mercado Pago.
 */
export async function createDepositCheckout(booking: Booking, cabin: Cabin): Promise<string> {
  const amountDue = Math.max(0, booking.depositAmount - booking.amountPaid);
  const bookingUrl = `${site.url}/reserva/${booking.code}`;
  const pref = await mpFetch<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": `${booking.id}-${amountDue}` },
    body: JSON.stringify({
      items: [
        {
          id: booking.code,
          title: `Anticipo ${cabin.name} (${booking.checkIn} a ${booking.checkOut})`,
          quantity: 1,
          unit_price: amountDue,
          currency_id: "MXN",
        },
      ],
      payer: { name: booking.guestName, email: booking.guestEmail },
      external_reference: booking.id,
      back_urls: { success: bookingUrl, pending: bookingUrl, failure: bookingUrl },
      auto_return: "approved",
      notification_url: `${site.url}/api/webhooks/mercadopago`,
      statement_descriptor: site.name.slice(0, 22),
      expires: true,
      expiration_date_to: booking.holdExpiresAt ?? undefined,
    }),
  });
  return pref.init_point;
}

export type MPPayment = {
  id: number;
  status: "approved" | "pending" | "in_process" | "authorized" | "rejected" | "cancelled" | "refunded" | "charged_back";
  status_detail: string;
  transaction_amount: number;
  currency_id: string;
  external_reference: string | null;
  payment_method_id: string;
};

export function getPayment(id: string): Promise<MPPayment> {
  return mpFetch<MPPayment>(`/v1/payments/${encodeURIComponent(id)}`);
}

/**
 * Valida la firma `x-signature` de los webhooks de Mercado Pago.
 * Formato: "ts=1704908010,v1=<hmac-sha256>" sobre
 * "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
 */
export function verifyWebhookSignature(params: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string;
  secret: string;
}): boolean {
  const { signatureHeader, requestId, dataId, secret } = params;
  if (!signatureHeader) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  let manifest = `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(v1, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
