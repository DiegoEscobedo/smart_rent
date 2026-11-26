import "server-only";
import { isDemoMode } from "../config";
import { memoryRepo } from "./memory";
import type { Repo } from "./repo";
import { supabaseRepo } from "./supabase";

export { UnavailableError } from "./repo";
export type { Repo } from "./repo";

/** Repositorio activo: Supabase si está configurado; si no, datos demo en memoria. */
export const repo: Repo = isDemoMode ? memoryRepo : supabaseRepo;
