import type { Page, Route } from "@playwright/test";

// Deterministic API mocks so the E2E suite never depends on CoinGecko, the
// database, RSS feeds or the Binance WebSocket. Every /api/** request the
// browser makes is fulfilled here.

// 1x1 transparent GIF so next/image never receives an empty src.
const IMG = "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";

const USD_COINS = [
  {
    id: "bitcoin",
    name: "Bitcoin",
    symbol: "btc",
    image: IMG,
    current_price: 50000,
    price_change_percentage_24h: 2.5,
    market_cap: 1_000_000_000_000,
    market_cap_rank: 1,
    total_volume: 20_000_000_000,
    price_change_percentage_7d_in_currency: -1.2,
    price_change_percentage_30d_in_currency: 5,
  },
  {
    id: "ethereum",
    name: "Ethereum",
    symbol: "eth",
    image: IMG,
    current_price: 3000,
    price_change_percentage_24h: -1.1,
    market_cap: 360_000_000_000,
    market_cap_rank: 2,
    total_volume: 12_000_000_000,
    price_change_percentage_7d_in_currency: 0.4,
    price_change_percentage_30d_in_currency: -2,
  },
  {
    id: "solana",
    name: "Solana",
    symbol: "sol",
    image: IMG,
    current_price: 150,
    price_change_percentage_24h: 5.5,
    market_cap: 60_000_000_000,
    market_cap_rank: 5,
    total_volume: 3_000_000_000,
    price_change_percentage_7d_in_currency: 3,
    price_change_percentage_30d_in_currency: 10,
  },
];

const LKR_RATE = 300;

const LKR_COINS = USD_COINS.map((c) => ({
  ...c,
  current_price: c.current_price * LKR_RATE,
}));

const FEAR_GREED = { value: 72, classification: "Greed", timestamp: 1_700_000_000 };

const TRENDING = {
  coins: [
    { id: "solana", name: "Solana", symbol: "sol", thumb: IMG, rank: 5 },
    { id: "ethereum", name: "Ethereum", symbol: "eth", thumb: IMG, rank: 2 },
  ],
};

const SEARCH = {
  coins: [
    { id: "bitcoin", name: "Bitcoin", symbol: "btc", thumb: IMG, rank: 1 },
  ],
};

const NEWS = {
  items: [
    {
      title: "Bitcoin hits a new all-time high",
      link: "https://example.com/bitcoin-ath",
      source: "Cointelegraph",
      publishedAt: Date.now() - 60 * 60 * 1000,
      summary: "BTC rallies to record levels as institutional demand grows.",
    },
    {
      title: "Ethereum upgrade goes live on mainnet",
      link: "https://example.com/eth-upgrade",
      source: "CoinDesk",
      publishedAt: Date.now() - 2 * 60 * 60 * 1000,
      summary: "The latest ETH upgrade reduces fees and improves throughput.",
    },
  ],
};

const DETAILS = {
  name: "Bitcoin",
  symbol: "btc",
  image: IMG,
  rank: 1,
  description: "Bitcoin is the first decentralized cryptocurrency.",
  homepage: null,
  price: 50000,
  marketCap: 1_000_000_000_000,
  volume: 20_000_000_000,
  high24h: 51000,
  low24h: 49000,
  ath: 69000,
  athDate: null,
  atl: 100,
  atlDate: null,
  change24h: 2.5,
  change7d: -1.2,
  change30d: 5,
  change1y: 40,
  circulatingSupply: 19_000_000,
  totalSupply: 21_000_000,
  maxSupply: 21_000_000,
};

// Daily prices spanning > 1 year so DCA horizons (30D/90D/1Y) all have data.
const DAY_MS = 24 * 60 * 60 * 1000;
const PRICE_START = 1_700_000_000_000;
const PRICES: [number, number][] = Array.from({ length: 400 }, (_, i) => {
  const ms = PRICE_START + i * DAY_MS;
  const value = 50000 + Math.round(Math.sin(i / 12) * 1500);
  return [ms, value] as [number, number];
});

const CANDLES: [number, number, number, number, number][] = PRICES.map(
  ([ms, value], i) =>
    [ms, value, value + 200, value - 200, value + (i % 2 ? 100 : -100)] as [
      number,
      number,
      number,
      number,
      number,
    ]
);

const FX = { rates: { usd: 1, lkr: LKR_RATE, aed: 3.67, eur: 0.92, gbp: 0.79, inr: 83 } };

const SENTIMENT = {
  sentiment: "Bullish",
  score: 78,
  summary: "Momentum is improving. Buyers are showing renewed confidence.",
  drivers: ["Rising 24h volume", "Positive market momentum", "Supportive recent news"],
  updatedAt: "2026-12-29T10:00:00.000Z",
};

function json(route: Route, data: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

export async function installMocks(page: Page) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (path === "/api/coins") {
      const currency = (url.searchParams.get("currency") || "usd").toLowerCase();
      return json(route, currency === "lkr" ? LKR_COINS : USD_COINS);
    }
    if (path === "/api/fear-greed") return json(route, FEAR_GREED);
    if (path === "/api/trending") return json(route, TRENDING);
    if (path === "/api/search") return json(route, SEARCH);
    if (path === "/api/news") return json(route, NEWS);
    if (path === "/api/fx") return json(route, FX);
    if (path === "/api/alerts/check")
      return json(route, { triggered: [], checked: 0, prices: {} });
    if (path === "/api/alerts") return json(route, { alerts: [] });
    if (path === "/api/watchlist" || path.startsWith("/api/watchlist/"))
      return json(route, { error: "Unauthorized" }, 401);

    if (path.startsWith("/api/sentiment/")) return json(route, SENTIMENT);

    const details = path.match(/^\/api\/coins\/[^/]+\/details$/);
    if (details) return json(route, DETAILS);

    const ohlc = path.match(/^\/api\/coins\/[^/]+\/ohlc$/);
    if (ohlc) return json(route, { candles: CANDLES });

    if (path === "/api/klines") return json(route, { candles: CANDLES });

    const coin = path.match(/^\/api\/coins\/[^/]+$/);
    if (coin) {
      const days = Number(url.searchParams.get("days") ?? "7");
      const count = Number.isFinite(days) && days > 0 ? Math.min(days + 1, PRICES.length) : PRICES.length;
      return json(route, { prices: PRICES.slice(-count) });
    }

    return route.continue();
  });
}
