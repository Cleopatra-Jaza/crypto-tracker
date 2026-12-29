import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { getRedisClient } from "@/lib/cache";

const RATE_LIMIT = 60;
const WINDOW = "1 m";

let limiter: Ratelimit | null | undefined;

function getLimiter(): Ratelimit | null {
  if (limiter !== undefined) return limiter;
  try {
    const redis = getRedisClient();
    if (!redis) {
      limiter = null;
      return limiter;
    }
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(RATE_LIMIT, WINDOW),
      prefix: "rl:api",
      analytics: false,
    });
  } catch (err) {
    console.warn("[middleware] rate limiter disabled", err);
    limiter = null;
  }
  return limiter;
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 100);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 100);
  return "unknown";
}

function isExcludedApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/auth") || pathname.startsWith("/api/cron");
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (!pathname.startsWith("/api/") || isExcludedApiPath(pathname)) {
    return NextResponse.next();
  }

  try {
    const rl = getLimiter();
    if (!rl) return NextResponse.next();

    const ip = getClientIp(req);
    const { success, limit, remaining, reset } = await rl.limit(ip);

    if (success) {
      const res = NextResponse.next();
      res.headers.set("X-RateLimit-Limit", String(limit));
      res.headers.set("X-RateLimit-Remaining", String(remaining));
      res.headers.set("X-RateLimit-Reset", String(reset));
      return res;
    }

    const retryAfterSeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
          "X-RateLimit-Limit": String(limit),
          "X-RateLimit-Remaining": String(Math.max(0, remaining)),
          "X-RateLimit-Reset": String(reset),
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    // Fail open when Redis/rate-limit infrastructure is unavailable.
    console.warn("[middleware] rate limit check failed open", err);
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/api/:path*"],
};
