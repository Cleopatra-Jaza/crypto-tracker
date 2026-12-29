import { getRedisClient } from "@/lib/cache";

export type RateLimitResult = {
  ok: boolean;
  limit: number;
  remaining: number;
  reset: number; // unix ms
};

type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

function getIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 100);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 100);
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 100);
  return "unknown";
}

function memoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.reset <= now) {
    const reset = now + windowMs;
    buckets.set(key, { count: 1, reset });
    // occasional cleanup
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (v.reset <= now) buckets.delete(k);
      }
    }
    return { ok: true, limit, remaining: limit - 1, reset };
  }
  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  return { ok: existing.count <= limit, limit, remaining, reset: existing.reset };
}

export async function rateLimit(
  req: Request,
  options?: { limit?: number; windowSeconds?: number; prefix?: string }
): Promise<RateLimitResult> {
  const limit = options?.limit ?? 60;
  const windowSeconds = options?.windowSeconds ?? 60;
  const prefix = options?.prefix ?? "rl:api";
  const windowMs = windowSeconds * 1000;
  const ip = getIp(req);
  const key = `${prefix}:${ip}`;

  try {
    const redis = getRedisClient();
    if (redis) {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }
      let ttl = windowSeconds;
      try {
        const rawTtl = await redis.ttl(key);
        if (typeof rawTtl === "number" && rawTtl > 0) ttl = rawTtl;
      } catch {
        // ignore ttl lookup failure
      }
      const reset = Date.now() + ttl * 1000;
      const remaining = Math.max(0, limit - count);
      return { ok: count <= limit, limit, remaining, reset };
    }
  } catch (err) {
    console.warn("[rateLimit] redis fallback to memory", err);
  }

  return memoryRateLimit(key, limit, windowMs);
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.reset),
  };
  if (!result.ok) headers["Retry-After"] = String(retryAfter);
  return headers;
}

export function withRateLimitHeaders<T extends Response>(res: T, result: RateLimitResult): T {
  const headers = rateLimitHeaders(result);
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export function rateLimitedResponse(result: RateLimitResult): Response {
  return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
    status: 429,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...rateLimitHeaders(result),
    },
  });
}
