import { NextResponse } from "next/server";
import { cgFetch } from "@/lib/coingecko";
import { getSharedCache, setSharedCache } from "@/lib/cache";
import { fiatPerUsdFromRates, type ExchangeRatesRaw } from "@/lib/fx";

const TTL = 5 * 60 * 1000;
const STALE_MAX = 24 * 60 * 60 * 1000;
const SHARED_MAX_AGE_SECONDS = 60 * 60;
const SHARED_KEY = "fx:usd";

const cache = new Map<string, { time: number; data: unknown }>();
const stale = new Map<string, { time: number; data: unknown }>();

function staleResponse(data: unknown) {
  return NextResponse.json(data, { headers: { "X-Cache-Stale": "1" } });
}

export async function GET() {
  const cached = cache.get("fx");
  if (cached && Date.now() - cached.time < TTL) {
    return NextResponse.json(cached.data);
  }

  const shared = await getSharedCache<unknown>(SHARED_KEY);
  if (shared && Date.now() - shared.fetchedAt < TTL) {
    cache.set("fx", { time: shared.fetchedAt, data: shared.data });
    return NextResponse.json(shared.data);
  }

  const staleEntry = stale.get("fx");
  const canUseStale = staleEntry && Date.now() - staleEntry.time < STALE_MAX;

  try {
    const res = await cgFetch("/exchange_rates", 300);
    if (!res.ok) {
      if (canUseStale) return staleResponse(staleEntry!.data);
      if (shared) return staleResponse(shared.data);
      if (res.status === 429) {
        return NextResponse.json(
          { error: "CoinGecko rate limit reached, please wait a minute and try again" },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: "CoinGecko API error" }, { status: res.status });
    }
    const raw = (await res.json()) as { rates?: ExchangeRatesRaw };
    const rates = fiatPerUsdFromRates(raw?.rates ?? {});
    const data = { rates };
    cache.set("fx", { time: Date.now(), data });
    stale.set("fx", { time: Date.now(), data });
    void setSharedCache(SHARED_KEY, data, SHARED_MAX_AGE_SECONDS);
    return NextResponse.json(data);
  } catch {
    if (canUseStale) return staleResponse(staleEntry!.data);
    if (shared) return staleResponse(shared.data);
    return NextResponse.json({ error: "Network error" }, { status: 500 });
  }
}