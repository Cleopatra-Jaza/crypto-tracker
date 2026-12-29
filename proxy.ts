import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { rateLimit, rateLimitHeaders } from "@/lib/rateLimit";

function isExcludedApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/auth") || pathname.startsWith("/api/cron");
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (!pathname.startsWith("/api/") || isExcludedApiPath(pathname)) {
    return NextResponse.next();
  }

  try {
    const result = await rateLimit(req, { limit: 60, windowSeconds: 60, prefix: "rl:api" });

    if (result.ok) {
      const res = NextResponse.next();
      const headers = rateLimitHeaders(result);
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    }

    const headers = rateLimitHeaders(result);
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          ...headers,
        },
      }
    );
  } catch (err) {
    // Fail open when rate-limit infrastructure is unavailable.
    console.warn("[proxy] rate limit check failed open", err);
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/api/:path*"],
};
