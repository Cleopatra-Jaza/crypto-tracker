import { describe, it, expect } from "vitest";
import {
  computePortfolioValueSeries,
  summarizePortfolioHistory,
  type PricePoint,
} from "./portfolioHistory";

const T0 = 1_700_000_000_000; // ms
const HOUR = 60 * 60 * 1000;

function series(values: number[]): PricePoint[] {
  return values.map((v, i) => [T0 + i * HOUR, v] as PricePoint);
}

describe("computePortfolioValueSeries", () => {
  it("sums amount * price across holdings at each timestamp", () => {
    const holdings = [
      { coinId: "bitcoin", amount: 2 },
      { coinId: "ethereum", amount: 3 },
    ];
    const byCoin = {
      bitcoin: series([100, 200]),
      ethereum: series([10, 20]),
    };
    const out = computePortfolioValueSeries(holdings, byCoin);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ time: Math.floor(T0 / 1000), value: 2 * 100 + 3 * 10 });
    expect(out[1]).toEqual({
      time: Math.floor((T0 + HOUR) / 1000),
      value: 2 * 200 + 3 * 20,
    });
  });

  it("only uses timestamps present in every priced coin (intersection)", () => {
    const holdings = [
      { coinId: "a", amount: 1 },
      { coinId: "b", amount: 1 },
    ];
    const byCoin = {
      a: series([1, 2, 3]),
      // b is missing the middle timestamp
      b: [
        [T0, 10] as PricePoint,
        [T0 + 2 * HOUR, 30] as PricePoint,
      ],
    };
    const out = computePortfolioValueSeries(holdings, byCoin);
    expect(out.map((p) => p.value)).toEqual([1 * 1 + 10, 3 + 30]);
    expect(out).toHaveLength(2);
  });

  it("ignores holdings with no usable price series", () => {
    const holdings = [
      { coinId: "a", amount: 1 },
      { coinId: "missing", amount: 5 },
    ];
    const byCoin = { a: series([100, 200]) };
    const out = computePortfolioValueSeries(holdings, byCoin);
    expect(out.map((p) => p.value)).toEqual([100, 200]);
  });

  it("returns an empty array when there are no usable holdings", () => {
    expect(computePortfolioValueSeries([], {})).toEqual([]);
    expect(
      computePortfolioValueSeries([{ coinId: "x", amount: 1 }], {})
    ).toEqual([]);
  });

  it("sorts and de-duplicates timestamps", () => {
    const holdings = [{ coinId: "a", amount: 1 }];
    const byCoin = {
      a: [
        [T0 + 2 * HOUR, 300] as PricePoint,
        [T0, 100] as PricePoint,
        [T0, 100] as PricePoint, // duplicate
      ],
    };
    const out = computePortfolioValueSeries(holdings, byCoin);
    expect(out.map((p) => p.time)).toEqual([
      Math.floor(T0 / 1000),
      Math.floor((T0 + 2 * HOUR) / 1000),
    ]);
  });
});

describe("summarizePortfolioHistory", () => {
  it("computes first, last, absolute and percent change", () => {
    const points = [
      { time: 1, value: 100 },
      { time: 2, value: 150 },
    ];
    const s = summarizePortfolioHistory(points);
    expect(s.first).toBe(100);
    expect(s.last).toBe(150);
    expect(s.changeAbs).toBe(50);
    expect(s.changePct).toBeCloseTo(50, 5);
  });

  it("handles a negative change", () => {
    const s = summarizePortfolioHistory([
      { time: 1, value: 200 },
      { time: 2, value: 150 },
    ]);
    expect(s.changeAbs).toBe(-50);
    expect(s.changePct).toBeCloseTo(-25, 5);
  });

  it("returns nulls for an empty series", () => {
    const s = summarizePortfolioHistory([]);
    expect(s.first).toBeNull();
    expect(s.last).toBeNull();
    expect(s.changeAbs).toBeNull();
    expect(s.changePct).toBeNull();
  });

  it("returns null percent change when the first value is zero", () => {
    const s = summarizePortfolioHistory([
      { time: 1, value: 0 },
      { time: 2, value: 10 },
    ]);
    expect(s.changeAbs).toBe(10);
    expect(s.changePct).toBeNull();
  });
});