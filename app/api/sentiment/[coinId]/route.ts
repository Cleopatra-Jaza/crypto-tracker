import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import * as Sentry from "@sentry/nextjs";
import { cgFetch } from "@/lib/coingecko";
import { parseRssItems, type NewsItem } from "@/lib/news";
import { getSharedCache, setSharedCache, getRedisClient } from "@/lib/cache";
import {
  extractText,
  normalizeSentimentResult,
  parseModelJson,
  type SentimentResult,
} from "@/lib/sentiment";

const TTL_MS = 3600 * 1000;
const SHARED_MAX_AGE_SECONDS = 3600;
const FEED_TIMEOUT_MS = 5000;
const USER_AGENT = "crypto-tracker-portfolio-project";
const FEEDS: { source: string; url: string }[] = [
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  {
    source: "CoinDesk",
    url: "https://www.coindesk.com/arc/outboundfeeds/rss/?outputType=xml",
  },
];

const cache = new Map<string, { time: number; data: SentimentResult }>();
const stale = new Map<string, { time: number; data: SentimentResult }>();
const STALE_MAX = 24 * 60 * 60 * 1000;

const RATE_LIMIT_MAX = 15;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const CACHE_CONTROL_OK = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
const CACHE_CONTROL_STALE = "public, max-age=60, s-maxage=300, stale-while-revalidate=86400";
const CACHE_CONTROL_ERROR = "no-store";

function jsonResponse(body: unknown, init?: { status?: number; headers?: Record<string, string> }) {
  return NextResponse.json(body, {
    status: init?.status,
    headers: {
      "Cache-Control": init?.status && init.status >= 400 ? CACHE_CONTROL_ERROR : CACHE_CONTROL_OK,
      ...(init?.headers ?? {}),
    },
  });
}

function staleResponse(data: SentimentResult) {
  return NextResponse.json(data, {
    headers: {
      "X-Cache-Stale": "1",
      "Cache-Control": CACHE_CONTROL_STALE,
    },
  });
}

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 100);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 100);
  return "unknown";
}

async function checkRateLimit(ip: string): Promise<{ ok: boolean; retryAfterSeconds?: number }> {
  try {
    const redis = getRedisClient();
    if (!redis) return { ok: true };
    const key = `rl:sentiment:${ip}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, RATE_LIMIT_WINDOW_SECONDS);
    }
    if (count > RATE_LIMIT_MAX) {
      let ttl = -1;
      try {
        const rawTtl = await redis.ttl(key);
        ttl = typeof rawTtl === "number" ? rawTtl : -1;
      } catch {
        ttl = -1;
      }
      return {
        ok: false,
        retryAfterSeconds: ttl > 0 ? ttl : RATE_LIMIT_WINDOW_SECONDS,
      };
    }
    return { ok: true };
  } catch (err) {
    console.warn("[sentiment] rate limit check failed", err);
    return { ok: true };
  }
}

function isValidCoinId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id) && id.length > 0 && id.length <= 100;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

async function fetchHeadlines(): Promise<NewsItem[]> {
  const results = await Promise.allSettled(
    FEEDS.map(async (feed) => {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`${feed.source} feed failed: ${res.status}`);
      const xml = await res.text();
      return parseRssItems(xml, feed.source);
    })
  );

  const items: NewsItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
  }

  const seen = new Set<string>();
  const unique = items.filter((item) => {
    if (seen.has(item.link)) return false;
    seen.add(item.link);
    return true;
  });
  unique.sort((a, b) => {
    if (a.publishedAt === null && b.publishedAt === null) return 0;
    if (a.publishedAt === null) return 1;
    if (b.publishedAt === null) return -1;
    return b.publishedAt - a.publishedAt;
  });
  return unique.slice(0, 12);
}

type CoinMetrics = {
  name: string;
  symbol: string;
  priceUsd: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  marketCapUsd: number | null;
  volumeUsd: number | null;
};

async function fetchCoinMetrics(coinId: string): Promise<CoinMetrics | null> {
  try {
    const res = await cgFetch(
      `/coins/${encodeURIComponent(coinId)}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`,
      600
    );
    if (!res.ok) return null;
    const raw = (await res.json()) as Record<string, unknown>;
    const marketData =
      raw.market_data && typeof raw.market_data === "object"
        ? (raw.market_data as Record<string, unknown>)
        : {};
    const usd = (field: string): number | null => {
      const v = marketData[field];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        return asNumber((v as Record<string, unknown>).usd);
      }
      return asNumber(v);
    };
    return {
      name: typeof raw.name === "string" ? raw.name : coinId,
      symbol:
        typeof raw.symbol === "string" ? raw.symbol.toUpperCase() : coinId.toUpperCase(),
      priceUsd: usd("current_price"),
      change24h: usd("price_change_percentage_24h_in_currency") ?? asNumber(marketData.price_change_percentage_24h),
      change7d: usd("price_change_percentage_7d_in_currency") ?? asNumber(marketData.price_change_percentage_7d),
      change30d: usd("price_change_percentage_30d_in_currency") ?? asNumber(marketData.price_change_percentage_30d),
      marketCapUsd: usd("market_cap"),
      volumeUsd: usd("total_volume"),
    };
  } catch {
    return null;
  }
}

function buildPrompt(metrics: CoinMetrics | null, headlines: NewsItem[], coinId: string): string {
  const coinLabel = metrics ? `${metrics.name} (${metrics.symbol})` : coinId;
  const metricsBlock = metrics
    ? [
        `Price (USD): ${metrics.priceUsd ?? "N/A"}`,
        `24h change (%): ${metrics.change24h ?? "N/A"}`,
        `7d change (%): ${metrics.change7d ?? "N/A"}`,
        `30d change (%): ${metrics.change30d ?? "N/A"}`,
        `Market cap (USD): ${metrics.marketCapUsd ?? "N/A"}`,
        `24h volume (USD): ${metrics.volumeUsd ?? "N/A"}`,
      ].join("\n")
    : "Market metrics unavailable.";
  const headlineBlock =
    headlines.length > 0
      ? headlines.map((h, i) => `${i + 1}. [${h.source}] ${h.title}`).join("\n")
      : "No recent headlines available.";

  return [
    `Analyze crypto market sentiment for ${coinLabel}.`,
    "Use the recent crypto news headlines and the coin's market metrics below.",
    "Return ONLY valid JSON with this exact shape:",
    '{"sentiment":"Bullish|Bearish|Neutral","score":0-100,"summary":"concise 2-sentence explanation","drivers":["short factor 1","short factor 2","short factor 3"]}',
    "Rules: score 0=very bearish, 100=very bullish. summary must be exactly 2 concise sentences. drivers must contain exactly 3 short strings.",
    "",
    "Coin metrics:",
    metricsBlock,
    "",
    "Recent headlines:",
    headlineBlock,
  ].join("\n");
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ coinId: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(ip);
    if (!rate.ok) {
      const retryAfter = String(rate.retryAfterSeconds ?? RATE_LIMIT_WINDOW_SECONDS);
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": retryAfter,
          },
        }
      );
    }

    const { coinId: rawCoinId } = await params;
    const coinId = rawCoinId.trim().toLowerCase();

    if (!isValidCoinId(coinId)) {
      return jsonResponse({ error: "Invalid coin id" }, { status: 400 });
    }

    const cacheKey = `sentiment:${coinId}`;

    const cached = cache.get(coinId);
    if (cached && Date.now() - cached.time < TTL_MS) {
      return jsonResponse(cached.data);
    }

    const shared = await getSharedCache<SentimentResult>(cacheKey);
    if (shared && Date.now() - shared.fetchedAt < TTL_MS) {
      cache.set(coinId, { time: shared.fetchedAt, data: shared.data });
      return jsonResponse(shared.data);
    }

    const staleEntry = stale.get(coinId);
    const canUseStale = staleEntry && Date.now() - staleEntry.time < STALE_MAX;

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      if (canUseStale) return staleResponse(staleEntry!.data);
      return jsonResponse({ error: "Sentiment analysis is not configured" }, { status: 503 });
    }

    try {
      const [metrics, headlines] = await Promise.all([
        fetchCoinMetrics(coinId),
        fetchHeadlines().catch(() => [] as NewsItem[]),
      ]);

      if (!metrics && headlines.length === 0) {
        if (canUseStale) return staleResponse(staleEntry!.data);
        return jsonResponse({ error: "Unable to gather data for sentiment analysis" }, { status: 502 });
      }

      const ai = new GoogleGenAI({ apiKey });
      const prompt = buildPrompt(metrics, headlines, coinId);

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: { responseMimeType: "application/json" },
      });

      const text = extractText(response);
      const parsed = parseModelJson(text);
      const normalized = normalizeSentimentResult(parsed);
      if (!normalized) {
        if (canUseStale) return staleResponse(staleEntry!.data);
        return jsonResponse({ error: "Sentiment analysis returned an invalid response" }, { status: 502 });
      }

      const data: SentimentResult = { ...normalized, updatedAt: new Date().toISOString() };

      cache.set(coinId, { time: Date.now(), data });
      stale.set(coinId, { time: Date.now(), data });
      void setSharedCache(cacheKey, data, SHARED_MAX_AGE_SECONDS);

      return jsonResponse(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: unknown })?.status === "number"
          ? (err as { status: number }).status
          : undefined;
      const isRateLimit =
        status === 429 || /rate limit|quota|resource exhausted|429/i.test(message);

      if (canUseStale) return staleResponse(staleEntry!.data);
      if (isRateLimit) {
        return jsonResponse(
          { error: "Sentiment analysis rate limit reached, please try again later" },
          { status: 429 }
        );
      }

      Sentry.captureException(err);
      console.warn("[sentiment]", err);
      return jsonResponse({ error: "Sentiment analysis unavailable" }, { status: 502 });
    }
  } catch (err) {
    Sentry.captureException(err);
    console.warn("[sentiment] handler error", err);
    return NextResponse.json(
      { error: "Sentiment analysis unavailable" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
