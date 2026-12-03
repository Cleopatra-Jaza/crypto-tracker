import { describe, it, expect } from "vitest";
import { computeDca, intervalStepMs } from "./dca";

const DAY = 24 * 60 * 60 * 1000;
const T0 = 1_700_000_000_000;

// 90 daily points, constant price 100.
function flatSeries(days: number, price: number): [number, number][] {
  return Array.from({ length: days }, (_, i) => [T0 + i * DAY, price] as [number, number]);
}

describe("intervalStepMs", () => {
  it("uses 7 days for weekly and 30 days for monthly", () => {
    expect(intervalStepMs("weekly")).toBe(7 * DAY);
    expect(intervalStepMs("monthly")).toBe(30 * DAY);
  });
});

describe("computeDca", () => {
  it("returns zeros for empty or invalid input", () => {
    expect(computeDca({ amountPerInterval: 100, frequency: "monthly", prices: [], currentPrice: 100 })).toEqual({
      totalInvested: 0,
      coins: 0,
      currentValue: 0,
      profit: 0,
      roiPct: null,
      intervals: 0,
    });
    expect(
      computeDca({ amountPerInterval: 0, frequency: "monthly", prices: flatSeries(90, 100), currentPrice: 100 })
        .intervals
    ).toBe(0);
  });

  it("invests at each monthly interval and accumulates coins", () => {
    const prices = flatSeries(90, 100); // 90 days, price 100
    const r = computeDca({ amountPerInterval: 100, frequency: "monthly", prices, currentPrice: 100 });
    // 90 days / 30-day step => intervals at day 0, 30, 60 => 3 investments
    expect(r.intervals).toBe(3);
    expect(r.totalInvested).toBeCloseTo(300, 6);
    expect(r.coins).toBeCloseTo(3, 6); // 100/100 * 3
    expect(r.currentValue).toBeCloseTo(300, 6);
    expect(r.profit).toBeCloseTo(0, 6);
    expect(r.roiPct).toBeCloseTo(0, 6);
  });

  it("uses more intervals for weekly than monthly over the same span", () => {
    const prices = flatSeries(90, 50);
    const weekly = computeDca({ amountPerInterval: 10, frequency: "weekly", prices, currentPrice: 50 });
    const monthly = computeDca({ amountPerInterval: 10, frequency: "monthly", prices, currentPrice: 50 });
    expect(weekly.intervals).toBeGreaterThan(monthly.intervals);
    expect(weekly.totalInvested).toBeGreaterThan(monthly.totalInvested);
  });

  it("computes profit and ROI when the current price is higher", () => {
    const prices = flatSeries(90, 100);
    const r = computeDca({ amountPerInterval: 100, frequency: "monthly", prices, currentPrice: 150 });
    expect(r.totalInvested).toBeCloseTo(300, 6);
    expect(r.coins).toBeCloseTo(3, 6);
    expect(r.currentValue).toBeCloseTo(450, 6);
    expect(r.profit).toBeCloseTo(150, 6);
    expect(r.roiPct).toBeCloseTo(50, 6);
  });

  it("computes a negative ROI when the current price is lower", () => {
    const prices = flatSeries(90, 100);
    const r = computeDca({ amountPerInterval: 100, frequency: "monthly", prices, currentPrice: 75 });
    expect(r.profit).toBeCloseTo(-75, 6);
    expect(r.roiPct).toBeCloseTo(-25, 6);
  });

  it("buys at the last known price at or before each interval", () => {
    // price 100 at day 0, jumps to 200 at day 40
    const prices: [number, number][] = [
      [T0, 100],
      [T0 + 40 * DAY, 200],
    ];
    const r = computeDca({ amountPerInterval: 100, frequency: "monthly", prices, currentPrice: 200 });
    // intervals at day 0 (price 100) and day 30 (last known 100) => 2 buys at 100
    expect(r.intervals).toBe(2);
    expect(r.coins).toBeCloseTo(2, 6); // 100/100 + 100/100
    expect(r.totalInvested).toBeCloseTo(200, 6);
  });

  it("falls back to the last historical price when currentPrice is invalid", () => {
    const prices = flatSeries(90, 100);
    const r = computeDca({ amountPerInterval: 100, frequency: "monthly", prices, currentPrice: 0 });
    expect(r.currentValue).toBeCloseTo(300, 6);
    expect(r.roiPct).toBeCloseTo(0, 6);
  });
});