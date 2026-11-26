import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config";

let client: SupabaseClient | null = null;

/**
 * Cliente con la service role key: ignora RLS. Úsalo sólo en el servidor y
 * siempre filtrando explícitamente lo que se lee o escribe.
 */
export function serviceClient(): SupabaseClient {
  if (!supabaseConfig.url || !supabaseConfig.serviceRoleKey) {
    throw new Error("Supabase no está configurado");
  }
  client ??= createClient(supabaseConfig.url, supabaseConfig.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
