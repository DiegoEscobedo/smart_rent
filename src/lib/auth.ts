import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isDemoMode, isProduction, security } from "./config";
import { demoSessionToken, safeEqual } from "./security";
import { serviceClient } from "./supabase/service";
import { sessionClient } from "./supabase/server";

export type AdminUser = { id: string; email: string };

export const DEMO_ADMIN_COOKIE = "sr_demo_admin";
const DEMO_ADMIN: AdminUser = { id: "demo", email: "demo@smartrent.local" };

/**
 * ¿El panel demo puede entrar sin contraseña? Sólo en desarrollo local.
 * En producción (p. ej. una demo publicada en Vercel) exige DEMO_ADMIN_PASSWORD;
 * sin ella el panel queda cerrado.
 */
export const demoAdminOpen = isDemoMode && !isProduction;

/** Usuario administrador actual o `null`. La autorización se decide aquí, en el servidor. */
export async function getAdmin(): Promise<AdminUser | null> {
  // El panel siempre se renderiza por request (nunca se prerenderiza).
  await connection();

  if (isDemoMode) {
    if (demoAdminOpen) return DEMO_ADMIN;
    const password = security.demoAdminPassword;
    if (!password) return null;
    const token = (await cookies()).get(DEMO_ADMIN_COOKIE)?.value;
    return token && safeEqual(token, demoSessionToken(password)) ? DEMO_ADMIN : null;
  }

  const supabase = await sessionClient();
  // getUser() valida el token contra el servidor de Auth (no confía en la cookie).
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  // El rol de administrador vive en la tabla `admins`, nunca en datos que el
  // usuario pueda editar (como user_metadata).
  const { data: row } = await serviceClient().from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!row) return null;
  return { id: data.user.id, email: data.user.email ?? "" };
}

/** Para páginas y Server Actions del panel: redirige al login si no hay admin. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
