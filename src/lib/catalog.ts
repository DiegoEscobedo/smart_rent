import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { repo } from "./data";

/**
 * Lecturas públicas del catálogo, cacheadas. Tras editar en el panel se
 * invalidan con `updateTag(CATALOG_TAG)`.
 */
export const CATALOG_TAG = "catalog";

export async function getActiveCabins() {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  return repo.listCabins();
}

export async function getCabin(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const cabin = await repo.getCabinBySlug(slug);
  return cabin?.isActive ? cabin : null;
}

export async function getRates(cabinId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  return repo.listSeasonalRates(cabinId);
}
