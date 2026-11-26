import { describe, expect, it } from "vitest";
import { demoCabins } from "../data/seed";
import { nightPrice, quoteStay } from "../pricing";
import type { SeasonalRate } from "../types";

const cabin = { ...demoCabins[0], basePrice: 2000, weekendPrice: 3000, cleaningFee: 500, includedGuests: 4, maxGuests: 6, extraGuestFee: 300, minNights: 1 };
const xmas: SeasonalRate = {
  id: "r1",
  cabinId: cabin.id,
  name: "Navidad",
  startDate: "2026-12-20",
  endDate: "2027-01-03",
  nightlyPrice: 4000,
  minNights: 2,
};
const base = { cabin, rates: [xmas], busy: [], guests: 2, today: "2026-11-26", depositPercent: 50 };

describe("nightPrice", () => {
  it("usa tarifa de fin de semana viernes y sábado", () => {
    expect(nightPrice(cabin, "2026-12-04", []).price).toBe(3000); // viernes
    expect(nightPrice(cabin, "2026-12-05", []).price).toBe(3000); // sábado
    expect(nightPrice(cabin, "2026-12-06", []).price).toBe(2000); // domingo
  });
  it("la temporada tiene prioridad", () => {
    expect(nightPrice(cabin, "2026-12-25", [xmas])).toMatchObject({ price: 4000, label: "Navidad" });
  });
});

describe("quoteStay", () => {
  it("cotiza un fin de semana con limpieza y anticipo", () => {
    const r = quoteStay({ ...base, checkIn: "2026-12-04", checkOut: "2026-12-06" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.quote).toMatchObject({ nights: 2, subtotal: 6000, cleaningFee: 500, total: 6500, deposit: 3250, balance: 3250 });
  });

  it("cobra huéspedes extra por noche", () => {
    const r = quoteStay({ ...base, guests: 6, checkIn: "2026-12-07", checkOut: "2026-12-09" });
    expect(r.ok && r.quote.extraGuestTotal).toBe(2 * 300 * 2);
  });

  it("aplica la estancia mínima de temporada", () => {
    const r = quoteStay({ ...base, checkIn: "2026-12-24", checkOut: "2026-12-25" });
    expect(r).toMatchObject({ ok: false, error: { code: "MIN_NIGHTS", minNights: 2 } });
  });

  it("rechaza fechas ocupadas, pasadas o exceso de huéspedes", () => {
    expect(quoteStay({ ...base, busy: [{ start: "2026-12-05", end: "2026-12-06" }], checkIn: "2026-12-04", checkOut: "2026-12-06" })).toMatchObject({
      ok: false,
      error: { code: "UNAVAILABLE" },
    });
    // El día de salida de otra reserva puede ser día de llegada.
    expect(quoteStay({ ...base, busy: [{ start: "2026-12-01", end: "2026-12-04" }], checkIn: "2026-12-04", checkOut: "2026-12-06" }).ok).toBe(true);
    expect(quoteStay({ ...base, checkIn: "2026-11-20", checkOut: "2026-11-22" })).toMatchObject({ ok: false, error: { code: "PAST_DATE" } });
    expect(quoteStay({ ...base, guests: 7, checkIn: "2026-12-07", checkOut: "2026-12-08" })).toMatchObject({ ok: false, error: { code: "TOO_MANY_GUESTS" } });
    expect(quoteStay({ ...base, checkIn: "2026-12-08", checkOut: "2026-12-08" })).toMatchObject({ ok: false, error: { code: "INVALID_DATES" } });
  });
});
