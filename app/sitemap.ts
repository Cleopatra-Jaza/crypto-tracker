import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { cgFetch } from "@/lib/coingecko";

type Coin = { id?: string };

async function getTopCoinIds(): Promise<string[]> {
  try {
    const res = await cgFetch(
      "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&page=1&sparkline=false",
      3600
    );
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .map((c) => (c && typeof c === "object" ? (c as Coin).id : undefined))
      .filter((id): id is string => typeof id === "string" && id.length > 0)
      .slice(0, 50);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const coinIds = await getTopCoinIds();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE.url,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${SITE.url}/news`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${SITE.url}/compare`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
  ];

  const coinRoutes: MetadataRoute.Sitemap = coinIds.map((id) => ({
    url: `${SITE.url}/coin/${encodeURIComponent(id)}`,
    lastModified: now,
    changeFrequency: "hourly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...coinRoutes];
}
