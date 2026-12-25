![Zena Brief](public/zena-banner.jpg) 
 
# Zena Brief (ዜና ብሪፍ)

**Bilingual (Amharic & English) Ethiopian News & Capital Markets Briefing — Telegram Mini App**

Built by **Team Qene Tech** for **DevFest Addis 2026 (Build for Adwa)** — *Challenge 01: AI-Powered Telegram Mini Apps (Featured Idea 1)*.

- **Live Telegram Mini App:** https://t.me/ZenaBriefBot/app
- **WebApp URL (Vercel):** https://zena-brief.vercel.app
- **Repository:** https://github.com/Fikre-tsion/Zena-Brief
- **2-Minute Demo Video:** *[Added Friday, Dec 25 before 20:00 EAT]*

---

## What It Solves

Ethiopians track daily FX, banking, policy, and general news across 15+ fragmented Telegram channels and websites in both Amharic and English. **Zena Brief** runs natively inside Telegram — zero app install, zero registration — to deliver:

1. **13 Verified Public Sources (`EN` + `አማ`):** Pulls headlines, timestamps, publisher-safe snippets (`≤180` chars, never full bodies), and direct original links with PII/ad/tender scrubbing and per-source fallback endpoints.
2. **One Story, Not Ten Copies (Cross-Language Clustering & Deterministic Ranking):** Batched Gemini ingestion merges duplicate English and Amharic reports of the same event into one sourced card with a transparent formula:
   `score = (outletCount × 3) + officialBonus + (100 × exp(-ageHours / 12))`  
   *(where `officialBonus` is `+20` for official regulatory items `<48h` old, `+10` for `<7d`, else `0`).*
3. **Ask the News (Grounded Bilingual Q&A):** Answers English and Amharic questions strictly from the latest + 7-day rolling article store (query-aware cross-script selection, `max 85` articles in context with official `NBE`/`ECMA`/`ESX` boost) with guaranteed clickable inline `[1]`–`[5]` citations, returning *"Not covered in recent collected stories."* when evidence is missing.

---

## Architecture

```text
13 Public Ethiopian RSS Feeds & t.me/s/ Channels (EN + AM + NBE / ECMA / ESX)
                                    │
                                    ▼
  Fetcher (src/lib/fetcher.ts) ──► 6s primary / 5s fallback, ETag/If-Modified-Since,
                                   NFKC + scrubPii(), ad/tender/URL filter, <=180-char cap
                                    │
                                    ▼
  Single-Flight Ingest (src/lib/ingest.ts + /api/ingest)
    ├── Redis SET NX EX lock (45s TTL) + process promise dedupe
    ├── Batched Clustering (src/lib/cluster.ts + src/lib/gemini.ts)
    │     ├── 2 parallel × 22-item batches (top 44 ranked, 18s total budget)
    │     ├── gemini-3.5-flash-lite (thinkingLevel: 'minimal')
    │     │     → fallback: gemini-3-flash-preview (thinkingBudget: 0)
    │     │     → fallback: gemini-4-hydrogen (cluster) / gemini-3.1-flash-lite (ask)
    │     └── Last-known-good cluster preservation (summarySource: 'carried')
    └── Deterministic scoring + NBE/ECMA/ESX tagging + confidence tier
                                    │
                                    ▼
  Store (src/lib/store.ts) ──► Upstash Redis REST (7-day history, max 600 items,
                               atomic Lua rate limiter) + automatic in-memory fallback
                                    │
                  ┌─────────────────┼─────────────────┐
                  ▼                 ▼                 ▼
            GET /api/feed     POST /api/ask     GET /api/health
          (stale-while-reval,  (15 req/60s IP,   (live telemetry,
           ?refresh=1,         strict citations,  no secrets)
           ?history=1)         word-boundary
                               fallback)
                  │                 │
                  └────────┬────────┘
                           ▼
  Telegram Mini App (Next.js 16.5.3 + React 19.3 + Tailwind v4 + Noto Sans Ethiopic)
```

---

## Verified Public Data Sources (13 Active)

All sources in [`src/lib/sources.ts`](./src/lib/sources.ts) are public, login-free, and strictly capped at `≤180`-char snippets linking straight to the original publisher. Last live probe: **13/13 OK in `2.18s` (`177` unique articles: `78` AM, `99` EN, `31` official/regulatory)**.

| # | Source | Type | Default Lang | Official / Badge | Fallback Endpoint |
|---|---|---|---|---|---|
| 1 | Shega (`shega.co/rss`) | RSS | `en` | — | `t.me/s/shegahq` |
| 2 | Addis Standard (`t.me/s/AddisstandardEng`) | Telegram | `en` | — | — |
| 3 | Addis Standard (አማ) (`t.me/s/AddisstandardAmh`) | Telegram | `am` | — | — |
| 4 | The Reporter Ethiopia (`t.me/s/thereporterethiopia`) | Telegram | `en` | — | — |
| 5 | Capital Ethiopia (`capitalethiopia.com/feed/`) | RSS | `en` | — | — |
| 6 | Addis Fortune (`addisfortune.news/feed`) | RSS | `en` | — | `t.me/s/addisfortune` |
| 7 | Tikvah Ethiopia (`t.me/s/tikvahethiopia`) | Telegram | `am` | — | — |
| 8 | Ethiopian News Agency (`t.me/s/EthiopianNewsA`) | Telegram | `am` | — | — |
| 9 | Fana Media Corp (`t.me/s/fanatelevision`) | Telegram | `am` | — | — |
| 10 | EBC News (`t.me/s/EBCNEWSNOW`) | Telegram | `am` | — | — |
| 11 | National Bank of Ethiopia (`t.me/s/nbethiopia`) | Telegram | `en` | **NBE Official** | — |
| 12 | Capital Market Authority (`ecma.gov.et/feed/`) | RSS | `en` | **ECMA Official** | — |
| 13 | Ethiopian Securities Exchange (`esx.et/feed/`) | RSS | `en` | **ESX Official** | — |

*Per-item Ethiopic/Latin script detection (`detectLang`) also reclassifies bilingual posts accurately.*

---

## Model & Runtime Configuration

- **Framework:** Next.js `16.5.3`, React `19.3.1`, Tailwind CSS `v4.3.5`, TypeScript `5.9`
- **Clustering Chain (`CLUSTER_MODEL_CHAIN`):** `gemini-3.5-flash-lite` (`thinkingLevel: 'minimal'`) → `gemini-3-flash-preview` (`thinkingBudget: 0`) → `gemini-4-hydrogen` (no `thinkingConfig`, requires `≥9s` remaining budget)
- **Grounded Q&A Chain (`ASK_MODEL_CHAIN`):** `gemini-3.5-flash-lite` (`thinkingLevel: 'minimal'`) → `gemini-3-flash-preview` (`thinkingBudget: 0`) → `gemini-3.1-flash-lite` (`thinkingBudget: 0`)
- **Live Benchmark (54 `generateContent` models tested):** `gemini-3.5-flash-lite` delivered **`1.25s`** JSON Q&A and **`4.96s`** 20-item clustering with **6/6 EN↔AM cross-script pairs** matched.
- **Prompt & Output Hardening:** `<untrusted_data>` XML fencing, `400` retry-without-thinking, secret redaction in logs, JSON schema validation, inline `[n]` citation remapping, raw URL stripping, and server-side HMAC-SHA256 `initData` helper ([`src/lib/telegram-auth.ts`](./src/lib/telegram-auth.ts)) ready for production billing.

---

## Build Status (Accurate as of Thu 24 Dec 2026 Afternoon)

- [x] **Checkpoint 1 — Live Shell & Deploy (Committed at `4278ffc`):** Fresh repo, `@ZenaBriefBot` Mini App shell, Next.js 16.5.3 + Tailwind v4 config, first live HTTP `200` Vercel deployment (`dpl_9fLMV7hdGY63ZaE69uA7eyq4pSLr`, 43 articles from 4/7 initial sources).
- [x] **Wave 2 Backend & AI Engine:** 13-source sanitized fetcher (`13/13` in `2.18s`, `177` articles, `0` PII leaks), Upstash Redis store + atomic Lua rate limiter + distributed lock, Gemini 3.5 Flash-Lite fallback chain + cross-lingual clustering (`src/lib/cluster.ts`), `/api/ingest`, `/api/ask` (query-aware cross-script corpus + word-boundary fallback + strict citations), `/api/health`, `format.ts` (dual EC/GC calendar), `prefs.ts` (`CloudStorage` key fix), and `telegram-auth.ts`.
- [x] **Wave 3 Editorial UI/UX System:** Modular 14-component mobile interface under `src/components/` (`Header`, `Masthead`, `FilterRail`, `SourceAvatarStack`, `StoryCard`, `ProofDrawer`, `SkeletonFeed`, `EmptyState`, `SourceHealthSheet`, `AskNewsView`, `ProPreviewView`, `SimulatedCheckoutSheet`, `BottomNav`, `Icons`), warm-newsprint light & night-edition dark themes (zero `color-mix()`, WCAG AA dark button contrast, `16px` inputs, `BackButton` + `themeChanged`), and `public/manifest.json` + `public/icon.svg`.
- [x] **Wave 4 QA & Red-Team Audit:** `tsc --noEmit` & `next build` clean, `15/15` unit tests, `13/13` live sources (`5/5` multi-outlet clusters cross-script EN↔AM), `0` PII/ad/tender/secret leaks, prompt-injection & out-of-scope immunity verified, and query-aware `/api/ask` recall fix applied.
- [x] **Automated Tests & CI:** Extracted pure grounding guardrails to `src/lib/ask-guard.ts` and added `tests/core.test.ts` (**12/12 passing** via `npm test`, zero extra npm dependencies) + `.github/workflows/ci.yml`.
- [x] **Ordinary-Browser Landing Fix:** Removed blank pre-hydration screen, switched `telegram-web-app.js` to `afterInteractive`, added `<noscript>` + `src/app/error.tsx`, and added **Open in Telegram · @ZenaBriefBot** button for visitors outside Telegram.
- [x] **Editorial UI & Onboarding Polish:** 13 official publisher profile logos (`public/sources/`), mandatory Welcome + compact 10-topic capsule pill picker (`6` live + `4` coming-soon), live EN/AM article translation (`/api/translate`), editorial obsidian **Briefing plans** (`Personal | Teams`), and accurate `Pro`/`Enterprise` sandbox checkout.
- [ ] **Outside-User Phone Testing (Fri Dec 25):** Real non-team user tests on Ethiopian mobile data inside Telegram — see [`OUTSIDE_TEST_GUIDE.md`](./OUTSIDE_TEST_GUIDE.md).
- [ ] **Checkpoint 4 New Form (Fri Dec 25, 14:00 EAT):** Submit a **new** form response (do not edit Checkpoint 3).
- [ ] **2-Minute No-Slides Demo Video & Final Brief (Fri Dec 25 before 20:00 EAT):** Record real phone flow and finalize [`SUBMISSION_PACK.md`](./SUBMISSION_PACK.md).

---

## Project Structure (Current Repo)

```text
Zena-Brief/
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Telegram WebApp SDK + theme vars + Noto Sans Ethiopic
│   │   ├── globals.css             # Tailwind v4 entry
│   │   ├── zena.css                # Zero-color-mix editorial light/dark token system
│   │   ├── page.tsx                # Slim 3-tab Mini App orchestrator (300 lines)
│   │   └── api/
│   │       ├── feed/route.ts       # Cached/ranked feed + background refresh + ?history=1
│   │       ├── ingest/route.ts     # Secret-gated single-flight fetch & cluster trigger
│   │       ├── ask/route.ts        # Grounded EN/AM Q&A + IP rate limit + citation check
│   │       └── health/route.ts     # Operational status (no secrets exposed)
│   ├── components/                 # 14 modular components (StoryCard, ProofDrawer, AskNewsView, etc.)
│   └── lib/
│       ├── sources.ts              # 13 verified public EN/AM/official sources & types
│       ├── fetcher.ts              # RSS & t.me/s/ parser, scrubPii(), NFKC, dedupe
│       ├── gemini.ts               # Model chains, per-model thinkingConfig, XML fencing
│       ├── cluster.ts              # 2×22 batching, ranking formula, preserved clusters
│       ├── ingest.ts               # Single-flight orchestrator & 7-day carry-forward
│       ├── store.ts                # Upstash Redis REST + Lua rate limiter + memory fallback
│       ├── format.ts               # Addis Ababa dual Ethiopian/Gregorian calendar
│       ├── prefs.ts                # localStorage + Telegram CloudStorage sync (no colons)
│       ├── i18n.ts                 # Bilingual UI copy dictionary
│       ├── story-helpers.ts        # Filtering, confidence metadata, citation parsing
│       ├── telegram.ts             # Telegram WebApp SDK helpers & haptics
│       └── telegram-auth.ts        # HMAC-SHA256 initData verifier (for billing rollout)
├── AI_LOG.md                       # Verified build-time & runtime AI mistakes & fixes
├── SUBMISSION_PACK.md              # 1-page draft brief, 2-min video script & finals Q&A
├── .env.example                    # Safe environment variable template (zero secrets)
└── next.config.ts                  # Security headers (nosniff, Referrer, Permissions)
```

---

## Quick Start (Local Development)

```bash
git clone https://github.com/Fikre-tsion/Zena-Brief.git
cd Zena-Brief
npm install
cp .env.example .env.local
```

Fill in `.env.local` using [`.env.example`](./.env.example) (only `GEMINI_API_KEY` is needed for AI clustering & Q&A; without keys the app still runs cleanly in basic keyword-fallback + in-memory mode):

```env
GEMINI_API_KEY="your_gemini_api_key"
GEMINI_MODEL="gemini-3.5-flash-lite"
UPSTASH_REDIS_REST_URL=""
UPSTASH_REDIS_REST_TOKEN=""
INGEST_SECRET=""
CRON_SECRET=""
TELEGRAM_BOT_TOKEN=""
```

Run locally or verify build:

```bash
npm run dev
npm run typecheck
npm test
npm run build
```

---

## Commercial Model, Sandbox Disclosure & Who Would Pay

> **Honest Sandbox Notice:** The **Briefing plans** screen and **Telebirr / Chapa** checkout in this build are a **sandbox checkout (`0 ETB` charged today)**. No live money leaves any wallet. Production billing activates only after connecting merchant credentials (`Chapa` / direct `Telebirr`) and verifying Telegram `initData` HMAC signatures server-side.

| Tier | Who Pays & Why | Price (ETB) | Offer |
|---|---|---|---|
| **Free Reader** | Everyday Telegram users & students — drives viral adoption via `t.me/share/url` share cards | **0 ETB/mo** | Top 5 daily stories + **7 AI questions/day** *(early access; tapers to 5)* + live EN/AM reading |
| **Pro Briefing (B2C)** | **Bankers, analysts, founders, lawyers & diaspora** — saves 30+ min/day checking 13 fragmented EN/AM channels for FX, NBE, banking, and ESX moves | **200 ETB/mo** *(~6.7 ETB/day)* | Unlimited Ask Zena Q&A + custom NBE/sector alerts + 7:30 AM Telegram digest |
| **Enterprise Monitor (B2B)** | **Banks, fintechs, NGOs, embassies & advisory firms** — replaces manual staff monitoring across Telegram & regulatory feeds | **8,000–15,000 ETB/mo** | Multi-seat Telegram group digest + NBE/ECMA/ESX regulatory tracking + custom keyword monitoring |

- **Estimated Operating Cost (5k–10k DAU):** **~3,500–4,700 ETB/month** (`0 ETB` public RSS/`t.me/s/` ingestion + batched `gemini-3.5-flash-lite` clustering on cached snapshots + Vercel/Upstash free-to-starter tiers).
- **Break-Even:** **~23–25 Pro users** (covering hosting/LLM cost plus ~1–2% Telebirr/Chapa fees) **or 1 Enterprise B2B client** (`8,000–15,000 ETB/mo`).
- **Route to Market:** Viral Telegram share cards (`t.me/share/url`), Hulugram Mini App directory discovery, Telebirr/Chapa checkout, and direct Addis Ababa B2B outreach.

---

## Hackathon Compliance & Code Reuse

- **Fresh Build:** Initialized on Thursday, December 24, 2026 (`2dea7dd`). **No pre-existing code reused** beyond standard open-source packages (`next`, `react`, `tailwindcss`, `typescript`).
- **Public Data Only:** Zero login walls, zero private groups, zero full-article scraping; snippets capped at `≤180` chars with direct original links and PII scrubbing verified at `0` leaks across `177` live articles.
- **Honest Demo Policy:** No invented headlines, no fake prices, and simulated checkout is explicitly labeled as a preview.
- **AI Oversight:** Real build-time and runtime AI mistakes caught and fixed are tracked in [`AI_LOG.md`](./AI_LOG.md).

---

## Team Qene Tech

- **Wondatir Hunegnaw** — Lead / Backend & AI
- **Fikiretsion Tasew** — Product, Data & B2B Strategy
- **Natnael Temtim** — Mobile UI/UX
- **Tekleab Sitotaw** — QA, Testing & Stage Pitch
