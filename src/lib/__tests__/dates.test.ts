import { describe, expect, it } from "vitest";
import { addDays, diffDays, eachNight, isValidISODate, parseDateRange, rangesOverlap, todayInMexico } from "../dates";

describe("dates", () => {
  it("valida fechas ISO reales", () => {
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("2026-2-3")).toBe(false);
    expect(isValidISODate(123)).toBe(false);
  });

  it("suma días cruzando meses y años", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("lista las noches de una estancia", () => {
    expect(eachNight("2026-12-12", "2026-12-14")).toEqual(["2026-12-12", "2026-12-13"]);
  });

  it("detecta traslapes con salida exclusiva", () => {
    expect(rangesOverlap({ start: "2026-12-12", end: "2026-12-14" }, { start: "2026-12-14", end: "2026-12-16" })).toBe(false);
    expect(rangesOverlap({ start: "2026-12-12", end: "2026-12-15" }, { start: "2026-12-14", end: "2026-12-16" })).toBe(true);
  });

  it("calcula hoy en la Ciudad de México", () => {
    // 2026-11-27 04:00 UTC = 2026-11-26 22:00 en CDMX
    expect(todayInMexico(new Date("2026-11-27T04:00:00Z"))).toBe("2026-11-26");
  });

  describe("parseDateRange", () => {
    const today = "2026-11-26";
    it.each([
      ["12/12 al 14/12", "2026-12-12", "2026-12-14"],
      ["del 12/12/2026 - 14/12/2026", "2026-12-12", "2026-12-14"],
      ["30/12 al 2/1", "2026-12-30", "2027-01-02"],
      ["12 al 14 de diciembre", "2026-12-12", "2026-12-14"],
      ["30 de diciembre al 2 de enero", "2026-12-30", "2027-01-02"],
      ["del 5 al 7 de marzo", "2027-03-05", "2027-03-07"],
      ["Quiero ir del 20 al 22 de Diciembre 2026", "2026-12-20", "2026-12-22"],
    ])("%s", (text, start, end) => {
      expect(parseDateRange(text, today)).toEqual({ start, end });
    });

    it("rechaza textos sin fechas o inválidos", () => {
      expect(parseDateRange("el próximo fin", today)).toBeNull();
      expect(parseDateRange("31/02 al 02/03", today)).toBeNull();
    });
  });
});
