import { describe, it, expect } from "vitest";
import { parsePortfolioCsv, normalizeHeader, type CoinLike } from "./csvImport";

const COINS: CoinLike[] = [
  { id: "bitcoin", name: "Bitcoin", symbol: "BTC" },
  { id: "ethereum", name: "Ethereum", symbol: "ETH" },
];

describe("normalizeHeader", () => {
  it("lowercases and strips non-alphanumerics", () => {
    expect(normalizeHeader("Buy price (USD)")).toBe("buypriceusd");
    expect(normalizeHeader("Symbol")).toBe("symbol");
    expect(normalizeHeader("Profit/Loss (%)")).toBe("profitloss");
  });
});

describe("parsePortfolioCsv - our exported format", () => {
  const csv = [
    "Coin,Symbol,Amount,Buy price (USD),Current price (USD)",
    "Bitcoin,BTC,0.5,40000,50000",
    "Ethereum,ETH,2,2000,2500",
    "Total,,,,",
  ].join("\n");

  it("parses rows and resolves coinId by symbol", () => {
    const { rows, fatalError } = parsePortfolioCsv(csv, COINS);
    expect(fatalError).toBeNull();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      coinId: "bitcoin",
      amount: 0.5,
      buyPrice: 40000,
      errors: [],
    });
    expect(rows[1]).toMatchObject({ coinId: "ethereum", amount: 2, buyPrice: 2000 });
  });

  it("skips the trailing Total summary row", () => {
    const { rows } = parsePortfolioCsv(csv, COINS);
    expect(rows.some((r) => r.name.toLowerCase() === "total")).toBe(false);
  });
});

describe("parsePortfolioCsv - standard columns", () => {
  const csv = [
    "symbol,quantity,buy_price,date",
    "btc,1.5,30000,2024-01-15",
    "eth,3,1800,2024-02-20",
  ].join("\n");

  it("maps standard headers and parses the date", () => {
    const { rows } = parsePortfolioCsv(csv, COINS);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      coinId: "bitcoin",
      amount: 1.5,
      buyPrice: 30000,
      date: "2024-01-15",
      errors: [],
    });
    expect(rows[1].date).toBe("2024-02-20");
  });
});

describe("parsePortfolioCsv - validation errors", () => {
  it("flags an unknown coin symbol", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price\nDOGE,100,0.1",
      COINS
    );
    expect(rows[0].coinId).toBeNull();
    expect(rows[0].errors.join(" ")).toContain('Unknown coin "DOGE"');
  });

  it("flags a non-positive amount", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price\nBTC,0,100",
      COINS
    );
    expect(rows[0].errors.join(" ")).toContain("greater than 0");
  });

  it("flags a missing amount", () => {
    const { rows } = parsePortfolioCsv("symbol,quantity,buy_price\nBTC,,100", COINS);
    expect(rows[0].errors.join(" ")).toContain("Amount is required");
  });

  it("flags a non-numeric amount", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price\nBTC,abc,100",
      COINS
    );
    expect(rows[0].errors.join(" ")).toContain("not a number");
  });

  it("flags a negative buy price", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price\nBTC,1,-5",
      COINS
    );
    expect(rows[0].errors.join(" ")).toContain("0 or greater");
  });

  it("flags an invalid date", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price,date\nBTC,1,100,notadate",
      COINS
    );
    expect(rows[0].errors.join(" ")).toContain("Invalid date");
  });

  it("flags a row with no coin at all", () => {
    const { rows } = parsePortfolioCsv("symbol,quantity,buy_price\n,1,100", COINS);
    expect(rows[0].errors.join(" ")).toContain("Missing coin symbol or name");
  });

  it("resolves a coin by name when no symbol is present", () => {
    const { rows } = parsePortfolioCsv("name,amount,buy_price\nBitcoin,1,100", COINS);
    expect(rows[0].coinId).toBe("bitcoin");
    expect(rows[0].errors).toEqual([]);
  });
});

describe("parsePortfolioCsv - value cleaning", () => {
  it("strips currency symbols, thousands separators and a leading apostrophe", () => {
    const { rows } = parsePortfolioCsv(
      "symbol,quantity,buy_price\nBTC,\"1,000\",\"'$40,000\"",
      COINS
    );
    expect(rows[0].amount).toBe(1000);
    expect(rows[0].buyPrice).toBe(40000);
    expect(rows[0].errors).toEqual([]);
  });

  it("handles a UTF-8 BOM at the start of the file", () => {
    const { rows } = parsePortfolioCsv(
      "\uFEFFsymbol,quantity,buy_price\nBTC,1,100",
      COINS
    );
    expect(rows[0].coinId).toBe("bitcoin");
    expect(rows[0].errors).toEqual([]);
  });

  it("returns no rows for an empty file", () => {
    const { rows } = parsePortfolioCsv("", COINS);
    expect(rows).toEqual([]);
  });
});