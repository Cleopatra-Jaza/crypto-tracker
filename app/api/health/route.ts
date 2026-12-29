import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getRedisClient } from "@/lib/cache";

export async function GET() {
  const timestamp = new Date().toISOString();
  const checks = {
    database: false,
    redis: false,
  };

  try {
    await db.$queryRawUnsafe("SELECT 1");
    checks.database = true;
  } catch {
    checks.database = false;
  }

  try {
    const redis = getRedisClient();
    if (redis) {
      const pong = await redis.ping();
      checks.redis = pong === "PONG";
    } else {
      checks.redis = false;
    }
  } catch {
    checks.redis = false;
  }

  const ok = checks.database && checks.redis;
  return NextResponse.json(
    {
      status: ok ? "ok" : "unhealthy",
      timestamp,
    },
    { status: ok ? 200 : 503 }
  );
}
