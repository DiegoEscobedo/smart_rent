import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isDemoMode } from "./config";
import { serviceClient } from "./supabase/service";
import { sessionClient } from "./supabase/server";

export type AdminUser = { id: string; email: string };

/** Usuario administrador actual o `null`. En modo demo siempre hay un admin ficticio. */
export async function getAdmin(): Promise<AdminUser | null> {
  // El panel siempre se renderiza por request (nunca se prerenderiza).
  await connection();
  if (isDemoMode) return { id: "demo", email: "demo@smartrent.local" };

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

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
