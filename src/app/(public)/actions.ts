"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createBooking, quoteForCabin } from "@/lib/bookings";
import { getCabin } from "@/lib/catalog";
import { isDemoMode, isMercadoPagoConfigured } from "@/lib/config";
import { repo } from "@/lib/data";
import { isValidISODate, formatDateShort } from "@/lib/dates";
import { formatMXN, normalizeMxPhone } from "@/lib/format";
import { createDepositCheckout } from "@/lib/payments/mercadopago";
import type { QuoteResult } from "@/lib/pricing";
import { notifyOwner } from "@/lib/whatsapp/client";
import { registerPayment } from "@/lib/bookings";
import { log } from "@/lib/log";
import { clientIp, hashId, RATE_LIMITS, rateLimit } from "@/lib/security";

const isoDate = z.string().refine(isValidISODate, "Fecha inválida");

export async function quoteAction(slug: string, checkIn: string, checkOut: string, guests: number): Promise<QuoteResult> {
  const parsed = z.object({ slug: z.string().max(100), checkIn: isoDate, checkOut: isoDate, guests: z.number().int().min(1).max(50) }).safeParse({
    slug,
    checkIn,
    checkOut,
    guests,
  });
  if (!parsed.success) return { ok: false, error: { code: "INVALID_DATES", message: "Revisa las fechas y el número de huéspedes." } };
  const cabin = await getCabin(parsed.data.slug);
  if (!cabin) return { ok: false, error: { code: "UNAVAILABLE", message: "Esta cabaña no está disponible." } };
  return quoteForCabin(cabin, parsed.data.checkIn, parsed.data.checkOut, parsed.data.guests);
}

export type BookingFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"guestName" | "guestEmail" | "guestPhone", string>>;
};

const bookingSchema = z.object({
  slug: z.string().max(100),
  checkIn: isoDate,
  checkOut: isoDate,
  guests: z.coerce.number().int().min(1).max(50),
  guestName: z.string().trim().min(3, "Escribe tu nombre completo").max(120),
  guestEmail: z.email("Correo inválido").max(200),
  guestPhone: z
    .string()
    .transform(normalizeMxPhone)
    .refine((p) => p.length >= 12 && p.length <= 15, "Escribe un teléfono a 10 dígitos"),
  notes: z.string().max(1000).optional().default(""),
});

export async function createBookingAction(_prev: BookingFormState, formData: FormData): Promise<BookingFormState> {
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: BookingFormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<BookingFormState["fieldErrors"]>;
      if (["guestName", "guestEmail", "guestPhone"].includes(key)) fieldErrors[key] ??= issue.message;
    }
    return { error: Object.keys(fieldErrors).length ? undefined : "Revisa los datos de tu reserva.", fieldErrors };
  }
  const data = parsed.data;
  const ip = await clientIp();
  if (!(await rateLimit(RATE_LIMITS.bookingPerIp, ip))) {
    return { error: "Has hecho demasiadas reservas seguidas. Intenta más tarde o escríbenos por WhatsApp." };
  }
  const cabin = await getCabin(data.slug);
  if (!cabin) return { error: "Esta cabaña no está disponible." };

  const result = await createBooking({
    cabin,
    checkIn: data.checkIn,
    checkOut: data.checkOut,
    guests: data.guests,
    guestName: data.guestName,
    guestEmail: data.guestEmail,
    guestPhone: data.guestPhone,
    notes: data.notes,
    source: "web",
  });
  if (!result.ok) return { error: result.message };

  const b = result.booking;
  await log.business("booking.created", b.code, { cabin: cabin.slug, nights: b.nights, total: b.total, ipHash: hashId(ip) });
  if (!isMercadoPagoConfigured) {
    // Sin pasarela: el encargado da seguimiento manual al anticipo.
    after(() =>
      notifyOwner(
        `🆕 Nueva reserva ${b.code}\n${cabin.name}\n${formatDateShort(b.checkIn)} → ${formatDateShort(b.checkOut)} · ${b.guestsCount} pers.\n${b.guestName} · +${b.guestPhone}\nTotal ${formatMXN(b.total)} · anticipo ${formatMXN(b.depositAmount)} (pendiente)`,
      ),
    );
  }
  redirect(`/reserva/${b.code}`);
}

/** Crea la preferencia de Mercado Pago y manda al huésped a pagar. */
export async function startPaymentAction(code: string) {
  const booking = await repo.getBookingByCode(String(code).slice(0, 20));
  if (!booking || booking.status !== "pending_payment") redirect(`/reserva/${code}`);
  const cabin = await repo.getCabinById(booking.cabinId);
  if (!cabin || !isMercadoPagoConfigured) redirect(`/reserva/${code}`);
  const url = await createDepositCheckout(booking, cabin);
  redirect(url);
}

/** Sólo en modo demo: simula que el anticipo se pagó. */
export async function simulatePaymentAction(code: string) {
  if (!isDemoMode) throw new Error("No disponible");
  const booking = await repo.getBookingByCode(String(code).slice(0, 20));
  if (booking && booking.status === "pending_payment") {
    await registerPayment(booking, {
      provider: "demo",
      providerPaymentId: `demo-${booking.id}`,
      status: "approved",
      amount: booking.depositAmount - booking.amountPaid,
    });
  }
  redirect(`/reserva/${code}?pago=ok`);
}
