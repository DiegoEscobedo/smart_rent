import "server-only";
import { booking as bookingConfig } from "./config";
import { addDays, todayInMexico } from "./dates";
import { repo, UnavailableError } from "./data";
import { quoteStay, type QuoteResult } from "./pricing";
import type { Booking, Cabin, ISODate } from "./types";

/** Ventana de disponibilidad que se consulta para calendarios. */
export const AVAILABILITY_WINDOW_DAYS = 365;

export async function getAvailability(cabinId: string, today = todayInMexico()) {
  return repo.getBusyRanges(cabinId, today, addDays(today, AVAILABILITY_WINDOW_DAYS + 31));
}

/** Cotiza con disponibilidad en tiempo real. */
export async function quoteForCabin(cabin: Cabin, checkIn: ISODate, checkOut: ISODate, guests: number): Promise<QuoteResult> {
  const today = todayInMexico();
  const [rates, busy] = await Promise.all([
    repo.listSeasonalRates(cabin.id),
    repo.getBusyRanges(cabin.id, checkIn, checkOut),
  ]);
  return quoteStay({ cabin, rates, busy, checkIn, checkOut, guests, today, depositPercent: bookingConfig.depositPercent });
}

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sin 0/O/1/I para dictarlo por teléfono

export function generateBookingCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "SR-" + Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export type CreateBookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; message: string };

export async function createBooking(input: {
  cabin: Cabin;
  checkIn: ISODate;
  checkOut: ISODate;
  guests: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  notes?: string;
  source?: string;
}): Promise<CreateBookingResult> {
  const result = await quoteForCabin(input.cabin, input.checkIn, input.checkOut, input.guests);
  if (!result.ok) return { ok: false, message: result.error.message };
  const q = result.quote;

  try {
    const booking = await repo.createBooking({
      code: generateBookingCode(),
      cabinId: input.cabin.id,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      guestPhone: input.guestPhone,
      guestsCount: input.guests,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights: q.nights,
      subtotal: q.subtotal,
      extraGuestTotal: q.extraGuestTotal,
      cleaningFee: q.cleaningFee,
      total: q.total,
      depositAmount: q.deposit,
      source: input.source ?? "web",
      notes: input.notes ?? "",
      holdMinutes: bookingConfig.holdMinutes,
    });
    return { ok: true, booking };
  } catch (e) {
    if (e instanceof UnavailableError) {
      return { ok: false, message: "Lo sentimos, alguien acaba de apartar esas fechas. Elige otras por favor." };
    }
    throw e;
  }
}

/**
 * Registra un pago aprobado. Si la reserva había vencido y otra persona tomó
 * las fechas, se marca para revisión manual (reembolso o reubicación).
 */
export async function applyApprovedPayment(booking: Booking, amount: number): Promise<Booking> {
  const amountPaid = Math.round((booking.amountPaid + amount) * 100) / 100;
  if (booking.status === "confirmed" || booking.status === "completed") {
    return repo.updateBooking(booking.id, { amountPaid });
  }
  try {
    return await repo.updateBooking(booking.id, { status: "confirmed", amountPaid, holdExpiresAt: null });
  } catch (e) {
    if (!(e instanceof UnavailableError)) throw e;
    return repo.updateBooking(booking.id, {
      amountPaid,
      needsAttention: true,
      notes: `${booking.notes} [Pago recibido pero las fechas ya estaban ocupadas: reubicar o reembolsar]`.trim(),
    });
  }
}

/** Extiende el apartado cuando el pago quedó pendiente (OXXO, SPEI). */
export async function extendHoldForPendingPayment(booking: Booking): Promise<void> {
  if (booking.status !== "pending_payment") return;
  const until = new Date(Date.now() + bookingConfig.pendingPaymentHoldHours * 3_600_000).toISOString();
  if (!booking.holdExpiresAt || booking.holdExpiresAt < until) {
    await repo.updateBooking(booking.id, { holdExpiresAt: until });
  }
}
