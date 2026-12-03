export type DcaFrequency = "weekly" | "monthly";
export type DcaHorizon = "30d" | "90d" | "365d";

export type PricePoint = [number, number]; // [milliseconds, price]

export type DcaInput = {
  amountPerInterval: number;
  frequency: DcaFrequency;
  prices: PricePoint[];
  currentPrice: number;
};

export type DcaResult = {
  totalInvested: number;
  coins: number;
  currentValue: number;
  profit: number;
  roiPct: number | null;
  intervals: number;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

export function intervalStepMs(frequency: DcaFrequency): number {
  return frequency === "weekly" ? WEEK_MS : MONTH_MS;
}

function emptyResult(): DcaResult {
  return {
    totalInvested: 0,
    coins: 0,
    currentValue: 0,
    profit: 0,
    roiPct: null,
    intervals: 0,
  };
}

// Simulate a dollar-cost-averaging plan: invest `amountPerInterval` at a fixed
// cadence (weekly/monthly) from the first to the last available historical
// price, buying at the last known price at or before each interval. Values are
// in the same currency as the supplied prices and currentPrice.
export function computeDca(input: DcaInput): DcaResult {
  const { amountPerInterval, frequency, prices, currentPrice } = input;
  if (
    !Array.isArray(prices) ||
    prices.length === 0 ||
    !Number.isFinite(amountPerInterval) ||
    amountPerInterval <= 0
  ) {
    return emptyResult();
  }

  const sorted = prices
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .slice()
    .sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) return emptyResult();

  const step = intervalStepMs(frequency);
  const start = sorted[0][0];
  const end = sorted[sorted.length - 1][0];

  const times: number[] = [];
  for (let t = start; t <= end; t += step) times.push(t);
  if (times.length === 0) times.push(start);

  let coins = 0;
  let invested = 0;
  let idx = 0;
  let lastPrice = sorted[0][1];

  for (const t of times) {
    while (idx < sorted.length && sorted[idx][0] <= t) {
      lastPrice = sorted[idx][1];
      idx++;
    }
    if (lastPrice > 0) {
      coins += amountPerInterval / lastPrice;
      invested += amountPerInterval;
    }
  }

  const cur = Number.isFinite(currentPrice) && currentPrice > 0
    ? currentPrice
    : sorted[sorted.length - 1][1];
  const currentValue = coins * cur;
  const profit = currentValue - invested;
  const roiPct = invested > 0 ? (profit / invested) * 100 : null;

  return {
    totalInvested: invested,
    coins,
    currentValue,
    profit,
    roiPct,
    intervals: times.length,
  };
}