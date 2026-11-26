import { dayOfWeek, diffDays, eachNight, isNightBusy } from "./dates";
import type { Cabin, DateRange, ISODate, SeasonalRate } from "./types";

export type NightPrice = { date: ISODate; price: number; label: string };

export type Quote = {
  nights: number;
  nightly: NightPrice[];
  subtotal: number;
  extraGuests: number;
  extraGuestTotal: number;
  cleaningFee: number;
  total: number;
  deposit: number;
  balance: number;
  minNights: number;
};

export type QuoteError =
  | { code: "INVALID_DATES"; message: string }
  | { code: "PAST_DATE"; message: string }
  | { code: "MIN_NIGHTS"; message: string; minNights: number }
  | { code: "MAX_NIGHTS"; message: string }
  | { code: "TOO_MANY_GUESTS"; message: string }
  | { code: "UNAVAILABLE"; message: string };

export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: QuoteError };

export const MAX_NIGHTS = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Precio de una noche: temporada > fin de semana (viernes y sábado) > tarifa base. */
export function nightPrice(cabin: Cabin, date: ISODate, rates: SeasonalRate[]): NightPrice {
  const season = rates
    .filter((r) => r.cabinId === cabin.id && date >= r.startDate && date <= r.endDate)
    // Si hay temporadas traslapadas, gana la más corta (la más específica).
    .sort((a, b) => diffDays(a.startDate, a.endDate) - diffDays(b.startDate, b.endDate))[0];
  if (season) return { date, price: season.nightlyPrice, label: season.name };

  const dow = dayOfWeek(date);
  if ((dow === 5 || dow === 6) && cabin.weekendPrice != null) {
    return { date, price: cabin.weekendPrice, label: "Fin de semana" };
  }
  return { date, price: cabin.basePrice, label: "Tarifa base" };
}

export function quoteStay(params: {
  cabin: Cabin;
  rates: SeasonalRate[];
  busy: DateRange[];
  checkIn: ISODate;
  checkOut: ISODate;
  guests: number;
  today: ISODate;
  depositPercent: number;
}): QuoteResult {
  const { cabin, rates, busy, checkIn, checkOut, guests, today, depositPercent } = params;

  if (!(checkOut > checkIn)) {
    return fail({ code: "INVALID_DATES", message: "La fecha de salida debe ser posterior a la de llegada." });
  }
  if (checkIn < today) {
    return fail({ code: "PAST_DATE", message: "La fecha de llegada ya pasó." });
  }
  const nightsList = eachNight(checkIn, checkOut);
  if (nightsList.length > MAX_NIGHTS) {
    return fail({ code: "MAX_NIGHTS", message: `Para estancias de más de ${MAX_NIGHTS} noches escríbenos por WhatsApp.` });
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > cabin.maxGuests) {
    return fail({ code: "TOO_MANY_GUESTS", message: `Esta cabaña recibe máximo ${cabin.maxGuests} huéspedes.` });
  }

  const nightly = nightsList.map((d) => nightPrice(cabin, d, rates));

  const seasonalMin = rates
    .filter((r) => r.cabinId === cabin.id && r.minNights != null && nightsList.some((d) => d >= r.startDate && d <= r.endDate))
    .reduce((max, r) => Math.max(max, r.minNights ?? 1), 1);
  const minNights = Math.max(cabin.minNights, seasonalMin);
  if (nightsList.length < minNights) {
    return fail({
      code: "MIN_NIGHTS",
      minNights,
      message: `En estas fechas la estancia mínima es de ${minNights} noches.`,
    });
  }

  if (nightsList.some((d) => isNightBusy(d, busy))) {
    return fail({ code: "UNAVAILABLE", message: "Algunas de esas noches ya están ocupadas." });
  }

  const subtotal = round2(nightly.reduce((s, n) => s + n.price, 0));
  const extraGuests = Math.max(0, guests - cabin.includedGuests);
  const extraGuestTotal = round2(extraGuests * cabin.extraGuestFee * nightsList.length);
  const total = round2(subtotal + extraGuestTotal + cabin.cleaningFee);
  const pct = Math.min(100, Math.max(0, depositPercent));
  const deposit = Math.ceil((total * pct) / 100);

  return {
    ok: true,
    quote: {
      nights: nightsList.length,
      nightly,
      subtotal,
      extraGuests,
      extraGuestTotal,
      cleaningFee: cabin.cleaningFee,
      total,
      deposit,
      balance: round2(total - deposit),
      minNights,
    },
  };
}

function fail(error: QuoteError): QuoteResult {
  return { ok: false, error };
}
