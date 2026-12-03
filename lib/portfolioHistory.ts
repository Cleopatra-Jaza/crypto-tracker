// Pure helpers for the portfolio historical performance chart.
// A "price series" is an array of [milliseconds, price] tuples (CoinGecko
// market_chart shape). A holding is the user's position in one coin.

export type PricePoint = [number, number];

export type HoldingLike = {
  coinId: string;
  amount: number;
};

export type PortfolioValuePoint = {
  time: number; // unix seconds (Lightweight Charts UTCTimestamp)
  value: number; // total portfolio value at that time
};

export type PortfolioHistorySummary = {
  points: PortfolioValuePoint[];
  first: number | null;
  last: number | null;
  changeAbs: number | null;
  changePct: number | null;
};

// Build a total-value series by summing amount * price across holdings at each
// timestamp. Only timestamps present in every priced coin are used so the total
// is always complete (no partial holdings). Coins without a usable series are
// ignored. The result is sorted ascending by time and de-duplicated.
export function computePortfolioValueSeries(
  holdings: HoldingLike[],
  priceSeriesByCoin: Record<string, PricePoint[]>
): PortfolioValuePoint[] {
  const usable = holdings
    .map((h) => ({ coinId: h.coinId, amount: h.amount, series: priceSeriesByCoin[h.coinId] }))
    .filter(
      (h) =>
        Number.isFinite(h.amount) &&
        Array.isArray(h.series) &&
        h.series.length > 0
    );

  if (usable.length === 0) return [];

  // Map each coin's series to a Map<time, price> for O(1) lookups.
  const maps = usable.map((h) => {
    const m = new Map<number, number>();
    for (const [ms, price] of h.series) {
      if (Number.isFinite(ms) && Number.isFinite(price)) {
        m.set(Math.floor(ms / 1000), price);
      }
    }
    return { amount: h.amount, map: m };
  });

  // Candidate timestamps = intersection of all coin maps.
  let common: Set<number> | null = null;
  for (const { map } of maps) {
    const keys = new Set<number>(map.keys());
    if (common === null) {
      common = keys;
    } else {
      const prev: Set<number> = common;
      const next = new Set<number>();
      for (const t of prev) {
        if (keys.has(t)) next.add(t);
      }
      common = next;
    }
  }
  if (!common || common.size === 0) return [];

  const times = Array.from(common).sort((a, b) => a - b);
  const points: PortfolioValuePoint[] = [];
  for (const time of times) {
    let value = 0;
    for (const { amount, map } of maps) {
      value += amount * (map.get(time) ?? 0);
    }
    points.push({ time, value });
  }
  return points;
}

export function summarizePortfolioHistory(
  points: PortfolioValuePoint[]
): PortfolioHistorySummary {
  if (points.length === 0) {
    return { points, first: null, last: null, changeAbs: null, changePct: null };
  }
  const first = points[0].value;
  const last = points[points.length - 1].value;
  const changeAbs = last - first;
  const changePct = first > 0 ? (changeAbs / first) * 100 : null;
  return { points, first, last, changeAbs, changePct };
}