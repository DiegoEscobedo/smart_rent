import type { DateRange, ISODate } from "./types";

/**
 * Utilidades de fechas de calendario. Todas las operaciones se hacen en UTC
 * sobre fechas `YYYY-MM-DD` para evitar errores por zona horaria / horario de verano.
 */

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export const TIMEZONE = "America/Mexico_City";

export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== "string") return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function toUTC(date: ISODate): Date {
  const m = ISO_RE.exec(date);
  if (!m) throw new Error(`Fecha inválida: ${date}`);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

export function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUTC(new Date(toUTC(date).getTime() + days * DAY_MS));
}

export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / DAY_MS);
}

/** 0 = domingo ... 6 = sábado */
export function dayOfWeek(date: ISODate): number {
  return toUTC(date).getUTCDay();
}

/** Noches de una estancia: [checkIn, checkOut) */
export function eachNight(checkIn: ISODate, checkOut: ISODate): ISODate[] {
  const nights: ISODate[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) nights.push(d);
  return nights;
}

/** Fecha de hoy en la Ciudad de México. */
export function todayInMexico(now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts as ISODate;
}

/** ¿Se traslapan dos rangos [start, end)? */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/** ¿La noche `date` está ocupada por alguno de los rangos? */
export function isNightBusy(date: ISODate, busy: DateRange[]): boolean {
  return busy.some((r) => date >= r.start && date < r.end);
}

const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const DAYS_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export function monthName(monthIndex: number): string {
  return MONTHS_LONG[monthIndex];
}

/** "vie 12 dic 2026" */
export function formatDateShort(date: ISODate): string {
  const d = toUTC(date);
  return `${DAYS_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}

/** "12 de diciembre de 2026" */
export function formatDateLong(date: ISODate): string {
  const d = toUTC(date);
  return `${d.getUTCDate()} de ${MONTHS_LONG[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/**
 * Interpreta rangos de fechas escritos por personas (para el bot de WhatsApp):
 *  - "12/12 al 14/12", "12/12/2026 - 14/12/2026", "12-12 a 14-12"
 *  - "12 al 14 de diciembre", "30 de diciembre al 2 de enero"
 * Si no se indica año, se usa la próxima ocurrencia a partir de `today`.
 */
export function parseDateRange(text: string, today: ISODate): DateRange | null {
  const t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

  const numeric = /(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\D+?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/.exec(t);
  if (numeric) {
    const [, d1, m1, y1, d2, m2, y2] = numeric;
    return buildRange(+d1, +m1, y1, +d2, +m2, y2, today);
  }

  const monthAlt = MONTHS_LONG.map((m) => m.normalize("NFD").replace(/[̀-ͯ]/g, "")).join("|");
  const wordy = new RegExp(
    `(\\d{1,2})(?:\\s+de\\s+(${monthAlt}))?\\s*(?:al|a|-|hasta(?:\\s+el)?)\\s*(\\d{1,2})\\s+de\\s+(${monthAlt})(?:\\s+(?:de(?:l)?\\s+)?(\\d{4}))?`,
  ).exec(t);
  if (wordy) {
    const [, d1, mName1, d2, mName2, year] = wordy;
    const idx = (name: string) => MONTHS_LONG.findIndex((m) => m.startsWith(name.slice(0, 3))) + 1;
    const m2 = idx(mName2);
    const m1 = mName1 ? idx(mName1) : m2;
    return buildRange(+d1, m1, year, +d2, m2, year, today);
  }
  return null;
}

function buildRange(
  d1: number,
  m1: number,
  y1: string | undefined,
  d2: number,
  m2: number,
  y2: string | undefined,
  today: ISODate,
): DateRange | null {
  const normYear = (y: string | undefined) => (y ? (y.length === 2 ? 2000 + +y : +y) : undefined);
  const currentYear = +today.slice(0, 4);
  let year1 = normYear(y1) ?? normYear(y2);
  const make = (y: number, m: number, d: number) =>
    `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  if (year1 === undefined) {
    year1 = currentYear;
    if (isValidISODate(make(year1, m1, d1)) && make(year1, m1, d1) < today) year1 += 1;
  }
  let year2 = normYear(y2) ?? year1;
  const start = make(year1, m1, d1);
  let end = make(year2, m2, d2);
  if (!isValidISODate(start) || !isValidISODate(end)) return null;
  if (end <= start && !y2) {
    year2 += 1; // "30/12 al 2/1"
    end = make(year2, m2, d2);
  }
  if (end <= start) return null;
  return { start, end };
}
