import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { cgFetch } from "@/lib/coingecko";
import { getSharedCache, setSharedCache } from "@/lib/cache";
import {
  computePortfolioValueSeries,
  summarizePortfolioHistory,
  type PricePoint,
} from "@/lib/portfolioHistory";

const RANGE_DAYS: Record<string, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "365d": 365,
};

const TTL = 10 * 60 * 1000;
const STALE_MAX = 24 * 60 * 60 * 1000;
const SHARED_MAX_AGE_SECONDS = 60 * 60;
const MAX_COINS = 50;

const cache = new Map<string, { time: number; data: unknown }>();
const stale = new Map<string, { time: number; data: unknown }>();

function staleResponse(data: unknown) {
  return NextResponse.json(data, { headers: { "X-Cache-Stale": "1" } });
}

function validCoinId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id) && id.length <= 100;
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") ?? "30d";
  const days = RANGE_DAYS[range];
  if (!days) {
    return NextResponse.json(
      { error: "range must be one of 7d, 30d, 90d, 365d" },
      { status: 400 }
    );
  }

  try {
    const holdings = await db.holding.findMany({
      where: { userId: session.user.id },
      select: { coinId: true, amount: true },
    });

    // Aggregate duplicate coinIds into a single amount.
    const amountByCoin = new Map<string, number>();
    for (const h of holdings) {
      if (!validCoinId(h.coinId)) continue;
      const amount = Number(h.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      amountByCoin.set(h.coinId, (amountByCoin.get(h.coinId) ?? 0) + amount);
    }

    const coinIds = [...amountByCoin.keys()].slice(0, MAX_COINS);
    if (coinIds.length === 0) {
      return NextResponse.json({ range, points: [], summary: summarizePortfolioHistory([]) });
    }

    const cacheKey = `portfolio-history:${session.user.id}:${range}:${coinIds.slice().sort().join(",")}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.time < TTL) {
      return NextResponse.json(cached.data);
    }

    const shared = await getSharedCache<unknown>(cacheKey);
    if (shared && Date.now() - shared.fetchedAt < TTL) {
      cache.set(cacheKey, { time: shared.fetchedAt, data: shared.data });
      return NextResponse.json(shared.data);
    }

    const staleEntry = stale.get(cacheKey);
    const canUseStale = staleEntry && Date.now() - staleEntry.time < STALE_MAX;

    const priceSeriesByCoin: Record<string, PricePoint[]> = {};
    let unavailable = false;

    for (const coinId of coinIds) {
      try {
        const res = await cgFetch(
          `/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`,
          600
        );
        if (!res.ok) {
          unavailable = true;
          continue;
        }
        const raw = (await res.json()) as { prices?: PricePoint[] };
        if (Array.isArray(raw?.prices)) {
          priceSeriesByCoin[coinId] = raw.prices;
        }
      } catch {
        unavailable = true;
      }
    }

    if (unavailable && Object.keys(priceSeriesByCoin).length === 0) {
      if (canUseStale) return staleResponse(staleEntry!.data);
      if (shared) return staleResponse(shared.data);
      return NextResponse.json({ error: "Price history unavailable" }, { status: 502 });
    }

    const holdingsForCalc = coinIds.map((coinId) => ({
      coinId,
      amount: amountByCoin.get(coinId) ?? 0,
    }));
    const points = computePortfolioValueSeries(holdingsForCalc, priceSeriesByCoin);
    const data = {
      range,
      points,
      summary: summarizePortfolioHistory(points),
    };

    cache.set(cacheKey, { time: Date.now(), data });
    stale.set(cacheKey, { time: Date.now(), data });
    void setSharedCache(cacheKey, data, SHARED_MAX_AGE_SECONDS);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}