# Architecture

This document describes the runtime architecture, data flow, storage model, and resilience trade-offs for Crypto Tracker.

## High-level system architecture

```mermaid
flowchart LR
    U[User Browser\nNext.js UI / PWA] -->|HTTPS| APP[Next.js App Router\nServer Components + API Routes]
    U <-->|WSS public stream| BIN[Binance WebSocket\nminiTicker]
    U -->|Demo Mode\nlocalStorage| DEMO[Demo Portfolio / Watchlist / Alerts\nno auth, no DB writes]

    APP -->|Server-side fetch + cache| CG[CoinGecko API]
    APP -->|Server-side fetch + cache| FG[alternative.me\nFear & Greed]
    APP -->|Server-side RSS fetch + parse| NEWS[Cointelegraph / CoinDesk RSS]

    APP -->|getSharedCache / setSharedCache\nrate-limit counters| REDIS[(Upstash Redis\nREST cache)]
    APP -->|in-memory Map TTL + stale fallback| MEM[(Per-instance memory cache)]
    MEM -. hot path / fallback .-> REDIS

    APP -->|Prisma| DB[(Neon Postgres)]

    APP -->|prompt + JSON schema| GEM[Gemini API\nAI Sentiment]
    GEM --> APP

    CRON[cron-job.org scheduler\n~15 min] -->|Bearer CRON_SECRET| ALERTS[/api/cron/check-alerts/]
    ALERTS --> DB
    ALERTS --> CG
    ALERTS -->|email| BREVO[Brevo Email API]
    ALERTS -->|Web Push| PUSH[Web Push endpoints\nbrowser subscriptions]
    PUSH --> U
```

### Request/data flow notes

- **Market data:** Browser requests app API routes (`/api/coins`, `/api/fx`, etc.). Routes read memory cache first, then Upstash Redis, then upstream APIs; stale cached data is served when upstreams fail/rate-limit.
- **Live prices:** The client `useLivePrices` hook subscribes directly to Binance public WebSocket streams for eligible coins and patches UI prices. The app still uses server-side CoinGecko data for market metadata and fallback.
- **AI sentiment:** `/api/sentiment/[coinId]` fetches recent RSS headlines + CoinGecko market metrics, prompts Gemini (`gemini-3-flash-preview`) for strict JSON, normalizes/validates output, then caches the result (memory + Redis, 1h TTL) with stale fallback and rate limiting.
- **Alerts:** In-app alert checks run in-browser while open. Email/push alert delivery is handled by a secured cron endpoint invoked by cron-job.org (external scheduler), which claims due alerts atomically/idempotently before sending.

## Database schema overview (Prisma)

Source: `prisma/schema.prisma` (PostgreSQL / Neon).

| Model | Purpose | Key fields | Relationships |
|---|---|---|---|
| `User` | Authenticated app user | `id`, `email`, `name`, timestamps | 1:N `Account`, `Session`, `Holding`, `WatchlistItem`, `Alert`, `PushSubscription` |
| `Account` | OAuth provider account (Auth.js adapter) | `provider`, `providerAccountId`, tokens | N:1 `User` (`userId`, cascade delete), unique `(provider, providerAccountId)` |
| `Session` | Auth.js session | `sessionToken`, `expires` | N:1 `User` (`userId`, cascade delete) |
| `VerificationToken` | Auth.js verification token | `identifier`, `token`, `expires` | Standalone; unique `(identifier, token)` |
| `Holding` | Portfolio holding entry | `coinId`, `amount` (Decimal 24,8), `buyPrice` (Decimal 24,8), `createdAt` | N:1 `User`; indexed by `userId` |
| `WatchlistItem` | Saved watchlist coin | `coinId`, `createdAt` | N:1 `User`; unique `(userId, coinId)` |
| `Alert` | Price alert rule/state | `coinId`, `coinName`, `targetPrice`, `direction`, `triggeredAt`, `notifyEmail`, `emailedAt` | N:1 `User`; indexed by `userId` |
| `PushSubscription` | Browser push subscription | `endpoint` (unique), `p256dh`, `auth` | N:1 `User`; indexed by `userId` |

### Relationship summary

```mermaid
erDiagram
    User ||--o{ Account : has
    User ||--o{ Session : has
    User ||--o{ Holding : owns
    User ||--o{ WatchlistItem : saves
    User ||--o{ Alert : configures
    User ||--o{ PushSubscription : registers
```

## Caching strategy

The app uses a layered cache to reduce upstream API pressure and keep the UI responsive on serverless deployments.

1. **Per-instance in-memory cache (L1):** Fastest path for hot routes (e.g. top coins) and stale fallback when upstreams fail.
2. **Upstash Redis shared cache (L2):** Shared across serverless instances/cold starts via REST (`UPSTASH_REDIS_REST_*`), with short timeouts and safe failure handling.
3. **Upstream fetch (L3):** CoinGecko / RSS / Gemini only on cache miss or refresh.

### Typical behavior

- **Fresh hit:** return L1/L2 data immediately.
- **Miss:** fetch upstream, normalize, store in L1 + L2.
- **Upstream failure:** serve stale L1/L2 data when available (stale-while-error behavior) and log warning.
- **Redis unavailable:** `lib/cache.ts` disables Redis client safely and the app continues with in-memory cache/fallback behavior.

### Route-specific examples

- `/api/coins`: shared Redis + in-memory cache for market snapshots.
- `/api/sentiment/[coinId]`: 1h cache key per coin (`sentiment:${coinId}`), stale fallback, strict response normalization.
- `/api/portfolio/history`: cached computed history payloads keyed by user/range/holdings set.

## Rate-limit resilience

Rate limiting is applied at two levels:

1. **Global API limiter (`proxy.ts` + `lib/rateLimit.ts`)**
   - Applies to `/api/*` except `/api/auth/*` and `/api/cron/*`.
   - Default: 60 requests/minute per IP.
   - Uses Upstash Redis counter when available; falls back to in-memory buckets if Redis is unavailable.
   - Returns `429` with JSON error and standard headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`.
   - Fails open on limiter infrastructure errors (request continues, error logged).

2. **Route-specific limiter (sentiment route)**
   - `/api/sentiment/[coinId]` also enforces a tighter limit (15 req/min/IP) to protect Gemini/API costs.
   - Uses Redis counter with fail-open behavior if Redis/rate-limit check errors.

### Why this design

- Protects upstream APIs (CoinGecko/Gemini) and server resources.
- Preserves availability during Redis hiccups (graceful degradation).
- Keeps cron/auth endpoints functional (excluded from generic public API limiter; cron still protected by bearer secret).
