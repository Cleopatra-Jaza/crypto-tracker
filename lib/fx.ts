import { CURRENCIES, type CurrencyCode } from "./currency";

// CoinGecko /exchange_rates returns values relative to 1 BTC, e.g.
// { rates: { btc: { value: 1, type: "crypto" }, usd: { value: 12345, type: "fiat" }, ... } }
export type ExchangeRateEntry = { value: number; type: string };
export type ExchangeRatesRaw = Record<string, ExchangeRateEntry>;

// Map of currency code -> units of that fiat per 1 USD (USD itself is always 1).
export type FiatPerUsd = Partial<Record<CurrencyCode, number>>;

function isFiatPerUsdPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function fiatPerUsdFromRates(
  raw: ExchangeRatesRaw,
  codes: readonly CurrencyCode[] = CURRENCIES.map((c) => c.code)
): FiatPerUsd {
  const usd = raw?.usd;
  const usdValue = usd && isFiatPerUsdPositive(usd.value) ? usd.value : null;
  const out: FiatPerUsd = { usd: 1 };
  if (usdValue == null) return out;

  for (const code of codes) {
    if (code === "usd") continue;
    const entry = raw?.[code];
    if (!entry || entry.type !== "fiat") continue;
    if (!isFiatPerUsdPositive(entry.value)) continue;
    const perUsd = entry.value / usdValue;
    if (isFiatPerUsdPositive(perUsd)) out[code] = perUsd;
  }
  return out;
}

// Convert a live USD price into the target fiat using the fiat-per-USD rate.
// Falls back to the unchanged USD price when no usable rate is available.
export function convertUsdToFiat(
  usdPrice: number,
  fiatPerUsd: FiatPerUsd | null | undefined,
  code: string
): number {
  if (!Number.isFinite(usdPrice)) return usdPrice;
  const normalized = code.toLowerCase();
  if (normalized === "usd") return usdPrice;
  const rate = fiatPerUsd?.[normalized as CurrencyCode];
  if (!isFiatPerUsdPositive(rate)) return usdPrice;
  const converted = usdPrice * rate;
  return Number.isFinite(converted) ? converted : usdPrice;
}