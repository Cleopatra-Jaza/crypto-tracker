"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatMoney } from "@/lib/currency";
import { usePushNotifications } from "@/lib/usePushNotifications";
import EmptyState, { AlertsIcon } from "@/components/EmptyState";
import { useToast } from "@/components/Toast";
import { useDemoMode, newDemoAlertId } from "@/lib/demoMode";

type Coin = { id: string; name: string; current_price: number };
type Alert = {
  id: string;
  coinId: string;
  coinName: string;
  targetPrice: number;
  direction: string;
  triggeredAt: string | null;
  createdAt: string;
  notifyEmail?: boolean;
};

export default function AlertsView() {
  const demo = useDemoMode();
  const [coins, setCoins] = useState<Coin[]>([]);
  const [realAlerts, setRealAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [coinId, setCoinId] = useState("");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [targetPrice, setTargetPrice] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState("");
  const [checkErr, setCheckErr] = useState("");
  const [notif, setNotif] = useState<NotificationPermission | "unsupported">("default");
  const [notifyEmail, setNotifyEmail] = useState(false);
  const push = usePushNotifications();
  const toast = useToast();

  const alerts = demo.isDemo ? (demo.alerts as Alert[]) : realAlerts;

  async function load() {
    setLoading(true);
    try {
      const cRes = await fetch("/api/coins?currency=usd", { cache: "no-store" });
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData)) {
          setCoins(cData.map((c: { id: string; name: string; current_price: number }) => ({
            id: c.id, name: c.name, current_price: c.current_price,
          })));
          if (!coinId && cData.length > 0) setCoinId(cData[0].id);
        }
      }

      if (demo.isDemo) {
        setUnauthorized(false);
        return;
      }

      const aRes = await fetch("/api/alerts", { cache: "no-store" });
      if (aRes.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setRealAlerts(Array.isArray(aData?.alerts) ? aData.alerts : []);
      }
      setUnauthorized(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setNotif(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo.isDemo]);

  const selected = coins.find((c) => c.id === coinId);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const tp = Number(targetPrice);
    if (!Number.isFinite(tp) || tp <= 0) {
      setError("Target price must be a finite number greater than 0");
      return;
    }
    const coin = coins.find((c) => c.id === coinId);
    if (!coin) { setError("Select a coin"); return; }
    setSubmitting(true);
    try {
      if (demo.isDemo) {
        demo.setAlerts((prev) => [
          {
            id: newDemoAlertId(),
            coinId: coin.id,
            coinName: coin.name,
            targetPrice: tp,
            direction,
            triggeredAt: null,
            createdAt: new Date().toISOString(),
            notifyEmail,
          },
          ...prev,
        ]);
      } else {
        const res = await fetch("/api/alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ coinId: coin.id, coinName: coin.name, targetPrice: tp, direction, notifyEmail }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(typeof data?.error === "string" ? data.error : "Failed to create alert");
          return;
        }
        await load();
      }
      setTargetPrice("");
      toast.push("Price alert created");
    } finally {
      setSubmitting(false);
    }
  }

  async function onDelete(id: string) {
    if (demo.isDemo) {
      demo.setAlerts((prev) => prev.filter((a) => a.id !== id));
      return;
    }
    await fetch(`/api/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  async function requestNotif() {
    if (typeof Notification === "undefined") return;
    const p = await Notification.requestPermission();
    setNotif(p);
  }

  async function onCheckNow() {
    setChecking(true);
    setCheckMsg("");
    setCheckErr("");
    try {
      if (demo.isDemo) {
        const priceById = new Map(coins.map((c) => [c.id, c.current_price]));
        const now = new Date().toISOString();
        const triggered: { id: string; coinId: string; coinName: string; targetPrice: number; direction: string; price: number }[] = [];
        demo.setAlerts((prev) =>
          prev.map((a) => {
            if (a.triggeredAt) return a;
            const price = priceById.get(a.coinId);
            if (typeof price !== "number") return a;
            const hit = a.direction === "above" ? price >= a.targetPrice : price <= a.targetPrice;
            if (!hit) return a;
            triggered.push({ id: a.id, coinId: a.coinId, coinName: a.coinName, targetPrice: a.targetPrice, direction: a.direction, price });
            return { ...a, triggeredAt: now };
          })
        );
        const checked = alerts.filter((a) => a.triggeredAt == null).length;
        const activeIds = Array.from(new Set(alerts.filter((a) => a.triggeredAt == null).map((a) => a.coinId)));
        const priceStr = activeIds
          .map((id) => {
            const p = priceById.get(id);
            return typeof p === "number" ? `${id} ${formatMoney(p, "usd")}` : null;
          })
          .filter(Boolean)
          .join(", ");
        setCheckMsg(`Checked ${checked} alert(s).${priceStr ? ` Prices: ${priceStr}.` : ""} Triggered: ${triggered.length}`);
        if (triggered.length > 0) {
          window.dispatchEvent(new CustomEvent("alert-triggered", { detail: triggered }));
        }
        return;
      }

      const res = await fetch("/api/alerts/check", { method: "POST", cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errText = typeof data?.error === "string" ? data.error : "Request failed";
        console.error("check now failed", res.status, data);
        setCheckErr(`Check failed (HTTP ${res.status}: ${errText})`);
      } else {
        const checked = typeof data?.checked === "number" ? data.checked : 0;
        const prices = data?.prices && typeof data.prices === "object" ? data.prices : {};
        const priceStr = Object.entries(prices)
          .map(([id, p]) => `${id} ${formatMoney(typeof p === "number" ? p : null, "usd")}`)
          .join(", ");
        const trigCount = Array.isArray(data?.triggered) ? data.triggered.length : 0;
        setCheckMsg(
          `Checked ${checked} alert(s).${priceStr ? ` Prices: ${priceStr}.` : ""} Triggered: ${trigCount}`
        );
        if (trigCount > 0) {
          window.dispatchEvent(new CustomEvent("alert-triggered", { detail: data.triggered }));
        }
      }
      await load();
    } catch (e) {
      console.error("check now error", e);
      setCheckErr("Check failed (network error)");
    } finally {
      setChecking(false);
    }
  }
  if (unauthorized) {
    return (
      <main className="mx-auto max-w-4xl w-full min-w-0 px-4 py-6 pb-24 md:px-6 md:py-6 md:pb-0">
        <h1 className="mb-4 text-xl font-medium md:text-3xl md:font-bold">Price alerts</h1>
        <p className="mb-4 text-[var(--foreground)]">Please sign in to use price alerts.</p>
        <Link
          href="/api/auth/signin"
          className="inline-flex min-h-11 items-center rounded-lg border border-[var(--input-border)] px-4 py-2 text-blue-500"
        >
          Sign in
        </Link>
      </main>
    );
  }

  const active = alerts.filter((a) => a.triggeredAt == null);
  const triggered = alerts.filter((a) => a.triggeredAt != null);

  return (
    <main className="mx-auto max-w-4xl w-full min-w-0 px-4 py-6 pb-24 md:px-6 md:py-6 md:pb-0">
      <h1 className="mb-2 text-xl font-medium md:mb-4 md:text-3xl md:font-bold">Price alerts</h1>
      <p className="mb-4 text-xs text-[var(--muted)] md:text-sm">
        Alerts are checked every minute while this site is open in a browser tab. Email alerts are also checked in the background about every 15 minutes, so the email can arrive a little late. All prices are in USD.
      </p>

      <div className="mb-4 grid grid-cols-1 gap-2 md:flex md:flex-wrap md:items-center">
        {notif === "default" && (
          <button
            onClick={requestNotif}
            className="min-h-11 w-full rounded-lg border border-[var(--input-border)] px-4 py-2 text-sm md:min-h-0 md:w-auto"
          >
            Enable browser notifications
          </button>
        )}
        {push.supported && (
          <button
            onClick={() => (push.subscribed ? push.disable() : push.enable())}
            disabled={push.busy}
            className={`min-h-11 w-full rounded-lg border px-4 py-2 text-sm disabled:opacity-50 md:min-h-0 md:w-auto ${
              push.subscribed
                ? "border-green-500 bg-green-500 text-black"
                : "border-[var(--input-border)]"
            }`}
          >
            {push.subscribed ? "Push enabled âœ“" : "Enable Push Notifications"}
          </button>
        )}
        <button
          onClick={onCheckNow}
          disabled={checking}
          className="min-h-11 w-full rounded-lg border border-[var(--input-border)] px-4 py-2 text-sm disabled:opacity-50 md:min-h-0 md:w-auto"
        >
          {checking ? "Checking..." : "Check now"}
        </button>
      </div>
      {notif === "denied" && (
        <p className="mb-2 break-words text-sm text-[var(--muted)]">
          Notifications are blocked in your browser settings.
        </p>
      )}
      {checkMsg && <p className="mb-2 break-words text-sm text-[var(--muted)]">{checkMsg}</p>}
      {checkErr && <p className="mb-2 break-words text-sm text-red-700 dark:text-red-500">{checkErr}</p>}

      <form
        id="new-alert"
        onSubmit={onSubmit}
        className="mb-4 space-y-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 md:rounded-lg md:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Coin</label>
            <select
              value={coinId}
              onChange={(e) => setCoinId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent px-3 py-2 text-base md:min-h-0 md:text-sm"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {selected && (
              <p className="mt-1 text-xs text-[var(--muted)]">
                Current: {formatMoney(selected.current_price, "usd")}
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Direction</label>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as "above" | "below")}
              className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent px-3 py-2 text-base md:min-h-0 md:text-sm"
            >
              <option value="above">Goes above</option>
              <option value="below">Drops below</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Target price (USD)</label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent px-3 py-2 text-base md:min-h-0 md:text-sm"
            />
          </div>
        </div>
        <div>
          <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-0">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>Also email me when this alert triggers</span>
          </label>
          <p className="mt-1 break-words text-xs text-[var(--muted)]">
            The email goes to your sign-in email address. It may land in your spam folder at first, please mark it as not spam. Up to 10 active email alerts.
          </p>
        </div>
        {push.supported && (
          <div>
            <label className="flex min-h-11 items-start gap-3 text-sm md:min-h-0">
              <input
                type="checkbox"
                checked={push.subscribed}
                onChange={(e) => (e.target.checked ? push.enable() : push.disable())}
                disabled={push.busy}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <span>Enable Push Notifications on this device</span>
            </label>
            <p className="mt-1 break-words text-xs text-[var(--muted)]">
              Get a Web Push notification when an alert triggers, even when this site is closed.
            </p>
            {push.error && (
              <p className="mt-1 break-words text-xs text-red-700 dark:text-red-500">{push.error}</p>
            )}
          </div>
        )}
        {error && <p className="text-sm text-red-700 dark:text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
            className="min-h-11 w-full rounded-lg border border-green-500 bg-green-500 px-4 py-2 text-black transition hover:shadow-lg hover:shadow-green-500/20 disabled:opacity-50 md:min-h-0 md:w-auto"
        >
          Add alert
        </button>
      </form>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded bg-[var(--skeleton)]" />
          ))}
        </div>
      ) : (
        <>
          <h2 className="mb-2 text-lg font-semibold md:text-xl">Active alerts</h2>
          {active.length === 0 ? (
            <div className="mb-6">
              <EmptyState
                icon={<AlertsIcon />}
                title="No active alerts"
                description="Create an alert above to get notified when a coin crosses your target price."
                action={
                  <button
                    onClick={() =>
                      document
                        .getElementById("new-alert")
                        ?.scrollIntoView({ behavior: "smooth", block: "center" })
                    }
                    className="rounded-lg border border-green-500 bg-green-500 px-4 py-2 text-sm text-black transition hover:shadow-lg hover:shadow-green-500/20"
                  >
                    Create an alert
                  </button>
                }
              />
            </div>
          ) : (
            <>
              <ul className="mb-6 space-y-2 md:hidden">
                {active.map((a) => (
                  <li
                    key={a.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 border-l-4 ${
                      a.direction === "above" ? "border-l-green-500" : "border-l-red-500"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        className={`mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                          a.direction === "above" ? "bg-green-500" : "bg-red-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{a.coinName}</div>
                        <div className="text-sm text-[var(--foreground)]">
                          {a.direction === "above" ? "Goes above" : "Drops below"}{" "}
                          {formatMoney(a.targetPrice, "usd")}
                        </div>
                        {a.notifyEmail && (
                          <div className="text-xs text-[var(--muted)]">Email on</div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => onDelete(a.id)}
                      className="min-h-11 min-w-[44px] shrink-0 rounded border border-[var(--input-border)] px-3 py-1 text-sm"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
              <ul className="mb-6 hidden space-y-2 md:block">
                {active.map((a) => (
                  <li key={a.id} className="flex items-center justify-between rounded border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
                    <span>
                      {a.coinName} {a.direction} {formatMoney(a.targetPrice, "usd")}
                      {a.notifyEmail && (
                        <span className="ml-2 text-xs text-[var(--muted)]">Email on</span>
                      )}
                    </span>
                    <button
                      onClick={() => onDelete(a.id)}
                      className="rounded border border-[var(--input-border)] px-2 py-1 text-sm"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="mb-2 text-lg font-semibold md:text-xl">Triggered alerts</h2>
          {triggered.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No triggered alerts.</p>
          ) : (
            <>
              <ul className="space-y-2 md:hidden">
                {triggered.map((a) => (
                  <li
                    key={a.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 border-l-4 ${
                      a.direction === "above" ? "border-l-green-500" : "border-l-red-500"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        className={`mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                          a.direction === "above" ? "bg-green-500" : "bg-red-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{a.coinName}</div>
                        <div className="text-sm text-[var(--foreground)]">
                          {a.direction === "above" ? "Goes above" : "Drops below"}{" "}
                          {formatMoney(a.targetPrice, "usd")}
                        </div>
                        {a.notifyEmail && (
                          <div className="text-xs text-[var(--muted)]">Email on</div>
                        )}
                        {a.triggeredAt && (
                          <div className="text-xs text-[var(--muted)]">
                            {new Date(a.triggeredAt).toLocaleString()}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => onDelete(a.id)}
                      className="min-h-11 min-w-[44px] shrink-0 rounded border border-[var(--input-border)] px-3 py-1 text-sm"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
              <ul className="hidden space-y-2 md:block">
                {triggered.map((a) => (
                  <li key={a.id} className="flex items-center justify-between rounded border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
                    <span>
                      {a.coinName} {a.direction} {formatMoney(a.targetPrice, "usd")}
                      {a.notifyEmail && (
                        <span className="ml-2 text-xs text-[var(--muted)]">Email on</span>
                      )}
                      {a.triggeredAt && (
                        <span className="ml-2 text-xs text-[var(--muted)]">
                          {new Date(a.triggeredAt).toLocaleString()}
                        </span>
                      )}
                    </span>
                    <button
                      onClick={() => onDelete(a.id)}
                      className="rounded border border-[var(--input-border)] px-2 py-1 text-sm"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </main>
  );
}

