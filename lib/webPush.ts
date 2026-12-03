import * as webpush from "web-push";
import { db } from "@/lib/db";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

let configured = false;

function ensureConfigured(): boolean {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@example.com";
  try {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
    return true;
  } catch {
    return false;
  }
}

export function buildAlertPushPayload(input: {
  coinName: string;
  coinId: string;
  direction: string;
  targetPrice: number;
  currentPrice: number;
}): PushPayload {
  const dir = input.direction === "below" ? "dropped below" : "went above";
  return {
    title: `${input.coinName} price alert`,
    body: `${input.coinName} ${dir} $${input.targetPrice.toLocaleString("en", {
      maximumFractionDigits: 2,
    })} (now $${input.currentPrice.toLocaleString("en", { maximumFractionDigits: 2 })})`,
    url: `/coin/${input.coinId}`,
    tag: `alert-${input.coinId}`,
  };
}

export function isPushConfigured(): boolean {
  return ensureConfigured();
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number }> {
  if (!ensureConfigured()) return { sent: 0, failed: 0 };

  let subscriptions;
  try {
    subscriptions = await db.pushSubscription.findMany({ where: { userId } });
  } catch {
    return { sent: 0, failed: 0 };
  }
  if (subscriptions.length === 0) return { sent: 0, failed: 0 };

  const body = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;

  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body
      );
      sent++;
    } catch (err) {
      failed++;
      const status = (err as { statusCode?: number })?.statusCode;
      // 404/410 mean the subscription is gone; prune it.
      if (status === 404 || status === 410) {
        await db.pushSubscription
          .delete({ where: { id: sub.id } })
          .catch(() => undefined);
      }
    }
  }

  return { sent, failed };
}