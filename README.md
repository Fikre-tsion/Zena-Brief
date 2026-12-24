# Zena Brief (ዜና ብሪፍ)

**Bilingual (Amharic & English) Ethiopian News & Market Briefing Telegram Mini App**

Built by **Team Qene Tech** for the **DevFest Addis 2026 Hackathon (Build for Adwa)** — *Challenge 01: AI-Powered Telegram Mini Apps (Featured Idea 1)*.

- **Live Telegram Mini App:** `https://t.me/<BOT_USERNAME>`
- **WebApp URL (Vercel):** `https://<VERCEL_DOMAIN>.vercel.app`
- **2-Minute Demo Video:** *(Added Friday before 20:00)*

---

## Overview

Ethiopians follow daily business, policy, and general news across 15+ fragmented Telegram channels and websites in both Amharic and English. **Zena Brief** runs natively inside Telegram (zero downloads, zero registration) to deliver:

1. **Multi-Source Live Feed (`EN` + `አማ`):** Aggregates headlines, timestamps, publisher-safe snippets (180 chars max), and direct original links from 7 public Ethiopian RSS feeds and public `t.me/s/` Telegram channels.
2. **One Story, Not Ten Copies (Cross-Language Clustering & Top-5 Ranking):** Uses batched Gemini ingestion to merge duplicate English and Amharic reports of the same event into one sourced card, ranked transparently via:
   `cluster_source_count × 3 + official_source_bonus + recency_decay`
3. **Ask the News (Grounded Q&A):** Answers bilingual questions strictly from stored multi-day story clusters with clickable citations, replying *"Not covered in collected stories"* when data is missing.

---

## Build Status (Live Checkpoint Tracker)

- [x] **Phase 1 (Thu 14:00 — Checkpoint 1):** Fresh repo, Telegram `@BotFather` Mini App shell, live multi-source EN/AM fetcher (6s timeout, 180-char snippets), persistence layer (`Upstash Redis` + in-memory fallback), and initial `AI_LOG.md`.
- [ ] **Phase 2 (Thu 20:00 — Checkpoint 2):** Decoupled Gemini cross-language clustering (`/api/ingest`), strict URL/fact validation, deterministic Top-5 ranking, and bilingual `StoryCard` with `"Read Original"` + Telegram Share.
- [ ] **Phase 3 (Fri 08:00 — Checkpoint 3):** Multi-day grounded `/api/ask` Q&A drawer (`EN` & `አማ`) with *"Not covered"* guardrails and rate limiting.
- [ ] **Phase 4 (Fri 14:00 — Checkpoint 4):** Zero-login topic following (keyed to Telegram `user.id`), outside-user phone testing on mobile data, 2-minute video, and final 1-page brief.
- [ ] **Phase 5 (Fri 14:00–18:00 — Polish):** Expandable "Sources & Confidence" proof drawer, NBE/ECMA/ESX regulatory badge filter, and clearly labeled simulated Telebirr/Chapa Pro preview.

---

## Architecture

```text
Public Ethiopian RSS Feeds & t.me/s/ Channels (EN + AM)
                         │
                         ▼
       Fetcher (src/lib/fetcher.ts) ──► 6s timeout + per-source fault isolation
                         │
                         ▼
  Batched Ingest (/api/ingest + src/lib/gemini.ts) ──► Cross-lingual clustering + URL check
                         │
                         ▼
     Store (src/lib/store.ts) ──► Upstash Redis (with automatic in-memory fallback)
                         │
             ┌───────────┴───────────┐
             ▼                       ▼
       GET /api/feed           POST /api/ask
     (Ranked Top Stories)    (Grounded Bilingual Q&A)
             │                       │
             └───────────┬───────────┘
                         ▼
  Telegram Mini App (Next.js + Tailwind + Telegram WebApp SDK + Noto Sans Ethiopic)
```

---

## Project Structure

```text
zena-brief-tma/
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Telegram WebApp SDK + theme vars + Noto Sans Ethiopic
│   │   ├── page.tsx                # Mobile-first feed, EN/አማ toggle, topic filters
│   │   └── api/
│   │       ├── feed/route.ts       # Serves cached & ranked stories from store.ts
│   │       ├── ingest/route.ts     # Background/manual multi-source fetch & clustering
│   │       └── ask/route.ts        # Grounded Q&A strictly from collected clusters
│   ├── lib/
│   │   ├── sources.ts              # 7 verified public EN & AM Ethiopian sources
│   │   ├── fetcher.ts              # RSS & public t.me/s/ parser (6s timeout, 180-char cap)
│   │   ├── store.ts                # Upstash Redis persistence + in-memory fallback
│   │   └── gemini.ts               # Clustering, grounded summaries & Q&A prompts
│   └── components/
│       ├── StoryCard.tsx           # Merged card, source pills, Read Original & Share
│       ├── AskNewsDrawer.tsx       # Bilingual Q&A drawer with citations
│       └── ProAlertModal.tsx       # Simulated Telebirr/Chapa Pro & B2B preview
├── AI_LOG.md                       # Build-time & runtime AI mistakes caught and fixed
└── .env.local                      # Local environment variables (not committed)
```

---

## Public Data Sources

All sources are public, require no login, and expose no private personal details:

- **English RSS:** Shega, Addis Standard, The Reporter Ethiopia *(plus Capital Ethiopia)*
- **Amharic & Official (`t.me/s/` / Public Feeds):** Tikvah Ethiopia, Ethiopian News Agency (ENA), National Bank of Ethiopia (NBE)

*(Exact verified URLs are maintained in `src/lib/sources.ts`.)*

---

## Quick Start (Local Development)

```bash
git clone [https://github.com/](https://github.com/)<YOUR_ORG_OR_USER>/zena-brief-tma.git
cd zena-brief-tma
npm install
```

Create `.env.local`:

```env
GEMINI_API_KEY="your_gemini_api_key"
GEMINI_MODEL="gemini-2.5-flash-lite" # Update to your active Gemini model ID
UPSTASH_REDIS_REST_URL=""            # Optional locally; falls back to in-memory store
UPSTASH_REDIS_REST_TOKEN=""
```

Run locally:

```bash
npm run dev
```

---

## Commercial Model & Unit Economics

| Tier | Buyer | Price (ETB) | Offer |
|---|---|---|---|
| **Free Reader** | Everyday Telegram users & students | 0 ETB/mo | Top 5 daily stories + 3 AI questions/day; viral Telegram sharing |
| **Pro Briefing (B2C)** | Bankers, consultants, founders, diaspora | 200 ETB/mo | Unlimited Q&A + custom sector/keyword alerts *(simulated Telebirr/Chapa preview in MVP)* |
| **Enterprise Monitor (B2B)** | Banks, fintechs, NGOs, embassies | 8,000–15,000 ETB/mo | Team seats + morning sector digest + NBE/ESX regulatory alerts |

- **Estimated Operating Cost (at ~5,000 DAU):** **~3,500–4,500 ETB/month** (0 ETB public ingestion + batched Gemini inference + Vercel/Upstash hosting). Break-even at **~25 Pro users** or **1 B2B client**.

---

## Hackathon Compliance & Code Reuse

- **Built During Event:** Started from an empty repository on Thursday, December 24, 2026. **No pre-existing code was reused** beyond standard open-source libraries and Next.js starter tooling.
- **Public Data Only:** Strictly open RSS feeds and public `t.me/s/` previews. Never copies full articles; always links original publishers.
- **Honest Demo Policy:** No fake news, no fabricated prices, and `ProAlertModal.tsx` is explicitly labeled as a simulated payment preview.
- **AI Oversight:** Build-time and runtime AI prompts, errors caught, and fixes are tracked continuously in [`AI_LOG.md`](./AI_LOG.md).

---

## Team Qene Tech

- **Wondatir Hunegnaw** — Lead / Backend & AI
- **Fikiretsion Tasew** — Product, Data & B2B Strategy
- **Natnael Temtim** — Mobile UI/UX
- **Tekleab Sitotaw** — QA, Testing & Stage Pitch
