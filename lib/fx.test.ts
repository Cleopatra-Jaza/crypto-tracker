import { describe, it, expect } from "vitest";
import {
  fiatPerUsdFromRates,
  convertUsdToFiat,
  type ExchangeRatesRaw,
} from "./fx";

// Rates are relative to 1 BTC (CoinGecko /exchange_rates shape).
const RATES: ExchangeRatesRaw = {
  btc: { value: 1, type: "crypto" },
  usd: { value: 100, type: "fiat" },
  lkr: { value: 30000, type: "fiat" },
  aed: { value: 367, type: "fiat" },
  eur: { value: 92, type: "fiat" },
  gbp: { value: 79, type: "fiat" },
  inr: { value: 8300, type: "fiat" },
};

describe("fiatPerUsdFromRates", () => {
  it("always maps USD to 1", () => {
    const out = fiatPerUsdFromRates(RATES);
    expect(out.usd).toBe(1);
  });

  it("derives fiat-per-USD by dividing each fiat value by the USD value", () => {
    const out = fiatPerUsdFromRates(RATES);
    expect(out.lkr).toBeCloseTo(300, 5); // 30000 / 100
    expect(out.aed).toBeCloseTo(3.67, 5); // 367 / 100
    expect(out.eur).toBeCloseTo(0.92, 5); // 92 / 100
    expect(out.gbp).toBeCloseTo(0.79, 5); // 79 / 100
    expect(out.inr).toBeCloseTo(83, 5); // 8300 / 100
  });

  it("skips non-fiat entries like crypto", () => {
    const out = fiatPerUsdFromRates(RATES);
    expect(out).not.toHaveProperty("btc");
  });

  it("returns only USD when the USD entry is missing or invalid", () => {
    expect(fiatPerUsdFromRates({})).toEqual({ usd: 1 });
    expect(
      fiatPerUsdFromRates({ usd: { value: 0, type: "fiat" } })
    ).toEqual({ usd: 1 });
    expect(
      fiatPerUsdFromRates({ usd: { value: Number.NaN, type: "fiat" } })
    ).toEqual({ usd: 1 });
  });

  it("skips fiats with non-positive or non-finite values", () => {
    const out = fiatPerUsdFromRates({
      usd: { value: 100, type: "fiat" },
      eur: { value: 0, type: "fiat" },
      gbp: { value: -5, type: "fiat" },
      inr: { value: Number.POSITIVE_INFINITY, type: "fiat" },
    });
    expect(out.usd).toBe(1);
    expect(out).not.toHaveProperty("eur");
    expect(out).not.toHaveProperty("gbp");
    expect(out).not.toHaveProperty("inr");
  });
});

describe("convertUsdToFiat", () => {
  const rates = fiatPerUsdFromRates(RATES);

  it("returns the USD price unchanged for USD", () => {
    expect(convertUsdToFiat(50000, rates, "usd")).toBe(50000);
    expect(convertUsdToFiat(50000, rates, "USD")).toBe(50000);
  });

  it("multiplies the live USD price by the fiat rate for each currency", () => {
    expect(convertUsdToFiat(2, rates, "eur")).toBeCloseTo(1.84, 5); // 2 * 0.92
    expect(convertUsdToFiat(2, rates, "gbp")).toBeCloseTo(1.58, 5); // 2 * 0.79
    expect(convertUsdToFiat(3, rates, "aed")).toBeCloseTo(11.01, 5); // 3 * 3.67
    expect(convertUsdToFiat(1, rates, "inr")).toBeCloseTo(83, 5); // 1 * 83
    expect(convertUsdToFiat(1, rates, "lkr")).toBeCloseTo(300, 5); // 1 * 300
  });

  it("is case-insensitive on the currency code", () => {
    expect(convertUsdToFiat(2, rates, "EUR")).toBe(
      convertUsdToFiat(2, rates, "eur")
    );
  });

  it("falls back to the USD price when the rate is missing", () => {
    expect(convertUsdToFiat(1234, rates, "chf")).toBe(1234);
    expect(convertUsdToFiat(1234, null, "eur")).toBe(1234);
    expect(convertUsdToFiat(1234, undefined, "eur")).toBe(1234);
  });

  it("returns the input unchanged for non-finite prices", () => {
    expect(convertUsdToFiat(Number.NaN, rates, "eur")).toBe(Number.NaN);
    expect(
      convertUsdToFiat(Number.POSITIVE_INFINITY, rates, "eur")
    ).toBe(Number.POSITIVE_INFINITY);
  });

  it("preserves a finite converted value", () => {
    const out = convertUsdToFiat(0.5, rates, "inr");
    expect(Number.isFinite(out)).toBe(true);
    expect(out).toBeCloseTo(41.5, 5);
  });
});