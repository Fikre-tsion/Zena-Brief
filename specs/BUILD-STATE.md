# Zena Brief — Build State (`feat/source-catalog-phase0`)

**Updated:** 2026-12-29  
**Stacked PR Strategy:**
- **PR #2 (`feat/adaptive-feed-and-receipts`):** Frozen at `620c36d` (Option 1 merge blockers `C-1`, `H-1`–`H-7`, `M-1`–`M-3`, `UX-1`–`UX-4`) — **NOT merged** into `main`.
- **Phase 0 Stacked Branch (`feat/source-catalog-phase0`):** Branched from `620c36d`, PR targets **`--base feat/adaptive-feed-and-receipts`**. Retarget to `main` after PR #2 merges.

---

## Verification Snapshot (2026-12-29)

| Check | Command / Target | Result |
| :--- | :--- | :--- |
| Typecheck | `npm.cmd run typecheck` (`tsc --noEmit`) | **PASS** (exit `0`) |
| Unit & Regression Tests | `npm.cmd test` | **PASS** (`102/102` across `24` suites, `666.18ms`) |
| Production Build | `.\node_modules\.bin\next.cmd build` | **PASS** (compiled `963ms`, TS `3.0s`, exit `0`) |
| Live Feed Smoke (`127.0.0.1:3000`) | `GET /api/feed` | **PASS** — `HTTP 200`, `9,853ms`, **`32/32` live (`0` failed)**, `473` articles, `456` stories, `badArtFull=0`, `badStoryFull=0`, `openaiCount=30`, `fana-en:OK(10)`, `how-we-made-it:OK(20)`, `condia:OK(30)` |
| Live Edition Hooks | `GET /api/feed?edition=...` | **PASS** — `daily`: `351` stories, `markets`: `222` stories, `horn-sitrep`: `154` stories *(note: `articles[]` remains unfiltered for backwards compat)* |
| Live Translate License Clamp | `POST /api/translate` (`fullMode: true`, `shega`, 1,200+ chars) | **PASS** — `HTTP 200`, clamped server-side (`outLen=128` AM chars, `<=180` limit, `prov=mymemory`) |
| Digest & TTS Probes | `POST /api/digest`, `POST /api/tts` | **Fail-closed only** — `DIGEST_NOAUTH=503`, `TTS=503` (`Cache-Control: private, no-store`, no `X-TTS-Provider`). **Live scheduled digest send & TTS audio synthesis remain unverified locally** (missing `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `AZURE_SPEECH_KEY`). |
| Lint | *(none configured)* | **GAP** — `package.json` has no `lint` script / ESLint config. |

---

## Completed — Track 1 (Phase 0) + 4 Pre-Commit Checks

- **Canonical Source Catalog (`src/lib/source-catalog.ts`):** `42` entries (`38` `SOURCES` + `4` `global-intel.ts` APIs; `reliefweb` `enabled: false` pending `RELIEFWEB_APPNAME`). All `licenseStatus` values are **engineering defaults pending source-by-source legal review** (`[needs legal/DPO review]`).
- **Sibling Independence (`publisherGroup`):** `cluster.ts`, `adaptive-ranker.ts`, and `ml/retrieval.ts:1757` deduplicate corroboration by `publisherGroup` (`fana`+`fana-en` = `1`, `addis-standard`+`addis-standard-am` = `1`, `techcrunch-ai`+`techcrunch-startups` = `1`, `tikvah`+`tikvah-sport` = `1`).
- **All Regulator Trust-Bonus Consumers Aligned (`officialClass === 'primary_regulator'`):** `fetcher.ts:computeOfficialBonus`, `adaptive-ranker.ts:explainStoryReason`, `ask-guard.ts` (`officialBoost`, fallback `rankScore`), `ml/retrieval.ts:1740` (`officialPrior`), `decision-brief.ts:99` (`fx-policy`), `topics.ts:55` (`official`), `FollowingView.tsx`, and `ForYouView.tsx`.
- **Server-Side & Defense-in-Depth `fullText` Licensing Gate:** Enforced in `fetcher.ts:buildArticle`, `cluster.ts:sanitizeArticles`, `store.ts` (`sanitizeArticle`, `sanitizeSnapshot`, `save`, `getLatest`), `api/feed/route.ts`, **`api/translate/route.ts`** (`fullMode` clamped to `<=180` chars unless cataloged `open_cc_by`/`public_record`; `MAX_FULL_LEN` aligned to `2400`), `tts.ts:extractStoryBody`, `useStoryTranslations.ts` (passes `sourceId`), and `FullCoverageView.tsx`.
- **Redirect & DNS Rebinding SSRF Security (`src/lib/fetcher.ts`):** `redirect: 'manual'`, `MAX_FEED_REDIRECTS = 2`, HTTPS + `ALLOWED_FEED_HOSTS`, streaming byte caps (`2 MB` RSS / `1.5 MB` TG), AND per-hop `dns/promises` `lookup()` rejecting loopback/RFC1918/link-local/CGNAT/ULA/multicast/mapped-IPv4 via exported `isPrivateIpAddress()`.
- **3 Redirect Fixes & `maxItems: 30`:** `how-we-made-it` → `https://www.howwemadeitinafrica.com/feed`, `fana-en` → `https://www.fanamc.com/english/feed/`, `condia` → `https://thecondia.com/feed/`; `openai-news`, `deepmind-blog`, `huggingface-blog`, `condia` capped at `30`.
- **Digest Zero-OK Fix (`src/app/api/digest/route.ts`):** Reports `0` (not `38`) when snapshot has 0 OK sources; unused `SOURCES` import removed.

---

## Redis Cache Migration Plan (Before Deploying Phase 0)

Do **not** deploy Phase 0 without running this non-destructive cache cutover:
1. Code is read-safe: `getLatest()`, `getHistory()`, and `save()` sanitize legacy `articles[]` and `stories[].articles[]` immediately on read/write (stripping disallowed `fullText`, capping allowed `fullText` at `2400`).
2. **Immediately after deploying Phase 0**, flush legacy derived keys so stale `fullText`, pre-`publisherGroup` `outletCount`, and `zena:ml:corpus` IDF tables rebuild cleanly:
   - `DEL zena:latest`
   - `DEL zena:history`
   - `DEL zena:ml:corpus`
   - `SCAN` + `DEL` `zena:tts:v1:*` (if any audio MP3s were synthesized from unlicensed `fullText`)
3. Trigger one fresh `POST /api/ingest` (authenticated with `CRON_SECRET`) and verify `GET /api/feed` returns `badArtFull=0` & `badStoryFull=0`.

---

## Explicitly Deferred (Do Not Mix Into Phase 0)

- **Track 2 (Production Hardening):** `H-8`–`H-11`, `M-4`–`M-12`, streaming XML parser replacing regex RSS parsing, bounded LRU on `httpCache`, `buildDigestSlotKey()` edition suffix, `ACTIVE_SOURCES` helper & hardcoded `32`/`38`/`13` string cleanup, dead legacy `src/components/*` cleanup, `lint` script in `package.json` + CI.
- **Legal / Compliance (`[needs legal/DPO review]`):** Source-by-source confirmation of `licenseStatus` assignments, external translation/TTS processor terms, and `zena:ml:corpus` indexing policy.
- **Track 3 (Customer Validation):** Horn Sitrep human-assisted pilot (`HORN_SITREP_PILOT_PACK.md`) — do not start a separate Horn Sitrep frontend or activate all 42 catalog entries before validating willingness to pay.
