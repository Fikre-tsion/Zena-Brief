# AI Log — Zena Brief (ዜና ብሪፍ)

**Track:** DevFest Addis 2026 (Build for Adwa) — Challenge 01: AI-Powered Telegram Mini Apps  
**Rubric Alignment:** **Effective Use of AI (25% — Highest Weight)**  
**Team:** Qene Tech | **Repo:** https://github.com/Fikre-tsion/Zena-Brief  
**Honesty Policy:** Every error, HTTP status, latency measurement, source count, and commit hash below is from real build/runtime events on December 24–25, 2026. Entries for upcoming Friday human testing and stage rehearsal remain explicit placeholders until executed.

---

## Executive Summary (Judge Quick-Scan)

| # | Phase | Category | AI / Tooling Mistake Caught | Verification Signal | Fix & File |
|---|---|---|---|---|---|
| 1 | Build-time | Scaffolding | Early commits pushed `src/` without `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, or `globals.css` | Vercel finished in `39ms` with no framework build; live URL returned `404: NOT_FOUND` | Added Next.js 16.5.3 + Tailwind v4 + TS config in `4278ffc`; verified `tsc --noEmit`, `next build`, and HTTP `200` on `dpl_9fLMV7hdGY63ZaE69uA7eyq4pSLr` |
| 2 | Runtime / Data | Feeds & HTTP | Wrong RSS path (`shega.co/feed/`), Cloudflare 403/520, and Node `fetch(..., { cache: 'no-store' })` silently sending `Pragma: no-cache` | 3/7 initial feeds failed on Vercel `iad1`; header probe confirmed Cloudflare 520 trigger | Switched to verified `shega.co/rss` + `t.me/s/` channels, omitted `cache: 'no-store'` in [`src/lib/fetcher.ts`](./src/lib/fetcher.ts), expanded to **13/13** sources (`2.18s`, `177` unique articles) |
| 3 | Runtime / AI | Model & API | Stale AI defaults (`gemini-2.5-flash-lite` → `404`; `gemini-4-hydrogen` → `503`/timeout) and `thinkingBudget: 0` on `gemini-3.5-flash-lite` → `400` | Live benchmark across **54** `generateContent` models (`1.25s` Q&A, `4.96s` 20-item clustering, **6/6** EN↔AM pairs) | Per-model `thinkingConfig`, fallback chains, 400 retry-without-thinking, and 2×22 parallel batches in [`src/lib/gemini.ts`](./src/lib/gemini.ts) & [`src/lib/cluster.ts`](./src/lib/cluster.ts) |
| 4 | Runtime / AI | Guardrails | `fallbackAnswer()` used substring `hay.includes(term)` with missing stopwords (`in`, `to`, `us`, `who`, `won`, `nba`) | Out-of-scope queries matched inside words (e.g., `in` → `business`) and returned false `covered: true` | Unicode word-boundary regex, expanded EN/AM stopword list, `hits >= 2` multi-term threshold in [`src/app/api/ask/route.ts`](./src/app/api/ask/route.ts) |
| 5 | Compliance | Data Hygiene | Live Telegram/RSS feeds leaked phone numbers, tip emails, Unicode Mathematical Bold ads, bare URLs, and tender duplicates | Live probe of `tikvahethiopia`, `thereporterethiopia`, `addisfortune`, `EthiopianNewsA`, and `esx.et` | `scrubPii()`, NFKC normalization, ad/tender/bare-URL filters in [`src/lib/fetcher.ts`](./src/lib/fetcher.ts) — verified **0 PII leaks** across all `177` articles |
| 6 | Design / UX | WebView Audit | Prototype zip used `color-mix()`, `2.98:1` dark button contrast, `14px` inputs, duplicate `"All"` pills, hardcoded model label, instant fake Pro toggle | Pre-merge accessibility & Android/iOS Telegram WebView audit | Rejected prototype merge; backend exposes real `groupingModel` provenance and `proPreview` flag ([`src/lib/sources.ts`](./src/lib/sources.ts), [`src/lib/prefs.ts`](./src/lib/prefs.ts)) |
| 7 | Backend | Reliability & Auth | Empty-array crash, infinite refresh loop, non-atomic Redis limiter, unauthenticated `?force=1`, colon in `CloudStorage` key, `AM EC` date suffix | Code audit against serverless concurrency & Telegram Bot API 6.9 specs | Fixed across `cluster.ts`, `api/feed/route.ts`, `store.ts`, `api/ingest/route.ts`, `prefs.ts`, and `format.ts` |
| 8 | Runtime / AI | Q&A Recall & Chips | Blind newest-70 slice crowded out weekly banking/NBE stories; Gemini omitted inline `[1]` chip on AM reply | Wave 4 live red-team suite (`:3006`, `177` live articles) | Query-aware cross-script `buildCorpus()` (`max 85` + official boost) & inline chip guarantee in [`src/lib/ask-guard.ts`](./src/lib/ask-guard.ts) |
| 9 | UX / SSR | Blank Screen Outside Telegram | `layout.tsx` loaded `telegram-web-app.js` with `beforeInteractive` and `page.tsx` rendered only a 44px icon before hydration | Organizer email review + fresh browser audit (`body.innerText === ""` on initial desktop paint) | Switched SDK to `afterInteractive` + `<noscript>` card + `src/app/error.tsx` + instant SSR `<WelcomeView />` with **Open in Telegram · @ZenaBriefBot** link |
| 10 | Runtime / Data | Duplicates, Translation & Billing Bugs | `#Video_News :-` repost duplicated photo cards; MyMemory fallback translated `ፍልውሃ` as `"Waterfall"`; Enterprise button opened checkout showing `200 ETB` Pro price | Live mobile QA at `390×844` + user screenshots | Added `dedupeSimilarGroups()` + `choosePreferredLead()`, `planTier` prop on checkout, and honest `0 ETB` preview billing labels |
| 11 | QA / Hygiene | Automated Tests & Checkpoint Draft | Repo shipped zero automated tests; Checkpoint 3 restored draft wrote `Neon Postgres` instead of `Upstash Redis` | Organizer review + form inspection before submitting | Added `npm test` (`tests/core.test.ts`, **13/13 passing on `main`**) + GitHub Actions CI ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)); fixed draft before submission |
| 12 | Runtime / QA | Theme Sync, Fixed Sheet & TTS Audio Probe | `450ms` `initTelegram()` retry reset Dark Mode to Light outside Telegram; `fill-mode: both` trapped `position: fixed` CTA; Gemini TTS read English prompt instructions aloud (`15s` vs `4.28s` WAV) | Mobile visual QA + live WAV header byte-duration probe on `GEMINI_API_KEY` | Fixed `{ skipChrome: true }` in `648a132`, `backwards` fill-mode in `a704952`, and pure target-language TTS input (local TTS branch ready, **17/17** passing locally) |

---

## Where AI Accelerated Us (High-Leverage Wins)

We treated AI as a fast engineering partner whose output had to pass live probes, typechecks, visual QA, and red-teaming — never blindly accepted:

- **Cross-script EN↔AM event clustering:** Using `gemini-3.5-flash-lite` in 2×22 parallel batches matched **6/6 English-to-Amharic event pairs** in `4.96s`, solving a core bilingual aggregation problem that keyword matching alone cannot reliably handle.
- **Hardened serverless plumbing:** AI accelerated writing the atomic Redis Lua rate limiter (`RATE_LIMIT_LUA`), dual Ethiopian/Gregorian JDN date converter, SSRF-allowlisted image proxy, and `<untrusted_data>` XML prompt-injection fencing cleanly in hours rather than days.
- **Rapid iteration & automated testing:** Built the modular editorial UI system (`src/components/figma/`), live `/api/translate`, `WelcomeView` SSR fallback, and zero-dependency `tests/core.test.ts` (**13/13 passing on `main`**, **17/17** including pending TTS tests), freeing time to focus on real data hygiene and organizer-reported UX fixes.

---

## Detailed Real Incidents & Fixes

### 1. Initial Deploy Served `404: NOT_FOUND` (Build-Time Scaffolding Gap)
- **What we asked / expected:** Deploy the early Phase 1 commits (`a92ec20`, `979dfc3`, `ea2d2f4`) directly to Vercel so `@ZenaBriefBot` had a live HTTPS Mini App URL.
- **Mistake caught:** Incremental commits pushed `src/lib/*`, `src/app/api/feed/route.ts`, `src/app/layout.tsx`, and `src/app/page.tsx` without root project manifests (`package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`) or `src/app/globals.css`. Vercel treated the repo as static files and finished in `39ms` with no framework build, serving `404: NOT_FOUND`.
- **How we verified & fixed it:** Inspected Vercel build logs via `list_deployment_events`, added the Next.js `16.5.3` + Tailwind CSS v4 + TypeScript `5.9` configuration files and `src/app/globals.css` in commit `4278ffc`, ran `tsc --noEmit` and `next build`, and redeployed.
- **Evidence:** Commit `4278ffc` → deployment `dpl_9fLMV7hdGY63ZaE69uA7eyq4pSLr` returned HTTP `200` and served **43 live articles from 4/7 initial sources** on `https://zena-brief.vercel.app`.

### 2. Wrong RSS Path, Cloudflare 403/520 & Node `fetch` Header Injection (Runtime / Data)
- **What we asked / expected:** Fetch 7 initial public Ethiopian RSS feeds cleanly from Vercel serverless (`iad1`) using `fetch(url, { cache: 'no-store' })`.
- **Mistake caught:** Three separate upstream failures hit **3/7** feeds in production:
  1. `shega.co/feed/` returned **HTTP 404** (real feed is `https://shega.co/rss`).
  2. `addisstandard.com/feed/` returned a hard **Cloudflare HTTP 403**.
  3. `thereporterethiopia.com/feed/` returned spurious **304 / 520** responses.
  4. Header-level probing proved Node `fetch(..., { cache: 'no-store' })` silently injects `Cache-Control: no-cache` and `Pragma: no-cache` on the wire, triggering Cloudflare **520** errors.
- **How we verified & fixed it:**
  - Replaced dead/blocked primaries with verified public endpoints (`https://shega.co/rss` with `t.me/s/shegahq` fallback, `t.me/s/AddisstandardEng`, `t.me/s/AddisstandardAmh`, `t.me/s/thereporterethiopia`).
  - Explicitly omitted `cache: 'no-store'` on upstream fetches in [`src/lib/fetcher.ts`](./src/lib/fetcher.ts#L614-L618) and implemented manual ETag / `If-Modified-Since` caching (`httpCache`) so `304` responses only reuse a non-empty cached list and otherwise throw `'Unexpected 304'`.
  - Expanded coverage to **13 verified public sources** (adding `Addis Fortune` + `t.me/s/addisfortune` fallback, `Fana Media Corp`, `EBC News`, `Capital Market Authority (ECMA)`, and `Ethiopian Securities Exchange (ESX)`).
- **Evidence:** Live end-to-end probe returned **13/13 sources OK in `2.18s`** with **177 unique articles** (`78` Amharic, `99` English, `31` official/regulatory items).

### 3. Gemini Model Deprecation, 503 Spikes & `thinkingBudget: 0` HTTP 400 (Runtime / AI)
- **What we asked / expected:** Follow AI-generated documentation defaults (`gemini-2.5-flash-lite` or `gemini-4-hydrogen` with `thinkingBudget: 0`) for fast, cheap JSON clustering and grounded Q&A.
- **Mistake caught:**
  - `gemini-2.5-flash-lite` returned **HTTP 404** for new API users.
  - `gemini-4-hydrogen` hit **HTTP 503** on `/v1beta/interactions` and timed out at **`12s` / took `13.9s`** on 20-item clustering.
  - Passing `thinkingConfig: { thinkingBudget: 0 }` to `gemini-3.5-flash-lite` returned **HTTP 400 `INVALID_ARGUMENT`**.
- **How we verified & fixed it:**
  - Benchmarked **54** `generateContent` models directly against the real API.
  - Selected **`gemini-3.5-flash-lite`** with `thinkingConfig: { thinkingLevel: 'minimal' }` as primary: **`1.25s`** for JSON Q&A and **`4.96s`** for 20-item clustering with **6/6 EN↔AM cross-script event pairs** correctly matched.
  - Implemented per-model `getThinkingConfig()`, automatic `RetryWithoutThinkingError` fallback on HTTP `400`, secret redaction (`redactKey()`), XML `<untrusted_data>` prompt-injection fencing, and distinct fallback chains in [`src/lib/gemini.ts`](./src/lib/gemini.ts):
    - Clustering (`CLUSTER_MODEL_CHAIN`): `gemini-3.5-flash-lite` → `gemini-3-flash-preview` (`thinkingBudget: 0`) → `gemini-4-hydrogen` (omits `thinkingConfig`, requires `≥9000ms` remaining budget).
    - Q&A (`ASK_MODEL_CHAIN`): `gemini-3.5-flash-lite` → `gemini-3-flash-preview` → `gemini-3.1-flash-lite`.
  - Split clustering into **2 parallel 22-item batches** (top 44 ranked items sorted chronologically so same-day EN/AM reports land in the same batch) with an `18s` total budget and `mergePreservedGeminiStories()` (`summarySource: 'carried'`) so transient Gemini outages never wipe working clusters ([`src/lib/cluster.ts`](./src/lib/cluster.ts)).
- **Evidence:** Live API benchmark (`1.25s` Q&A, `4.96s` 20-item clustering, `6/6` EN↔AM pairs) and schema-validated JSON handling in `src/lib/gemini.ts`.

### 4. Substring Matching Hallucination in `/api/ask` Fallback (Runtime / AI Guardrail)
- **What we asked / expected:** Keep the keyword fallback honest (`"Not covered in recent collected stories."`) whenever Gemini is unavailable or rate-limited.
- **Mistake caught:** Early `fallbackAnswer()` used `hay.includes(term)` for 2+ character terms and lacked common stopwords (`in`, `to`, `on`, `us`, `who`, `won`, `nba`).
  - **Before:** `"Who won the NBA game last night?"` matched `in` inside unrelated words like `business` → false `covered: true`.
  - **After:** Unicode word-boundary regex + expanded EN/AM stopwords + multi-term relevance (`hits >= 2 && nonYearHits >= 1`) → `"Not covered in recent collected stories."` with `citations: []`.
- **How we verified & fixed it:** Rewrote term extraction and matching in [`src/app/api/ask/route.ts`](./src/app/api/ask/route.ts) and [`src/lib/ask-guard.ts`](./src/lib/ask-guard.ts) (covered by automated tests in `tests/core.test.ts`).

### 5. Real PII, Ad & Bare-URL Leakage in Public Telegram Channels (Compliance)
- **What we asked / expected:** Display clean headlines and `≤180`-character snippets from public channels with zero personal data or spam.
- **Mistake caught:** Probing real live feeds caught five distinct data-hygiene leaks:
  1. Personal Ethiopian mobile numbers inside `tikvahethiopia` posts.
  2. Editorial tip email addresses (`news.tips@ethiopianreporter.com`) and `"Got a tip?"` footers in `thereporterethiopia`.
  3. Unicode Mathematical Bold paid ads (`𝐀𝐃𝐕𝐄𝐑𝐓𝐈𝐒𝐄𝐌𝐄𝐍𝐓:`) inside `addisfortune` that bypassed plain ASCII regexes.
  4. Roughly `50%` bare-URL-only posts in `EthiopianNewsA` (`ENA`) getting ingested and misclassified as English.
  5. Procurement/tender duplicate URLs in `esx.et` WordPress RSS feeds.
- **How we verified & fixed it:** Added layered sanitization in [`src/lib/fetcher.ts`](./src/lib/fetcher.ts): NFKC normalization, `scrubPii()`, Unicode-safe `isAdPost()`, bare-URL/noise skipping, `isTenderNoise()`, and tracking-param `dedupeKey()`.
- **Evidence:** Verified **0 PII leaks across all 177 live articles** returned by the 13-source probe.

### 6. Prototype UI Defects Caught Before Merging (Design & WebView Audit)
- **What we asked / expected:** Adapt a generated UI prototype into the Telegram Mini App layout.
- **Mistake caught:** Auditing the prototype zip before merging into `src/` caught six concrete defects: CSS `color-mix()` (breaks older Android WebViews), `2.98:1` dark button contrast (fails WCAG AA), `14px` inputs (iOS pinch-zoom), duplicate `"All"` pills, hardcoded model name instead of live provenance, and instant fake Pro activation with no honest disclosure.
- **How we verified & fixed it:** **Rejected** merging the prototype directly; rebuilt cleanly in `src/components/figma/` with `0` `color-mix()` declarations, live `groupingModel` provenance, and honest preview billing copy.

### 7. Additional Backend Bugs Caught & Fixed (Code Audit)
| Bug Caught | Impact | Root Fix & File |
|---|---|---|
| `items[0].id` crash in `toStories` when sanitized URL array was empty | Unhandled `TypeError` during ingest | `buildStory()` returns `null` when `sanitized.length === 0` ([`src/lib/cluster.ts`](./src/lib/cluster.ts#L199-L202)) |
| Infinite background refresh loop on empty `stories` array | `!snapshot.stories[0]?.scoreBreakdown` evaluated `true` whenever `stories.length === 0` | Guarded with `snapshot.stories.length > 0 && !snapshot.stories[0]?.scoreBreakdown` ([`src/app/api/feed/route.ts`](./src/app/api/feed/route.ts#L98)) |
| Non-atomic Redis `INCR` then `EXPIRE` rate limiter | Crash between commands could leave permanent rate-limit keys | Replaced with atomic Lua `EVAL` script (`RATE_LIMIT_LUA`) plus bounded memory fallback ([`src/lib/store.ts`](./src/lib/store.ts#L17-L28)) |
| Unauthenticated `?force=1` / timing-unsafe secret check on `/api/ingest` | Potential DoS triggering repeated LLM/fetch runs | Verified bearer token with `timingSafeEqual` **before** Redis/upstream calls when `INGEST_SECRET`/`CRON_SECRET` is set; `?force=1` ignored unless authenticated ([`src/app/api/ingest/route.ts`](./src/app/api/ingest/route.ts#L18-L41)) |
| Telegram `CloudStorage` rejects `:` in keys | Silent cross-device sync failures on Bot API 6.9+ | Switched cloud key to `zb_${userId}_prefs` matching `[A-Za-z0-9_-]{1,128}` ([`src/lib/prefs.ts`](./src/lib/prefs.ts#L38-L41)) |
| `Intl.DateTimeFormat(..., 'ethiopic')` emitted redundant `AM`/`ERA0` suffix | Cluttered dual Gregorian/Ethiopian header date; older WebViews silently fell back to Gregorian | Stripped `ERA\d+\|AM`, guarded against Gregorian-year echo, and added pure-math JDN Ethiopian converter ([`src/lib/format.ts`](./src/lib/format.ts#L76-L154)) |

### 8. `/api/ask` Newest-70 Corpus Recall Gap & Missing Amharic `[1]` Tag (Runtime / Wave 4 QA)
- **What we tested:** Wave 4 live red-team suite (`:3006`, `gemini-3.5-flash-lite`) queried `"What happened in Ethiopian banking or National Bank of Ethiopia this week?"` and `"በዚህ ሳምንት ስለ ባንክ ወይም ብሔራዊ ባንክ ምን ተዘገበ?"` against 177 live articles.
- **Mistake caught:** (a) Blind newest-70 slice crowded out earlier-in-the-week banking/`NBE`/`ECMA`/`ESX` items. (b) On the Amharic query, Gemini returned a grounded answer with `citations: 1` but omitted the inline `[1]` marker inside the text.
- **How we verified & fixed it:** Upgraded `buildCorpus()` to select up to **85** items using query-aware cross-script alias boosting (`bank`/`ባንክ`, `nbe`/`ብሔራዊ ባንክ`, `fx`/`ምንዛሬ`, `esx`/`ecma`) plus official-regulator priority, and appended inline `[1]`…`[k]` chips whenever Gemini omits them.

### 9. Blank Screen Outside Telegram (Caught by Organizer Review — Fri 25 Dec)
- **What went wrong:** Organizers opened `https://zena-brief.vercel.app` in a regular browser outside Telegram and saw a blank screen (`body.innerText === ""` before hydration).
- **Root cause:** (1) `page.tsx` hid content behind `!hydrated`; (2) `telegram-web-app.js` used `strategy="beforeInteractive"`, blocking paint if `telegram.org` is slow; (3) no `"Open in Telegram"` link or `<noscript>` fallback existed.
- **Fix:** Switched SDK to `afterInteractive` with an async retry timer, rendered `<WelcomeView />` immediately on SSR with an **Open in Telegram · @ZenaBriefBot** link when outside Telegram, added `<noscript>` HTML fallback, and added `src/app/error.tsx` (commit `ec92790`).

### 10. Real Session Catches: Duplicate Reposts, Literal Translation & Wrong Checkout Tier
- **Duplicates:** Addis Standard's `#Video_News :- Exceptional #El_Niño...` text-only repost duplicated the clean photo-bearing headline. Added deterministic `dedupeSimilarGroups()` + `choosePreferredLead()` in `src/lib/cluster.ts`.
- **Amharic proper noun literalism:** Locally without `GEMINI_API_KEY`, the MyMemory fallback translated **`ፍልውሃ`** literally as **`"Waterfall"`** (a historic Addis neighborhood!). Reminded us never to trust fallback machine translation blindly for Ethiopian proper nouns; production uses Gemini.
- **Checkout pricing mismatch:** Clicking **Start Enterprise** (`10,000 ETB/mo`) opened the checkout sheet showing `Pro Briefing · 200 ETB/mo`. Fixed via explicit `planTier` prop and honest preview billing copy (`a704952`).

### 11. Automated Tests & Stale Checkpoint Draft
- **Caught:** Organizers flagged **0 automated tests** in the repo. Extracted pure Q&A guardrails into [`src/lib/ask-guard.ts`](./src/lib/ask-guard.ts) and added [`tests/core.test.ts`](./tests/core.test.ts) (`npm test`, **13/13 passing on `main`**, separate from the earlier 15-case manual Wave 4 verification checklist) plus GitHub Actions CI ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).
- **Draft fact-check:** Caught the restored Google Form draft claiming `Neon Postgres` (we actually use **Upstash Redis** with in-memory fallback) and corrected it before submission.

### 12. Dark Mode Reload Bug, CSS Fixed-CTA Trap & Gemini TTS Prompt Read-Aloud (Fri 25 Dec)
- **Dark Mode `450ms` reload flip (`648a132`):** After moving `telegram-web-app.js` to `afterInteractive`, the 450ms `initTelegram()` retry unconditionally ran `applyTelegramChrome(resolveColorScheme())` — overwriting saved `themeOverride: 'dark'` back to `'light'` outside Telegram while leaving the Sun icon rendered. Caught by mobile visual QA; fixed with `{ skipChrome: true }` and a `useEffect` syncing `darkTheme`.
- **`animation-fill-mode: both` trapping `position: fixed` (`a704952`):** On the redesigned `Pick your plan` rising sheet, `both` kept a post-animation transform on `.zf-popplan-sheet`, trapping the pinned bottom CTA at `y=1179px` offscreen instead of the bottom of the `844px` viewport. Fixed by switching to `backwards` and verified visually.
- **Gemini TTS live probe caught prompt read-aloud *(local, queued to ship next)*:**
  - **Before:** Passing `"Read aloud naturally in Amharic like a calm, warm Ethiopian radio news anchor... Text: የኢትዮጵያ ብሔራዊ ባንክ..."` inside `contents` made `gemini-3.8-flash-lite-tts` **read our English instruction aloud** (`716KB`, ~`15s` WAV) while `gemini-3.8-flash-tts` returned HTTP **`503`**.
  - **After:** Inspecting the actual WAV header byte length (`sr=24000, ch=1, bps=16`) caught the mismatch immediately. Passing **pure cleaned Amharic text only** dropped output to **`205KB` / `4.28s`** playable `audio/wav` (`3.8–4.3s` API latency, with `gemini-3.1-flash-tts-preview` and `gemini-2.5-flash-preview-tts` PCM-to-WAV fallbacks). Writing unit tests also caught `cleanTextForSpeech()` leaving dangling spaces before punctuation (`"now !"` → `"now!"`).

---

## Upcoming Log Entries (Pending Friday — Do Not Pre-Fill)

- `[PENDING — Fri 25 Dec 2026]` **Outside-user Telegram mobile-data test** (non-team testers — follow [`OUTSIDE_TEST_GUIDE.md`](./OUTSIDE_TEST_GUIDE.md)): *Log exact phone, network, cold-open speed, Amharic readability, issue found, and fix.*
- `[PENDING — Fri 25 Dec 2026]` **2-minute video rehearsal & final dry run**: *Log any runtime AI edge cases caught during recording.*
