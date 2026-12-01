"use server";

import { refresh, updateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEMO_ADMIN_COOKIE, demoAdminOpen, requireAdmin } from "@/lib/auth";
import { registerPayment } from "@/lib/bookings";
import { CATALOG_TAG } from "@/lib/catalog";
import { isDemoMode, isProduction, security } from "@/lib/config";
import { repo, UnavailableError } from "@/lib/data";
import type { CabinInput } from "@/lib/data/repo";
import { isValidISODate } from "@/lib/dates";
import { log } from "@/lib/log";
import { clientIp, demoSessionToken, hashId, RATE_LIMITS, rateLimit, safeEqual } from "@/lib/security";
import { sessionClient } from "@/lib/supabase/server";
import type { BookingStatus } from "@/lib/types";

export type ActionState = { error?: string; ok?: string };

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------

const GENERIC_LOGIN_ERROR = "Correo o contraseña incorrectos.";

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (demoAdminOpen) redirect("/admin");

  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();

  // Límite por IP y por cuenta: el inicio de sesión pasa por nuestro servidor,
  // así que Supabase sólo ve la IP del servidor y no puede frenar al atacante.
  const allowed = (await rateLimit(RATE_LIMITS.loginPerIp, ip)) && (await rateLimit(RATE_LIMITS.loginPerAccount, email || "demo"));
  if (!allowed) return { error: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo." };

  if (isDemoMode) {
    const expected = security.demoAdminPassword;
    if (!expected || !safeEqual(password, expected)) {
      await log.security("login.failed", { mode: "demo", ipHash: hashId(ip) });
      return { error: expected ? "Contraseña incorrecta." : "El panel demo está cerrado. Define DEMO_ADMIN_PASSWORD para abrirlo." };
    }
    (await cookies()).set(DEMO_ADMIN_COOKIE, demoSessionToken(expected), {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    await log.admin("demo", "login", null, { ipHash: hashId(ip) });
    redirect("/admin");
  }

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    await log.security("login.failed", { accountHash: hashId(email), ipHash: hashId(ip) });
    return { error: GENERIC_LOGIN_ERROR };
  }
  await log.admin(data.user.id, "login", null, { ipHash: hashId(ip) });
  redirect("/admin");
}

export async function logoutAction() {
  if (isDemoMode) {
    (await cookies()).delete(DEMO_ADMIN_COOKIE);
  } else {
    const supabase = await sessionClient();
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}

// ---------------------------------------------------------------------------
// Reservas
// ---------------------------------------------------------------------------

const STATUSES: BookingStatus[] = ["pending_payment", "confirmed", "cancelled", "completed"];

export async function setBookingStatusAction(id: string, status: BookingStatus): Promise<ActionState> {
  const admin = await requireAdmin();
  if (!STATUSES.includes(status)) return { error: "Estado inválido" };
  try {
    const b = await repo.updateBooking(id, { status, ...(status !== "pending_payment" ? { holdExpiresAt: null } : {}) });
    await log.admin(admin.id, "booking.status", b.code, { status });
  } catch (e) {
    if (e instanceof UnavailableError) return { error: "Esas fechas ya las tiene otra reserva activa." };
    throw e;
  }
  refresh();
  return { ok: "Reserva actualizada" };
}

/** Pago recibido por fuera (transferencia, efectivo). Si cubre el anticipo, confirma la reserva. */
export async function registerPaymentAction(id: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const amount = Number(formData.get("amount"));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return;
  const booking = await repo.getBookingById(id);
  if (!booking) return;
  await registerPayment(booking, {
    provider: "manual",
    providerPaymentId: crypto.randomUUID(),
    status: "approved",
    amount: Math.round(amount * 100) / 100,
    raw: { registeredBy: admin.id },
  });
  await log.admin(admin.id, "payment.manual", booking.code, { amount });
  refresh();
}

// ---------------------------------------------------------------------------
// Cabañas
// ---------------------------------------------------------------------------

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);

const cabinSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "El slug sólo puede tener minúsculas, números y guiones"),
  name: z.string().trim().min(3),
  location: z.string().trim().min(3),
  shortDescription: z.string().trim().max(200),
  description: z.string().trim().max(5000),
  maxGuests: z.coerce.number().int().min(1),
  includedGuests: z.coerce.number().int().min(1),
  bedrooms: z.coerce.number().int().min(0),
  beds: z.coerce.number().int().min(1),
  bathrooms: z.coerce.number().min(0),
  basePrice: z.coerce.number().min(0),
  weekendPrice: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).nullable()),
  extraGuestFee: z.coerce.number().min(0),
  cleaningFee: z.coerce.number().min(0),
  minNights: z.coerce.number().int().min(1),
  checkInTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  checkOutTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  houseRules: z.string().trim().max(2000),
  sortOrder: z.coerce.number().int(),
  latitude: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().nullable()),
  longitude: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().nullable()),
});

function parseCabin(formData: FormData): { data?: CabinInput; error?: string } {
  const parsed = cabinSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${String(i.path[0])}: ${i.message}` };
  }
  if (parsed.data.includedGuests > parsed.data.maxGuests) return { error: "Los huéspedes incluidos no pueden superar el máximo." };
  return {
    data: {
      ...parsed.data,
      amenities: lines(formData.get("amenities")),
      images: lines(formData.get("images")).filter((u) => u.startsWith("https://")),
      isActive: formData.get("isActive") === "on",
    },
  };
}

export async function saveCabinAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const { data, error } = parseCabin(formData);
  if (!data) return { error };
  let savedId = id;
  try {
    if (id) await repo.updateCabin(id, data);
    else savedId = (await repo.createCabin(data)).id;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar" };
  }
  await log.admin(admin.id, id ? "cabin.update" : "cabin.create", savedId, { slug: data.slug });
  updateTag(CATALOG_TAG);
  if (!id) redirect(`/admin/cabanas/${savedId}`);
  return { ok: "Cambios guardados" };
}

export async function addSeasonalRateAction(cabinId: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const startDate = String(formData.get("startDate"));
  const endDate = String(formData.get("endDate"));
  const nightlyPrice = Number(formData.get("nightlyPrice"));
  const minNightsRaw = String(formData.get("minNights") ?? "");
  if (!isValidISODate(startDate) || !isValidISODate(endDate) || endDate < startDate || !(nightlyPrice >= 0)) return;
  await repo.createSeasonalRate({
    cabinId,
    name: String(formData.get("name") || "Temporada"),
    startDate,
    endDate,
    nightlyPrice,
    minNights: minNightsRaw ? Math.max(1, Number.parseInt(minNightsRaw, 10)) : null,
  });
  await log.admin(admin.id, "rate.create", cabinId, { startDate, endDate, nightlyPrice });
  updateTag(CATALOG_TAG);
}

export async function deleteSeasonalRateAction(id: string): Promise<void> {
  const admin = await requireAdmin();
  await repo.deleteSeasonalRate(id);
  await log.admin(admin.id, "rate.delete", id);
  updateTag(CATALOG_TAG);
}

export async function addBlockAction(cabinId: string, formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const start = String(formData.get("start"));
  const end = String(formData.get("end"));
  if (!isValidISODate(start) || !isValidISODate(end) || end <= start) return;
  await repo.createBlock({ cabinId, start, end, reason: String(formData.get("reason") ?? "").slice(0, 200), source: "manual" });
  await log.admin(admin.id, "block.create", cabinId, { start, end });
  refresh();
}

export async function deleteBlockAction(id: string): Promise<void> {
  const admin = await requireAdmin();
  await repo.deleteBlock(id);
  await log.admin(admin.id, "block.delete", id);
  refresh();
}
