"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { createBookingAction, quoteAction, type BookingFormState } from "@/app/(public)/actions";
import { addDays, formatDateShort } from "@/lib/dates";
import { formatMXN } from "@/lib/format";
import type { QuoteResult } from "@/lib/pricing";
import type { DateRange, ISODate } from "@/lib/types";
import { AvailabilityCalendar } from "./availability-calendar";

type Props = {
  slug: string;
  maxGuests: number;
  includedGuests: number;
  basePrice: number;
  busy: DateRange[];
  today: ISODate;
  depositPercent: number;
  initial: { checkIn: ISODate | null; checkOut: ISODate | null; guests: number };
};

export function BookingWidget({ slug, maxGuests, includedGuests, basePrice, busy, today, depositPercent, initial }: Props) {
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [checkOut, setCheckOut] = useState(initial.checkOut);
  const [guests, setGuests] = useState(Math.min(Math.max(1, initial.guests), maxGuests));
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [quoting, startQuote] = useTransition();
  const [formState, formAction, submitting] = useActionState<BookingFormState, FormData>(createBookingAction, {});

  useEffect(() => {
    if (!checkIn || !checkOut) return;
    let cancelled = false;
    startQuote(async () => {
      const result = await quoteAction(slug, checkIn, checkOut, guests);
      if (!cancelled) setQuote(result);
    });
    return () => {
      cancelled = true;
    };
  }, [slug, checkIn, checkOut, guests]);

  const ready = quote?.ok === true && checkIn && checkOut;

  return (
    <div className="card p-5 shadow-xl shadow-pine/10">
      <p className="text-sm text-muted">
        Desde <span className="font-display text-2xl font-semibold text-ink">{formatMXN(basePrice)}</span> / noche
      </p>

      <div className="mt-4">
        <AvailabilityCalendar
          today={today}
          busy={busy}
          checkIn={checkIn}
          checkOut={checkOut}
          maxDate={addDays(today, 365)}
          onChange={(a, b) => {
            setCheckIn(a);
            setCheckOut(b);
            setShowForm(false);
            if (!a || !b) setQuote(null);
          }}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line p-3">
          <p className="label">Llegada</p>
          <p className="text-sm font-semibold">{checkIn ? formatDateShort(checkIn) : "—"}</p>
        </div>
        <div className="rounded-xl border border-line p-3">
          <p className="label">Salida</p>
          <p className="text-sm font-semibold">{checkOut ? formatDateShort(checkOut) : "—"}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-line p-3">
        <div>
          <p className="label">Huéspedes</p>
          <p className="text-xs text-muted">Incluye {includedGuests}, máximo {maxGuests}</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" className="h-8 w-8 rounded-full border border-line text-lg hover:border-pine disabled:opacity-30" disabled={guests <= 1} onClick={() => setGuests((g) => g - 1)} aria-label="Menos huéspedes">
            −
          </button>
          <span className="w-5 text-center font-semibold">{guests}</span>
          <button type="button" className="h-8 w-8 rounded-full border border-line text-lg hover:border-pine disabled:opacity-30" disabled={guests >= maxGuests} onClick={() => setGuests((g) => g + 1)} aria-label="Más huéspedes">
            +
          </button>
        </div>
      </div>

      {quoting && <p className="mt-4 animate-pulse text-sm text-muted">Calculando precio…</p>}

      {!quoting && quote && !quote.ok && checkOut && (
        <p className="animate-pop mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{quote.error.message}</p>
      )}

      {!quoting && quote?.ok && (
        <div key={`${checkIn}-${checkOut}-${guests}`} className="animate-pop mt-4 space-y-1.5 rounded-xl bg-cream p-4 text-sm">
          <Row label={`${quote.quote.nights} ${quote.quote.nights === 1 ? "noche" : "noches"}`} value={formatMXN(quote.quote.subtotal)} />
          {quote.quote.extraGuestTotal > 0 && <Row label={`${quote.quote.extraGuests} huésped(es) extra`} value={formatMXN(quote.quote.extraGuestTotal)} />}
          {quote.quote.cleaningFee > 0 && <Row label="Limpieza" value={formatMXN(quote.quote.cleaningFee)} />}
          <div className="my-2 border-t border-line" />
          <Row label="Total" value={formatMXN(quote.quote.total)} strong />
          <Row label={`Anticipo para apartar (${depositPercent}%)`} value={formatMXN(quote.quote.deposit)} accent />
          <Row label="Pagas al llegar" value={formatMXN(quote.quote.balance)} />
        </div>
      )}

      {!showForm && (
        <button type="button" className="btn-primary mt-4 w-full py-3! text-base! transition hover:scale-[1.02]" disabled={!ready} onClick={() => setShowForm(true)}>
          {checkIn && checkOut ? "Reservar" : "Elige tus fechas"}
        </button>
      )}

      {showForm && ready && (
        <form action={formAction} className="animate-pop mt-4 space-y-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="checkIn" value={checkIn} />
          <input type="hidden" name="checkOut" value={checkOut} />
          <input type="hidden" name="guests" value={guests} />
          <Field name="guestName" label="Nombre completo" autoComplete="name" error={formState.fieldErrors?.guestName} />
          <Field name="guestPhone" label="WhatsApp (10 dígitos)" type="tel" autoComplete="tel" error={formState.fieldErrors?.guestPhone} />
          <Field name="guestEmail" label="Correo" type="email" autoComplete="email" error={formState.fieldErrors?.guestEmail} />
          <div>
            <label className="label" htmlFor="notes">Comentarios (opcional)</label>
            <textarea id="notes" name="notes" rows={2} className="input" placeholder="Hora estimada de llegada, mascotas, celebración…" />
          </div>
          {formState.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{formState.error}</p>}
          <button type="submit" className="btn-primary w-full py-3! text-base!" disabled={submitting}>
            {submitting ? "Apartando tus fechas…" : `Apartar y pagar ${formatMXN(quote.quote.deposit)}`}
          </button>
          <p className="text-center text-xs text-muted">Tus fechas quedan apartadas mientras completas el pago.</p>
        </form>
      )}
    </div>
  );
}

function Row({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "text-base font-semibold" : ""} ${accent ? "font-semibold text-clay" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Field({ name, label, type = "text", autoComplete, error }: { name: string; label: string; type?: string; autoComplete?: string; error?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} autoComplete={autoComplete} required className="input" aria-invalid={Boolean(error)} />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
