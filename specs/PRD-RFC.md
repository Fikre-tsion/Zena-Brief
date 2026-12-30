# PRD & RFC: Zena Brief Adaptive Source & Feed Engine

- **Status:** APPROVED — Stage 2 Implementation (`feat/adaptive-feed-and-receipts`)
- **Owner:** Commander / Founder
- **Market:** Ethiopia (`ETB`/Chapa v2 with Transaction Report/Receipt; direct Telebirr deferred) + future Diaspora (`USD`/Stripe)
- **Baseline:** `sources.ts` (13 live `core`), `topics.ts` (10 live + 4 soon), `cluster.ts` (2×22 Gemini, 18s), `prefs.ts` (localStorage + Telegram 4KB CloudStorage), `store.ts` (Upstash/memory, 600 history), `feed/route.ts` (`maxDuration=30`), `ingest/route.ts` (`maxDuration=30`, `≤25s` shard budget), `ml/retrieval.ts` (`zena-ir-v1.0`).

## 1. Context, Goals & Non-Goals

**Problem:** With 13 static-scored sources, readers see identical rankings regardless of beat, while tech/sports/lifestyle seekers miss vertical feeds and scaling sources naively risks serverless timeouts and runaway LLM bills.

**Goals:**
1. Scale **13→30–40+ verified public sources** (including Ethiopian/African/global Tech, AI, Startup & Dev feeds) via tiered shard ingest (`≤25s` / `maxDuration=30`) without extra Gemini clustering spend.
2. Ship TikTok/YouTube-style **per-reader adaptive ranking** (`≤2,048B` `localStorage` profile, `<10ms` client rerank) with zero paid server infra.
3. Preserve civic trust via diversity caps, public-interest pins, **downgrade + warn** on muted official regulators (`NBE`/`ECMA`/`ESX`), source controls, and EN/አማ `"Why am I seeing this?"` chips.
4. Keep **Chapa v2** only and deliver a server-verified **Transaction Report & Receipt** (copyable report, HiDPI PNG download, XSS-safe printable HTML, and optional `@ZenaBriefBot` receipt/screenshot submission link) with honest `TEST MODE` disclosure.

**Non-Goals:** GPU clusters, neural embeddings, private-group/login-wall scraping, per-user LLM ranking, or rage-bait/dark patterns.

**Strategic Snapshot:** Bilingual EN/AM Telegram-native regulatory moat + flat Gemini cost enables high gross margin as DAUs grow (`CAC`/`LTV`/willingness-to-pay `[needs discovery]`).

## 2. Architecture Overview

```mermaid
flowchart LR
  S[Tiered Registry]-->I[Cron Ingest max 45s]
  I-->R[(Upstash Redis)]
  R-->F[GET /api/feed max 30s]
  F-->U[Client Ranker 70/15/10/5 <10ms]
  U-->UI[Controls & Why Chip]
  UI-->E[POST /api/events]
  E-->V[HMAC + RateLimit]
  V-->P[Taste EMA 2KB]
  P-->U
```

### 2.1 Tiered Source Registry (`src/lib/sources.ts`, `src/lib/ingest.ts`)
- Existing **13 verified sources stay `core` live** (NBE, ECMA, ESX, Shega, Addis Standard EN/AM, Reporter, Capital, Addis Fortune, Tikvah, ENA, Fana, EBC).
- Tiers: `core` (10m), `extended` (20m shards), `vertical` (30m round-robin, ≤10 feeds/batch).
- **Decouple fetch from clustering:** GitHub Actions cron + `/api/ingest?tier=...` store raw items in Redis (`zena:raw:{tier}`) with per-source circuit breakers. Gemini clustering still processes only the top 44 consensus/novel items (`2×22` unchanged); extra vertical items use deterministic `inferTopic` + `dedupeSimilarGroups`.
- **Candidates (`[to probe]` — unverified URLs, not live):** `VOA Amharic`, `Ethiopia Insight`, `New Business Ethiopia`, `BirrMetrics`, `Borkena`(EN/AM), `Wazema Radio`, `Walta`, `Addis Zeybe`, `Ethio telecom(@ethio_telecom)`, `Telebirr(@telebirr)`, `ICS(@ICS_Ethiopia)`, `Tikvah Sport(@tikvahethsport)`, `90 Dekika(@Zetena_Dekika_Sport)`, `EPHI(@EthPHI)`, `EMA(@EMA_Ethiopia)`, `St. Paul's(@SPMMC)`, `Freelance Ethio/Jobs`.

### 2.2 Adaptive Taste Profile (`src/lib/taste.ts`, `src/lib/prefs.ts`)
Dual-window EMA across 5 facets: `sourceId`, `topic`, `regulator`, `lang`, `entity`.
- **Short-term (`48h` half-life):** active session intent.
- **Long-term (`14d` half-life):** durable beat affinity.
- Update: `w = w*0.5^(dt/H) + signal`, clamped `[-1,+1]`, top-12 keys/facet.
- Schema `{v:1,updatedAt,short,long,srcMode}` targets `~2 KB` (hard cap `2,048B`, inside Telegram CloudStorage's `4,096B` budget).

### 2.3 Event Signals (`POST /api/events`)
Batched client queue (flush every 15s, `visibilitychange`, or 10 events; max 25 events / 16KB body):
- Positive: `follow_topic`(+0.60), `share`(+0.50), `save`(+0.45), `audio_complete`(+0.40), `ask_ai`(+0.35), `open_source`(+0.25), `read_complete`(+0.25), `brief_expand`(+0.20), `dwell_8s`(+0.12).
- Negative: `fast_skip`(<1.5s, -0.10), `unfollow_topic`(-0.50), `mute_source`(hard exclude).
- Envelope: `{type,storyId,sourceId,topic?,regulators?,lang,entities?,ts}`. Persist aggregate EMA deltas only; zero raw query/URL logs tied to PII.

### 2.4 Hybrid Ranker & Guardrails (`src/lib/ranker.ts`)
Normalized score `[0,1]`:
- **70% Exploit:** `0.40*baseEditorial + 0.60*(0.55*emaLong + 0.45*emaShort)` + explicit `boost`(+0.25)/`follow`(+0.15).
- **15% Consensus/Freshness:** multi-outlet corroboration + recency decay.
- **10% Exploration:** under-seen topics/sources (`1/sqrt(1+seenCount)`).
- **5% Serendipity:** fresh unrated `vertical` slots (ε-greedy).
- **Diversity Cap:** max **2 consecutive same-source** cards; hyper-active Telegram channels (>4 posts/6h) damped by `1/sqrt(max(1,postsIn6h/4))`.
- **Public-Interest Pin:** breaking `NBE`/`ECMA`/`ESX` directives (`<24h`) and ≥3-outlet consensus events bypass suppression into Top 5.

### 2.5 Controls & Transparency (`src/components/figma/`)
Per-source **Follow / Boost / Mute / Pause**(7d auto-resume); **Topic Presets** (`Macro & FX`, `Tech & Jobs`, `Sports & Daily`, `Policy`); **`"Why am I seeing this?"`** chip (top-2 deterministic drivers); **`"Reset my algorithm"`** (`POST /api/events/reset` + local wipe).

## 3. Vertical Slices (Stage 2)

Wire new test files into `package.json` `test` script (`tsconfig.test.json` + `node --test`).

1. **Registry & Probe (`sources.ts`, `fetcher.ts`, `ingest/route.ts`, `scripts/probe-sources.mjs`):** Add `tier`, `cadenceMin`, `probeStatus`, shard fetch. *Check:* `tests/sources-registry.test.ts` (red→green): 13 live stay `core`; unprobed blocked unless HTTP 200 + ≥3 items; `vertical` ingest triggers `≤2` Gemini batches.
2. **Taste Profile (`src/lib/taste.ts`, `src/lib/prefs.ts`):** Dual-window EMA + eviction priority (`core prefs > taste > readIds > savedIds`). *Check:* `tests/taste-profile.test.ts` (red→green): 48h/14d decay exact; profile `≤2,048B`, CloudStorage `≤4,096B`.
3. **Hybrid Ranker (`src/lib/ranker.ts`, `story-helpers.ts`):** 70/15/10/5, damping, pin, reason codes. *Check:* `tests/ranker.test.ts` (red→green): max-2 consecutive; 20-post/6h channel damped; NBE directive pinned in Top 5; 200 stories reranked `<10ms`.
4. **Events API (`api/events/route.ts`, `api/events/reset/route.ts`):** Reuse `verifyTelegramInitData` (`telegram-auth.ts`) + `checkRateLimit` (`store.ts`). *Check:* `tests/events-api.test.ts` (red→green): spoofed `initData`→`401`, oversized→`413`, bad enum→`400`, flood→`429`, Redis-down→`202` local-only.
5. **Controls UI (`ForYouView.tsx`, `FollowingView.tsx`, `HeadlinesView.tsx`, `SelectTopicsView.tsx`, `Sheets.tsx`):** Follow/Boost/Mute/Pause, presets, chip, reset. *Check:* `npm run typecheck && npm test && npm run build` + mobile Playwright confirming chip labels match reason codes and reset survives reload.

## 4. Edge-Case & Failure Matrix

|Case|Trigger|Expected Behavior|Check|
|---|---|---|---|
|Cold-start|0 events|Editorial consensus + preset picker (70/30 beat spread)|Unit test|
|Channel flood|>4 posts/6h|Sqrt damping + max-2 consecutive cap|Ranker test|
|Filter bubble|Sports-only during NBE crisis|Pin breaking NBE/ECMA/ESX (<24h) or ≥3-outlet story to Top 5|Ranker test|
|4KB overflow|40 follows + 120 saves + taste|Evict `readIds`→oldest `savedIds`→tail EMA; keep `srcMode`|Byte test|
|Spoofed `initData`|Forged ID / stale `auth_date`|`401` timing-safe HMAC; anon uses local-only profile|API test|
|Dead/403/520 feed|Upstream error or challenge|Backoff `1h→6h→24h`, carry ≤7d items, flag `degraded`|Ingest test|
|Redis outage|Timeout / HTTP 5xx|In-memory snapshot + local EMA (`persistence:'memory'`)|Integ test|
|Privacy reset|`"Reset my algorithm"`|Delete Redis profile + clear local/CloudStorage taste|E2E test|
|Syndication dupes|35+ feeds copy ENA/wire|Expand `dedupeSimilarGroups` Jaccard + entity hash|Cluster test|

## 5. SRE Non-Functional SLAs

- **Availability:** 99.5% feed reads (stale-while-revalidate fallback).
- **Latency:** `GET /api/feed` p50 `<180ms`, p95 `<600ms`, p99 `<1.2s`; `POST /api/events` p95 `<250ms`; client rerank (200 stories) **`<10ms`**.
- **Ingest (40 sources):** ≤35s/shard (`ingest` `maxDuration=45`), 5s timeout, concurrency 8.
- **Profile Ceiling:** `~2KB` target, **`≤4KB`** CloudStorage total.
- **Redis Ceiling:** ≤25,000 cmds/day (tiered writes, 15s batched events, anon local-only).
- **LLM Spend:** Flat **`≤2×22` Gemini batches/cycle** regardless of source/DAU growth.
- **Observability & Rollback:** `/api/health` tracks live/degraded sources, pin rate, diversity violations, event drop rate; `RANKER_V2=0` rolls back instantaneously.

## 6. Alternatives Rejected

- **GPU/Embedding Cluster:** Unjustified ops/cost for 150–400 daily stories; EMA + `zena-ir-v1.0` suffices in `<10ms`.
- **Per-User LLM Reranking:** Breaks latency (`>2s`), cost-per-DAU, and transparency.
- **Private Group Scraping:** Legal/ToS/reliability violations; excluded.

## 7. Dual-Market Monetization Fit & Open Decisions

- **Tiers (`PlansView.tsx`, `chapa.ts`):** Free (adaptive feed, source controls, 3 Ask/day); **Pro (`199 ETB/mo`, Chapa v2)** — 150 AI narrative turns/mo + deterministic FX tools, FX Pulse, Compliance Radar, audio, plus custom watchlists & multi-preset profiles; **Enterprise (`9,999 ETB/mo` starting)** — bulk seats, Telegram team pushes, custom watchlists, issuer updates.
- **Future USD/Stripe:** Unified provider interface (`stripe|chapa|telebirr`), integer minor units (`santim`/`cents`), explicit `currency`, constant-time raw-body HMAC webhooks, server-side pricing, `UNIQUE(provider,provider_event_id)` ledger. (`chapa.ts` passes whole-ETB `number`; migrate before USD.) NBE/VAT `[needs legal verification]`.

**Approved Decisions (Human Gate Resolved — Stage 2 Executing on `feat/adaptive-feed-and-receipts`)**
1. **Candidates:** Excluded none of the 17 candidates and added Ethiopian/African/global **Tech, AI, Startup & Dev** feeds. Only feeds passing live HTTP `200` + `≥3` parsed items promote to `SOURCES` (full results logged in `specs/SOURCE_PROBE_REPORT.md`).
2. **Muting official regulators (`NBE`/`ECMA`/`ESX`):** **Downgrade + warn** (never silently hide urgent `<24h` directives; show honest EN/አማ warning banner).
3. **Costless rollout:** `maxDuration=30` (`≤25s` shard ingest), Upstash free tier, flat `2×22` Gemini clustering cap, `$0` extra infra.
4. **Storage:** **`localStorage` (`zb:taste:v1`)** for now (zero mandatory per-user Redis writes; server `/api/events` sync deferred until needed).
5. **Payments:** Keep **Chapa v2 only** (no direct Telebirr rail yet) + ship verified **Transaction Report & Receipt** (`src/lib/receipt.ts`, `TransactionReceiptCard.tsx`) with PNG/HTML export and `@ZenaBriefBot` receipt/screenshot submission link.
