import type { MetadataRoute } from "next";
import { getActiveCabins } from "@/lib/catalog";
import { site } from "@/lib/config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cabins = await getActiveCabins();
  return [
    { url: site.url, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/cabanas`, changeFrequency: "weekly", priority: 0.9 },
    ...cabins.map((c) => ({ url: `${site.url}/cabanas/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
