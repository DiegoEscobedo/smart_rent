import "server-only";
import { serviceClient } from "../supabase/service";
import type { BlockedDate, Booking, Cabin, SeasonalRate, WhatsAppSession } from "../types";
import { TooManyHoldsError, UnavailableError, type CabinInput, type Repo } from "./repo";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

/** Lanza si hubo error. Usar `maybeSingle()` cuando el resultado puede no existir. */
// Sin tipos generados de la base de datos, las filas se manejan como `any` y se
// convierten explícitamente con las funciones to*().
function check(res: { data: any; error: { message: string; code?: string } | null }): any {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data;
}

const num = (v: unknown) => (v == null ? 0 : Number(v));
const numOrNull = (v: unknown) => (v == null ? null : Number(v));

function toCabin(r: Row): Cabin {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    location: r.location,
    shortDescription: r.short_description,
    description: r.description,
    maxGuests: r.max_guests,
    includedGuests: r.included_guests,
    bedrooms: r.bedrooms,
    beds: r.beds,
    bathrooms: num(r.bathrooms),
    basePrice: num(r.base_price),
    weekendPrice: numOrNull(r.weekend_price),
    extraGuestFee: num(r.extra_guest_fee),
    cleaningFee: num(r.cleaning_fee),
    minNights: r.min_nights,
    amenities: r.amenities ?? [],
    images: r.images ?? [],
    latitude: numOrNull(r.latitude),
    longitude: numOrNull(r.longitude),
    checkInTime: r.check_in_time,
    checkOutTime: r.check_out_time,
    houseRules: r.house_rules,
    isActive: r.is_active,
    sortOrder: r.sort_order,
  };
}

function fromCabin(c: Partial<CabinInput>): Row {
  const map: Record<keyof CabinInput, string> = {
    slug: "slug",
    name: "name",
    location: "location",
    shortDescription: "short_description",
    description: "description",
    maxGuests: "max_guests",
    includedGuests: "included_guests",
    bedrooms: "bedrooms",
    beds: "beds",
    bathrooms: "bathrooms",
    basePrice: "base_price",
    weekendPrice: "weekend_price",
    extraGuestFee: "extra_guest_fee",
    cleaningFee: "cleaning_fee",
    minNights: "min_nights",
    amenities: "amenities",
    images: "images",
    latitude: "latitude",
    longitude: "longitude",
    checkInTime: "check_in_time",
    checkOutTime: "check_out_time",
    houseRules: "house_rules",
    isActive: "is_active",
    sortOrder: "sort_order",
  };
  const row: Row = {};
  for (const [k, v] of Object.entries(c)) {
    const col = map[k as keyof CabinInput];
    if (col && v !== undefined) row[col] = v;
  }
  return row;
}

function toRate(r: Row): SeasonalRate {
  return {
    id: r.id,
    cabinId: r.cabin_id,
    name: r.name,
    startDate: r.start_date,
    endDate: r.end_date,
    nightlyPrice: num(r.nightly_price),
    minNights: r.min_nights,
  };
}

function toBlock(r: Row): BlockedDate {
  return { id: r.id, cabinId: r.cabin_id, start: r.start_date, end: r.end_date, reason: r.reason, source: r.source };
}

function toBooking(r: Row): Booking {
  return {
    id: r.id,
    code: r.code,
    cabinId: r.cabin_id,
    guestName: r.guest_name,
    guestEmail: r.guest_email,
    guestPhone: r.guest_phone,
    guestsCount: r.guests_count,
    checkIn: r.check_in,
    checkOut: r.check_out,
    nights: r.nights,
    subtotal: num(r.subtotal),
    extraGuestTotal: num(r.extra_guest_total),
    cleaningFee: num(r.cleaning_fee),
    total: num(r.total),
    depositAmount: num(r.deposit_amount),
    amountPaid: num(r.amount_paid),
    status: r.status,
    source: r.source,
    notes: r.notes,
    needsAttention: r.needs_attention,
    holdExpiresAt: r.hold_expires_at,
    createdAt: r.created_at,
  };
}

function toSession(r: Row): WhatsAppSession {
  return { phone: r.phone, contactName: r.contact_name, state: r.state ?? {}, humanUntil: r.human_until };
}

const BOOKING_COLS =
  "id, code, cabin_id, guest_name, guest_email, guest_phone, guests_count, check_in, check_out, nights, subtotal, extra_guest_total, cleaning_fee, total, deposit_amount, amount_paid, status, source, notes, needs_attention, hold_expires_at, created_at";

export const supabaseRepo: Repo = {
  async listCabins(opts) {
    let q = serviceClient().from("cabins").select("*").order("sort_order").order("name");
    if (!opts?.includeInactive) q = q.eq("is_active", true);
    return check(await q).map(toCabin);
  },
  async getCabinBySlug(slug) {
    const row = check(await serviceClient().from("cabins").select("*").eq("slug", slug).maybeSingle());
    return row ? toCabin(row) : null;
  },
  async getCabinById(id) {
    const row = check(await serviceClient().from("cabins").select("*").eq("id", id).maybeSingle());
    return row ? toCabin(row) : null;
  },
  async createCabin(input) {
    return toCabin(check(await serviceClient().from("cabins").insert(fromCabin(input)).select("*").single()));
  },
  async updateCabin(id, input) {
    return toCabin(check(await serviceClient().from("cabins").update(fromCabin(input)).eq("id", id).select("*").single()));
  },

  async listSeasonalRates(cabinId) {
    let q = serviceClient().from("seasonal_rates").select("*").order("start_date");
    if (cabinId) q = q.eq("cabin_id", cabinId);
    return check(await q).map(toRate);
  },
  async createSeasonalRate(input) {
    const row = check(
      await serviceClient()
        .from("seasonal_rates")
        .insert({
          cabin_id: input.cabinId,
          name: input.name,
          start_date: input.startDate,
          end_date: input.endDate,
          nightly_price: input.nightlyPrice,
          min_nights: input.minNights,
        })
        .select("*")
        .single(),
    );
    return toRate(row);
  },
  async deleteSeasonalRate(id) {
    check(await serviceClient().from("seasonal_rates").delete().eq("id", id));
  },

  async getBusyRanges(cabinId, from, to) {
    const rows = check(
      await serviceClient().rpc("cabin_busy_ranges", { p_cabin_id: cabinId, p_from: from, p_to: to }),
    ) as Row[];
    return rows.map((r) => ({ start: r.start_date, end: r.end_date }));
  },
  async listBlocks(cabinId) {
    return check(await serviceClient().from("blocked_dates").select("*").eq("cabin_id", cabinId).order("start_date")).map(toBlock);
  },
  async createBlock(input) {
    const row = check(
      await serviceClient()
        .from("blocked_dates")
        .insert({ cabin_id: input.cabinId, start_date: input.start, end_date: input.end, reason: input.reason, source: input.source })
        .select("*")
        .single(),
    );
    return toBlock(row);
  },
  async deleteBlock(id) {
    check(await serviceClient().from("blocked_dates").delete().eq("id", id));
  },

  async createBooking(input) {
    const res = await serviceClient().rpc("create_booking", {
      p_code: input.code,
      p_cabin_id: input.cabinId,
      p_guest_name: input.guestName,
      p_guest_email: input.guestEmail,
      p_guest_phone: input.guestPhone,
      p_guests_count: input.guestsCount,
      p_check_in: input.checkIn,
      p_check_out: input.checkOut,
      p_nights: input.nights,
      p_subtotal: input.subtotal,
      p_extra_guest_total: input.extraGuestTotal,
      p_cleaning_fee: input.cleaningFee,
      p_total: input.total,
      p_deposit_amount: input.depositAmount,
      p_source: input.source,
      p_notes: input.notes,
      p_hold_minutes: input.holdMinutes,
    });
    if (res.error?.message?.includes("UNAVAILABLE")) throw new UnavailableError();
    if (res.error?.message?.includes("TOO_MANY_HOLDS")) throw new TooManyHoldsError();
    return toBooking(check(res) as Row);
  },
  async getBookingByCode(code) {
    const row = check(await serviceClient().from("bookings").select(BOOKING_COLS).eq("code", code).maybeSingle());
    return row ? toBooking(row) : null;
  },
  async getBookingById(id) {
    const row = check(await serviceClient().from("bookings").select(BOOKING_COLS).eq("id", id).maybeSingle());
    return row ? toBooking(row) : null;
  },
  async listBookings(filter = {}) {
    let q = serviceClient().from("bookings").select(BOOKING_COLS).order("check_in").limit(filter.limit ?? 200);
    if (filter.status === "active") {
      q = q.or(`status.eq.confirmed,and(status.eq.pending_payment,or(hold_expires_at.is.null,hold_expires_at.gt.${new Date().toISOString()}))`);
    } else if (filter.status) {
      q = q.eq("status", filter.status);
    }
    if (filter.cabinId) q = q.eq("cabin_id", filter.cabinId);
    if (filter.from) q = q.gte("check_out", filter.from);
    return check(await q).map(toBooking);
  },
  async updateBooking(id, patch) {
    const row: Row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.notes !== undefined) row.notes = patch.notes;
    if (patch.needsAttention !== undefined) row.needs_attention = patch.needsAttention;
    if (patch.holdExpiresAt !== undefined) row.hold_expires_at = patch.holdExpiresAt;
    const res = await serviceClient().from("bookings").update(row).eq("id", id).select(BOOKING_COLS).single();
    // 23P01 = exclusion_violation: las fechas ya las tomó otra reserva.
    if (res.error?.code === "23P01") throw new UnavailableError();
    return toBooking(check(res));
  },

  async recordPayment(p) {
    const rows = check(
      await serviceClient().rpc("record_payment", {
        p_booking_id: p.bookingId,
        p_provider: p.provider,
        p_provider_payment_id: p.providerPaymentId,
        p_status: p.status,
        p_amount: p.amount,
        p_raw: p.raw ?? {},
      }),
    ) as Row[];
    const row = rows[0];
    return { changed: Boolean(row?.changed), amountPaid: num(row?.amount_paid) };
  },

  async hitRateLimit(key, limit, windowSeconds) {
    return Boolean(check(await serviceClient().rpc("hit_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })));
  },
  async audit(e) {
    const res = await serviceClient()
      .from("audit_log")
      .insert({ actor: e.actor, action: e.action, target: e.target ?? null, ip_hash: e.ipHash ?? null, details: e.details ?? {} });
    // La bitácora nunca debe tumbar la operación principal.
    if (res.error) console.error(JSON.stringify({ level: "error", event: "audit.write_failed", message: res.error.message }));
  },
  async listAudit(limit = 100) {
    const rows = check(await serviceClient().from("audit_log").select("*").order("at", { ascending: false }).limit(limit)) as Row[];
    return rows.map((r) => ({ at: r.at, actor: r.actor, action: r.action, target: r.target, ipHash: r.ip_hash, details: r.details }));
  },

  async getWhatsAppSession(phone) {
    const row = check(await serviceClient().from("whatsapp_sessions").select("*").eq("phone", phone).maybeSingle());
    return row ? toSession(row) : null;
  },
  async saveWhatsAppSession(s) {
    check(
      await serviceClient().from("whatsapp_sessions").upsert({
        phone: s.phone,
        contact_name: s.contactName,
        state: s.state,
        human_until: s.humanUntil,
        updated_at: new Date().toISOString(),
      }),
    );
  },
  async logWhatsAppMessage(msg) {
    const res = await serviceClient()
      .from("whatsapp_messages")
      .insert({ phone: msg.phone, direction: msg.direction, body: msg.body, wa_message_id: msg.waMessageId ?? null });
    if (res.error?.code === "23505") return { duplicate: true }; // unique_violation: WhatsApp reintentó el webhook
    check(res);
    return { duplicate: false };
  },
  async listWhatsAppContacts(limit = 50) {
    const sessions = check(
      await serviceClient().from("whatsapp_sessions").select("*").order("updated_at", { ascending: false }).limit(limit),
    ).map(toSession);
    const out = [];
    for (const s of sessions) {
      const last = check(
        await serviceClient()
          .from("whatsapp_messages")
          .select("body, created_at")
          .eq("phone", s.phone)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      );
      out.push({ ...s, lastMessage: last?.body ?? "", lastAt: last?.created_at ?? "" });
    }
    return out;
  },
};
