import { rangesOverlap } from "../dates";
import type { BlockedDate, Booking, Cabin, PaymentRecord, SeasonalRate, WhatsAppSession } from "../types";
import { MAX_HOLDS_PER_PHONE, TooManyHoldsError, UnavailableError, type AuditEntry, type Repo } from "./repo";
import { demoCabins, demoSeasonalRates } from "./seed";

/**
 * Implementación en memoria para el modo demo. Los datos viven en el proceso
 * y se reinician al reiniciar el servidor.
 */
type Store = {
  cabins: Cabin[];
  rates: SeasonalRate[];
  blocks: BlockedDate[];
  bookings: Booking[];
  payments: Map<string, PaymentRecord>;
  rateLimits: Map<string, { windowStart: number; count: number }>;
  audit: Array<AuditEntry & { at: string }>;
  sessions: Map<string, WhatsAppSession>;
  messages: Array<{ phone: string; direction: "in" | "out"; body: string; waMessageId?: string; at: string }>;
};

const g = globalThis as unknown as { __smartRentStore?: Store };

function store(): Store {
  g.__smartRentStore ??= {
    cabins: structuredClone(demoCabins),
    rates: structuredClone(demoSeasonalRates),
    blocks: [],
    bookings: [],
    payments: new Map(),
    rateLimits: new Map(),
    audit: [],
    sessions: new Map(),
    messages: [],
  };
  return g.__smartRentStore;
}

const clone = <T>(v: T): T => structuredClone(v);

function isActiveBooking(b: Booking, now: number): boolean {
  if (b.status === "confirmed") return true;
  if (b.status !== "pending_payment") return false;
  return !b.holdExpiresAt || Date.parse(b.holdExpiresAt) > now;
}

export const memoryRepo: Repo = {
  async listCabins(opts) {
    return clone(
      store()
        .cabins.filter((c) => opts?.includeInactive || c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    );
  },
  async getCabinBySlug(slug) {
    const c = store().cabins.find((x) => x.slug === slug);
    return c ? clone(c) : null;
  },
  async getCabinById(id) {
    const c = store().cabins.find((x) => x.id === id);
    return c ? clone(c) : null;
  },
  async createCabin(input) {
    if (store().cabins.some((c) => c.slug === input.slug)) throw new Error("Ya existe una cabaña con ese slug.");
    const cabin: Cabin = { ...input, id: crypto.randomUUID() };
    store().cabins.push(cabin);
    return clone(cabin);
  },
  async updateCabin(id, input) {
    const c = store().cabins.find((x) => x.id === id);
    if (!c) throw new Error("Cabaña no encontrada");
    if (input.slug && store().cabins.some((x) => x.slug === input.slug && x.id !== id)) {
      throw new Error("Ya existe una cabaña con ese slug.");
    }
    Object.assign(c, input);
    return clone(c);
  },

  async listSeasonalRates(cabinId) {
    return clone(store().rates.filter((r) => !cabinId || r.cabinId === cabinId));
  },
  async createSeasonalRate(input) {
    const rate = { ...input, id: crypto.randomUUID() };
    store().rates.push(rate);
    return clone(rate);
  },
  async deleteSeasonalRate(id) {
    store().rates = store().rates.filter((r) => r.id !== id);
  },

  async getBusyRanges(cabinId, from, to) {
    const now = Date.now();
    const window = { start: from, end: to };
    const s = store();
    return [
      ...s.bookings
        .filter((b) => b.cabinId === cabinId && isActiveBooking(b, now))
        .map((b) => ({ start: b.checkIn, end: b.checkOut })),
      ...s.blocks.filter((b) => b.cabinId === cabinId).map((b) => ({ start: b.start, end: b.end })),
    ]
      .filter((r) => rangesOverlap(r, window))
      .sort((a, b) => a.start.localeCompare(b.start));
  },
  async listBlocks(cabinId) {
    return clone(store().blocks.filter((b) => b.cabinId === cabinId).sort((a, b) => a.start.localeCompare(b.start)));
  },
  async createBlock(input) {
    const block = { ...input, id: crypto.randomUUID() };
    store().blocks.push(block);
    return clone(block);
  },
  async deleteBlock(id) {
    store().blocks = store().blocks.filter((b) => b.id !== id);
  },

  async createBooking(input) {
    const s = store();
    const now = Date.now();
    for (const b of s.bookings) {
      if (b.cabinId === input.cabinId && b.status === "pending_payment" && b.holdExpiresAt && Date.parse(b.holdExpiresAt) < now) {
        b.status = "cancelled";
        b.notes = `${b.notes} [apartado vencido]`.trim();
      }
    }
    const activeHolds = s.bookings.filter(
      (b) => b.guestPhone === input.guestPhone && b.status === "pending_payment" && b.holdExpiresAt && Date.parse(b.holdExpiresAt) > now,
    ).length;
    if (activeHolds >= MAX_HOLDS_PER_PHONE) throw new TooManyHoldsError();

    const stay = { start: input.checkIn, end: input.checkOut };
    const conflict =
      s.bookings.some((b) => b.cabinId === input.cabinId && isActiveBooking(b, now) && rangesOverlap(stay, { start: b.checkIn, end: b.checkOut })) ||
      s.blocks.some((b) => b.cabinId === input.cabinId && rangesOverlap(stay, b));
    if (conflict) throw new UnavailableError();

    const { holdMinutes, ...rest } = input;
    const booking: Booking = {
      ...rest,
      id: crypto.randomUUID(),
      amountPaid: 0,
      status: "pending_payment",
      needsAttention: false,
      holdExpiresAt: holdMinutes == null ? null : new Date(now + holdMinutes * 60_000).toISOString(),
      createdAt: new Date(now).toISOString(),
    };
    s.bookings.push(booking);
    return clone(booking);
  },
  async getBookingByCode(code) {
    const b = store().bookings.find((x) => x.code === code);
    return b ? clone(b) : null;
  },
  async getBookingById(id) {
    const b = store().bookings.find((x) => x.id === id);
    return b ? clone(b) : null;
  },
  async listBookings(filter = {}) {
    const now = Date.now();
    let list = store().bookings.slice();
    if (filter.status === "active") list = list.filter((b) => isActiveBooking(b, now));
    else if (filter.status) list = list.filter((b) => b.status === filter.status);
    if (filter.cabinId) list = list.filter((b) => b.cabinId === filter.cabinId);
    if (filter.from) list = list.filter((b) => b.checkOut >= filter.from!);
    list.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    return clone(list.slice(0, filter.limit ?? 200));
  },
  async updateBooking(id, patch) {
    const s = store();
    const b = s.bookings.find((x) => x.id === id);
    if (!b) throw new Error("Reserva no encontrada");
    const becomesActive = patch.status === "confirmed" || patch.status === "pending_payment";
    if (becomesActive && !isActiveBooking(b, Date.now())) {
      const stay = { start: b.checkIn, end: b.checkOut };
      const conflict = s.bookings.some(
        (o) => o.id !== id && o.cabinId === b.cabinId && isActiveBooking(o, Date.now()) && rangesOverlap(stay, { start: o.checkIn, end: o.checkOut }),
      );
      if (conflict) throw new UnavailableError();
    }
    Object.assign(b, patch);
    return clone(b);
  },

  async recordPayment(payment) {
    const s = store();
    const booking = s.bookings.find((b) => b.id === payment.bookingId);
    if (!booking) throw new Error("BOOKING_NOT_FOUND");
    const key = `${payment.provider}:${payment.providerPaymentId}`;
    const prev = s.payments.get(key);
    s.payments.set(key, clone(payment));
    const amountPaid = [...s.payments.values()]
      .filter((p) => p.bookingId === booking.id && p.status === "approved")
      .reduce((sum, p) => sum + p.amount, 0);
    booking.amountPaid = Math.round(amountPaid * 100) / 100;
    return { changed: prev?.status !== payment.status, amountPaid: booking.amountPaid };
  },

  async hitRateLimit(key, limit, windowSeconds) {
    const s = store();
    const now = Date.now();
    const cur = s.rateLimits.get(key);
    if (!cur || cur.windowStart < now - windowSeconds * 1000) {
      s.rateLimits.set(key, { windowStart: now, count: 1 });
      return 1 <= limit;
    }
    cur.count += 1;
    return cur.count <= limit;
  },
  async audit(entry) {
    const s = store();
    s.audit.push({ ...clone(entry), at: new Date().toISOString() });
    if (s.audit.length > 1000) s.audit.splice(0, s.audit.length - 1000);
  },
  async listAudit(limit = 100) {
    return clone(store().audit.slice(-limit).reverse());
  },

  async getWhatsAppSession(phone) {
    const s = store().sessions.get(phone);
    return s ? clone(s) : null;
  },
  async saveWhatsAppSession(session) {
    store().sessions.set(session.phone, clone(session));
  },
  async logWhatsAppMessage(msg) {
    const s = store();
    if (msg.waMessageId && s.messages.some((m) => m.waMessageId === msg.waMessageId)) return { duplicate: true };
    s.messages.push({ ...msg, at: new Date().toISOString() });
    return { duplicate: false };
  },
  async listWhatsAppContacts(limit = 50) {
    const s = store();
    const latest = new Map<string, { body: string; at: string }>();
    for (const m of s.messages) latest.set(m.phone, { body: m.body, at: m.at });
    return [...latest.entries()]
      .sort((a, b) => b[1].at.localeCompare(a[1].at))
      .slice(0, limit)
      .map(([phone, last]) => ({
        ...(s.sessions.get(phone) ?? { phone, contactName: null, state: {}, humanUntil: null }),
        lastMessage: last.body,
        lastAt: last.at,
      }));
  },
};
