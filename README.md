<p align="center"><img src="docs/hero.svg" alt="Crypto Tracker" width="100%"></p>

# Crypto Tracker

[![CI](https://github.com/Cleopatra-Jaza/crypto-tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Cleopatra-Jaza/crypto-tracker/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/website?url=https%3A%2F%2Fcrypto-tracker-kappa-ivory.vercel.app&label=live%20demo&up_message=online&down_message=offline)](https://crypto-tracker-kappa-ivory.vercel.app)

Real-time cryptocurrency tracker built with Next.js.

**Live demo:** https://crypto-tracker-kappa-ivory.vercel.app

**Docs:** [Architecture](docs/ARCHITECTURE.md) · **Try it now:** [One-Click Demo Mode](https://crypto-tracker-kappa-ivory.vercel.app/portfolio) (no sign-in required)

<p align="center"><img src="docs/flow.svg" alt="Live price data flow" width="100%"></p>

## <img src="docs/sec-1.svg" alt="Features" width="100%">

### Market
- Live prices for the top 50 coins with sorting and market cap, volume, 7d, and 30d columns.
- Live prices over a Binance public WebSocket for top coins (market cap rank <= 300), converted from USD (USDT) to the selected currency via a cached fiat rate, with a green "Live" indicator and polling fallback.
- Search across all coins.
- Global Command Search modal (`Cmd+K` / `Ctrl+K`) to search coins by name or symbol, navigate results with the arrow keys, and open a coin page with Enter.
- Fear & Greed Index with an animated semi-circular SVG gauge.
- 7-day SVG sparkline mini-charts in the market table for at-a-glance trend scanning.
- Trending coins.
- Top gainers and losers.
- Multi-currency support: USD, LKR, AED, EUR, GBP, INR.

### Coin page
- Stats, ATH/ATL, and supply.
- Description.
- Line and candlestick charts.
- SMA, RSI, and MACD indicators.
- Live last bar on the 1H and All charts following the live price (Binance ranges use USD/USDT; other ranges follow the selected currency).
- What-If DCA & Investment Calculator (weekly/monthly, 30D/90D/1Y) using historical prices, with animated totals, coins accumulated, current value and ROI.
- AI Crypto Sentiment Analyzer (Gemini) that summarizes recent crypto news and market metrics into a Bullish/Bearish/Neutral score with key drivers.

### Compare
- Compare two coins with a percent-change chart and stats side by side.

### Accounts
- GitHub and Google sign-in with Auth.js.
- **One-Click Demo Mode:** explore Portfolio, Watchlist, and Price Alerts with realistic sample data (no sign-in, stored locally in browser).
- Watchlist synced across devices.
- Portfolio with profit/loss and an interactive animated SVG allocation donut chart (hover/tap a slice to highlight its share).
- Portfolio historical performance chart (7D/30D/90D/1Y) showing total value change over time.
- CSV export and CSV import with preview and validation.
- Price alerts with in-app checks while the site is open and optional email alerts.

### News
- News page with headlines and short summaries from public RSS feeds of Cointelegraph and CoinDesk.
- Links open the publisher's own site.

### Alerts
- In-app alert checks run every minute while the site is open in a browser tab.
- Optional "Also email me" alerts (see "How email alerts work" below).
- Optional Web Push notifications (enable "Push Notifications" on the Alerts page) delivered by a service worker even when the site is closed; clicking the notification opens the coin page.

### Experience
- Phone-first layouts with a bottom navigation bar.
- Light and dark themes.
- Skeleton loaders and price flash.
- Smooth Framer Motion animations (page transitions, staggered cards, animated numbers) that respect `prefers-reduced-motion`.
- Frosted-glass sticky navigation, a top scroll-progress indicator, and animated toast notifications.
- Live market ticker marquee (auto-scrolling, pauses on hover/touch) and cursor-spotlight overview cards.
- Mobile-first bottom-sheet modals (search & CSV import) with a drag handle and swipe-down-to-close, plus subtle haptic feedback and tap-scale micro-interactions.
- Quick "Copy Snapshot" sharing of a coin or portfolio summary to the clipboard.
- Installable PWA with app icons/logo and manifest.
- Responsive layout.
- Privacy and terms pages.

## <img src="docs/sec-2.svg" alt="How email alerts work" width="100%">

- The alert form includes an **"Also email me"** option when creating a price alert.
- A secured server route (`/api/cron/check-alerts`, protected by a secret bearer token) is called by a free external scheduler (cron-job.org) about every 15 minutes. (Vercel Hobby cron runs only once a day.)
- Each run fetches prices (in batches of up to 50 coins, at most 2 batches) for the coins of the pending email alerts, checks which alerts are due, claims each alert atomically in the database so an alert is never emailed twice, and sends messages through Brevo.
- Limits enforced in code: up to 25 email attempts per run, up to 250 emails per UTC day, and at most 10 active email alerts per user (with at most 20 active alerts total per user).
- **Limitations:** without a custom domain, emails are sent from a free shared sender and can land in the spam folder; checks run about every ~15 minutes so emails can arrive late (this also helps keep the free Neon database within its monthly compute allowance). Email delivery is best effort.

## <img src="docs/sec-3.svg" alt="Architecture notes" width="100%">

- All third-party API calls go through server-side API routes with caching and stale-fallback handling; the CoinGecko API key stays on the server.
- Shared cache with Upstash Redis for the coin list, with an in-memory cache layer in front (`lib/cache.ts`); other API routes also use server-side caching/revalidation where configured.
- AI Sentiment Analyzer: `GET /api/sentiment/[coinId]` validates the coin id, applies IP-based rate limiting (15 requests/minute/IP via Upstash Redis counter with fail-open fallback), fetches recent RSS headlines plus CoinGecko market metrics, prompts Gemini (`gemini-3-flash-preview`, JSON response) for a Bullish/Bearish/Neutral score/summary/drivers, normalizes the model output, and caches results (in-memory + shared Redis, 1h TTL) with stale fallback and explicit `Cache-Control` headers.
- Health endpoint: `GET /api/health` verifies Postgres connectivity (`SELECT 1` via Prisma) and Upstash Redis reachability (`PING`), returning `{ status: "ok", timestamp }` (200) or `{ status: "unhealthy", timestamp }` (503) for monitoring/load-balancer checks.
- The Binance WebSocket hook (`lib/useLivePrices.ts`) subscribes to miniTicker streams, throttles/buffers updates, pauses when the tab is hidden, and reconnects with exponential backoff.
- Images use `next/image` with `unoptimized` in the UI.
- Database migrations are additive and applied before code that depends on them is deployed.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the system diagram (Mermaid), Prisma schema overview, caching strategy, and rate-limit resilience.

## Architecture Decisions & Trade-offs

- **Upstash Redis + in-memory cache (instead of Redis-only):** hot routes (e.g. top-50 markets) read from process memory first for the lowest latency and to absorb CoinGecko rate limits; Upstash provides a shared cross-instance cache so warm data survives cold starts and Vercel/serverless fan-out. Trade-off: in-memory state is per-instance and ephemeral, so cache is briefly inconsistent across instances; TTLs and stale-fallback keep this safe for market data.
- **cron-job.org + secured API route (instead of Vercel Cron):** Vercel Hobby cron is limited (once/day), while price alerts need ~15-minute checks. An external scheduler calls `/api/cron/check-alerts` with a bearer `CRON_SECRET`; the route enforces auth, idempotent claim/update behavior, and per-run/daily limits. Trade-off: depends on an external scheduler and best-effort delivery timing, but avoids paid cron infrastructure while keeping alert checks reliable enough for a portfolio project.

## <img src="docs/sec-4.svg" alt="Tech stack" width="100%">

Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Lightweight Charts, Auth.js, Prisma 7, PostgreSQL (Neon), Upstash Redis, Brevo, Web Push (web-push + service worker), Google Gemini (`@google/genai`), Vitest, Playwright, GitHub Actions, Vercel, CoinGecko API, alternative.me Fear & Greed Index, Binance WebSocket, Cointelegraph/CoinDesk RSS feeds.

## <img src="docs/sec-5.svg" alt="Environment variables" width="100%">

List variable names only; never commit real values.

- `AUTH_GITHUB_ID` — GitHub OAuth app client ID
- `AUTH_GITHUB_SECRET` — GitHub OAuth app client secret
- `AUTH_GOOGLE_ID` — Google OAuth app client ID
- `AUTH_GOOGLE_SECRET` — Google OAuth app client secret
- `AUTH_SECRET` — secret used by Auth.js to sign/encrypt session data
- `BREVO_API_KEY` — Brevo API key for sending alert emails (server-side)
- `BREVO_SENDER_EMAIL` — sender email address for Brevo
- `BREVO_SENDER_NAME` — sender display name for Brevo
- `COINGECKO_API_KEY` — CoinGecko API key (server-side only)
- `CRON_SECRET` — bearer token used to authorize the cron email-alert route
- `DATABASE_URL` — PostgreSQL connection string (Neon)
- `GEMINI_API_KEY` — Google Gemini API key for AI sentiment analysis (server-side only)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — VAPID public key for Web Push (exposed to the browser)
- `SENTRY_AUTH_TOKEN` — Sentry auth token for source map uploads/build integration (CI/build-time)
- `SENTRY_DSN` — Sentry DSN for error monitoring (server/client)
- `UPSTASH_REDIS_REST_TOKEN` — Upstash Redis REST token for shared cache
- `UPSTASH_REDIS_REST_URL` — Upstash Redis REST URL for shared cache
- `VAPID_PRIVATE_KEY` — VAPID private key for Web Push (server-side only)
- `VAPID_SUBJECT` — VAPID contact subject (e.g. `mailto:you@example.com`)

## <img src="docs/sec-6.svg" alt="Run locally" width="100%">

### Docker (one command)

Runs the Next.js app + PostgreSQL 16 + Redis (with an Upstash-compatible REST bridge) locally.

```bash
cp .env.docker.example .env
# edit .env with at least AUTH_SECRET (and any API keys you want)
docker compose up --build
```

App: http://localhost:3000 (migrations run automatically on container start).

### Node.js (local dev)

```bash
npm install
npm run dev
```

## <img src="docs/sec-7.svg" alt="Screenshots" width="100%">

![Home: market overview and live prices](public/screenshots/home.png)
*Home: Fear & Greed, gainers/losers, trending and the live price table*

![Coin page with candlestick chart and indicators](public/screenshots/coin.png)
*Coin page: candlestick chart with RSI and key stats*

![DCA calculator and AI sentiment analyzer](public/screenshots/ai-sentiment.png)
*Coin page: What-If DCA calculator and AI Crypto Sentiment Analyzer (Gemini)*

![Compare two coins](public/screenshots/compare.png)
*Compare: percent-change chart and stats side by side*

![Portfolio tracker](public/screenshots/portfolio.png)
*Portfolio: holdings, profit/loss and allocation*

![Portfolio historical performance chart](public/screenshots/portfolio-chart.png)
*Portfolio: historical performance chart with total value change over 7D/30D/90D/1Y*

![Import CSV modal](public/screenshots/csv-import.png)
*Portfolio: CSV import with parsed-row preview and validation errors highlighted*

![Global command search](public/screenshots/search.png)
*Global search: Cmd+K / Ctrl+K command modal to search coins and open a coin page*

### Phone

<table>
  <tr>
    <td align="center">
      <img src="public/screenshots/mobile-home.jpeg" alt="Phone: market overview and coin list with bottom navigation" width="240" /><br />
      <em>Phone: market overview and coin list with bottom navigation</em>
    </td>
    <td align="center">
      <img src="public/screenshots/mobile-coin.jpeg" alt="Phone: coin page with chart and range buttons" width="240" /><br />
      <em>Phone: coin page with chart and range buttons</em>
    </td>
    <td align="center">
      <img src="public/screenshots/mobile-light.jpeg" alt="Phone: light mode" width="240" /><br />
      <em>Phone: light mode</em>
    </td>
  </tr>
</table>

## <img src="docs/sec-8.svg" alt="Testing" width="100%">

Unit tests (Vitest) cover indicators, currency formatting, CSV export, the live-price stream builder, the news feed parser, the alert email builder, the cron token check, multi-currency live-price conversion, the CSV import parser/validation, portfolio historical valuation, the DCA investment calculator, and AI sentiment response parsing/validation (132 unit tests). They run with `npm test` and in GitHub Actions (`.github/workflows/ci.yml`) on every push (type check, lint, tests, build).

End-to-end tests (Playwright) in `tests/e2e/` cover the home page (market table, Fear & Greed, currency switcher), the Global Command Search modal (`Cmd+K` / `Ctrl+K` → Bitcoin detail page with charts), the news page, coin comparison (`compare.spec.ts`: selects two coins and verifies chart/stats), and coin tools (`coin-tools.spec.ts`: currency switch, DCA calculator inputs, mocked AI Sentiment section). They run with `npm run test:e2e` and in a dedicated CI job on every push and pull request.

## <img src="docs/sec-9.svg" alt="Known limitations" width="100%">

- Free-tier API limits (e.g. CoinGecko rate limits) can cause temporary errors or stale data.
- Email alerts may arrive late or land in the spam folder; delivery is best effort.
- Live prices are available for coins available on Binance streams (market cap rank <= 300). The Binance USD (USDT) price is converted to the selected currency (USD, LKR, AED, EUR, GBP, INR) using a cached fiat exchange rate, so the live indicator and price flash work across all supported currencies.

## <img src="docs/sec-10.svg" alt="Credits" width="100%">

Data: CoinGecko. Fear & Greed Index: alternative.me.

<p align="center"><img src="docs/footer.svg" alt="Track it live" width="100%"></p>
