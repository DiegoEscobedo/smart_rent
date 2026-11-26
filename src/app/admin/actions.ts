"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { isDemoMode } from "@/lib/config";
import { repo, UnavailableError } from "@/lib/data";
import type { CabinInput } from "@/lib/data/repo";
import { isValidISODate } from "@/lib/dates";
import { sessionClient } from "@/lib/supabase/server";
import type { BookingStatus } from "@/lib/types";

export type ActionState = { error?: string; ok?: string };

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (isDemoMode) redirect("/admin");
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const supabase = await sessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Correo o contraseña incorrectos." };
  redirect("/admin");
}

export async function logoutAction() {
  if (!isDemoMode) {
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
  await requireAdmin();
  if (!STATUSES.includes(status)) return { error: "Estado inválido" };
  try {
    await repo.updateBooking(id, { status, ...(status !== "pending_payment" ? { holdExpiresAt: null } : {}) });
  } catch (e) {
    if (e instanceof UnavailableError) return { error: "Esas fechas ya las tiene otra reserva activa." };
    throw e;
  }
  refresh();
  return { ok: "Reserva actualizada" };
}

export async function registerPaymentAction(id: string, formData: FormData): Promise<void> {
  await requireAdmin();
  const amount = Number(formData.get("amount"));
  if (!Number.isFinite(amount) || amount <= 0) return;
  const booking = await repo.getBookingById(id);
  if (!booking) return;
  await repo.updateBooking(id, {
    amountPaid: Math.round((booking.amountPaid + amount) * 100) / 100,
    notes: `${booking.notes} [Pago manual registrado: $${amount}]`.trim(),
  });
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
  await requireAdmin();
  const { data, error } = parseCabin(formData);
  if (!data) return { error };
  let savedId = id;
  try {
    if (id) await repo.updateCabin(id, data);
    else savedId = (await repo.createCabin(data)).id;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar" };
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect(`/admin/cabanas/${savedId}`);
  return { ok: "Cambios guardados" };
}

export async function addSeasonalRateAction(cabinId: string, formData: FormData): Promise<void> {
  await requireAdmin();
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
  updateTag(CATALOG_TAG);
}

export async function deleteSeasonalRateAction(id: string): Promise<void> {
  await requireAdmin();
  await repo.deleteSeasonalRate(id);
  updateTag(CATALOG_TAG);
}

export async function addBlockAction(cabinId: string, formData: FormData): Promise<void> {
  await requireAdmin();
  const start = String(formData.get("start"));
  const end = String(formData.get("end"));
  if (!isValidISODate(start) || !isValidISODate(end) || end <= start) return;
  await repo.createBlock({ cabinId, start, end, reason: String(formData.get("reason") ?? ""), source: "manual" });
  refresh();
}

export async function deleteBlockAction(id: string): Promise<void> {
  await requireAdmin();
  await repo.deleteBlock(id);
  refresh();
}
