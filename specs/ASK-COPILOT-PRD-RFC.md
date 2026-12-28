# PRD & RFC: Zena FX Copilot (Specialized Capability)

- **Status:** STAGE 1 APPROVED (Revised v2 — Ready for Stage 2 Implementation)
- **Owner:** Team Qene Tech
- **Branch:** `feat/adaptive-feed-and-receipts` (PR review before `main`)
- **Positioning:** Preserves the broader **Zena Brief Ask AI** news assistant across all 38 feeds. **FX Copilot** is a specialized, opt-in mode/command experience inside `Ask AI` — prioritizing evidence-backed financial explanations over raw rate dumps.
- **Target Hypothesis:** Ethiopian diaspora remitters/investors are the initial consumer hypothesis `[needs discovery]`; professional desks and institutions are prepared via transparent citations and B2B pilot readiness without prematurely splitting into separate products.

## 1. Regulatory Source Integrity (Verified Status Registry)

Every regulatory record in `src/lib/regulatory-refs.ts` MUST expose `code`, `status`, `article`, `effectiveDate`, `publicationDate`, `verificationStatus`, and primary `url` — distinguishing **active**, **amended**, **repealed**, and **proposed_draft** provisions:

| Instrument | Status | Effective / Issued | Article / Legal Basis | Verification Status | Current Position Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`SBB/27/2001`** | `repealed` | Replaced `2025-11-10` | Replaced by `SBB/96/2025` | `secondary_verified` | Former FX exposure cap — no longer active. |
| **`SBB/96/2025`** | `active` | Effective `2025-11-10` | **Art. 5(5.1)** (±18% Tier-1 cap); **Art. 8 & 12** (penalties) | `nbe_snippet_verified` `[full PDF check pending]` | Consolidated daily net open FX ≤ ±18% of Tier-1 capital; uncorrected breach after next business day → 10% annualized interest penalty; 10,000 ETB/day late report, 50,000 ETB misreporting. |
| **`SBB/95/2025`** | `active` | Phased through 2026 | Basel II/III RWA framework `[sub-articles pending PDF check]` | `secondary_verified` | Risk-based CET1 / Tier 1 / Total Capital ratios (7% / 9% / 11% summary targets). **Separate from** the draft 15B ETB paid-up floor. |
| **15B ETB Capital Proposal** | `proposed_draft` | Draft (target `2032-06-30` if enacted) | Draft minimum paid-up capital directive | `secondary_verified` | **NOT an effective universal requirement.** Current active floor remains **5B ETB**; draft proposes phased 7.5B/10B/12.5B/15B (2029–2032) for existing banks and 15B upfront for new/foreign entrants. |
| **`FXD/01/2024`** | `amended` | Amended by `03/2025`, `04/2026`, `05/2026` | Overarching FX framework | `secondary_verified` | Base directive — always read alongside subsequent amendments. |
| **`FXD/04/2026`** | `active` (amended by `05/2026`) | Effective `2026-02-12` | Proc. `1359/2025` Art. 6(2),(17), 39 `[sub-articles pending PDF check]` | `secondary_verified` | 100% indefinite FX retention for service exporters; forward FX hedging contracts; bank-delegated profit/dividend remittances and external loans. |
| **`FXD/05/2026`** | `active` | Issued `2026-05-25` | Amends `FXD/01/2024` / `FXD/04/2026` `[sub-articles pending PDF check]` | `nbe_snippet_verified` | Transfers **LC on acceptance** & **CAD on acceptance** approvals for FX/retention account holders to commercial banks; allows CAD shipment initiation without prior approval; mandates **annualized, pro-rata LC fees**. |

**Conflict Rule:** When asked about FX rules, trade finance, or `FXD/01/2024`/`FXD/04/2026`, Copilot automatically cites **`FXD/05/2026`** as the latest amendment and explicitly surfaces repealed/draft status badges so obsolete or proposed rules are never misstated as active law.

## 2. Unit Economics (Recalculated, No Unlimited Claims)

- **Pricing (Experimental):**
  - **Free:** **3 AI narrative turns/day**. Deterministic tools (`/fx`, `/compare`, `/calc`) stay available under fair-use abuse throttling.
  - **Pro (`199 ETB/mo` via Chapa v2):** **Hard cap of 150 AI narrative turns/mo** (`proQuotaMonth` tracked client-side in MVP, moving to Upstash Redis + verified Telegram ID in production). **No "unlimited AI" claims** anywhere in UI/copy.
  - **Enterprise (`9,999 ETB/mo`):** Custom B2B team quote; margin **unverified** until pilot usage data exists `[needs pilot billing data]`.
- **Published Cost Inputs (verified Dec 2026):**
  - FX conversion baseline: **`162 ETB / USD`** (live mid-range benchmark).
  - Chapa domestic merchant fee: **`2.5%`** per transaction (`4.98 ETB` / `$0.031` on `199 ETB`; merchant VAT contract `[needs verification]`). Net before revenue VAT = **`$1.198 / mo`**.
  - Gemini **`gemini-3.5-flash-lite`** published pricing: **`$0.30 / 1M` input**, **`$2.50 / 1M` output** (Amharic expands ~2–3× tokens/word vs. English).
- **150-Turn Pro Gross Margin Scenarios (with `$0.08/user/mo` shared infra at 500 Pro users — unverified projection):**

| Scenario | Avg Input / Output | Retry Mult. | AI COGS (150 turns) | Infra Share | GM (pre-VAT) | GM (if 15% VAT in 199 ETB) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Lean EN | `2,500 / 450` tok | `1.00×` | `$0.281` | `$0.080` | `68.1%` *(proj.)* | `54.8%` *(proj.)* |
| Blended EN/AM | `4,500 / 650` tok | `1.10×` | `$0.491` | `$0.080` | `51.0%` *(proj.)* | `35.1%` *(proj.)* |
| Heavy AM worst case | `8,000 / 900` tok | `1.20×` | `$0.837` | `$0.080` | `22.9%` *(proj.)* | `9.7%` *(proj.)* |

*Note:* Previously quoted `53%` and `91%` figures are **unverified projections** and must NOT be presented as actual margins. Worst-case daily-active Free user (`90` turns/mo × `$0.00327`) ≈ `$0.29/mo` COGS, mitigated by local `~3 ms` abstention and zero-LLM deterministic slash commands.

## 3. UX, Interaction & Disclaimers

1. **Modes:** `brief` is the default explanation mode for general queries. **`/compare` auto-selects `quant`**; **`/directive` auto-selects `diagram`**. Users can manually override mode at any time (1-tap re-explain chips).
2. **History:** **Session-only** conversation context (React state, last 4 turns capped `<=280` chars/turn — not persisted to `localStorage` or cloud).
3. **Bilingual Disclaimers:** Every FX calculation, regulatory explanation, copied brief, and exported PNG includes a concise EN/አማ non-advisory disclaimer (`Informational only — not financial, FX, or legal advice. Verify current terms with NBE/your bank.`).
4. **Voice Priority:** Before investing in expensive paid voice infrastructure, prioritize response responsiveness, **stream/interruption support** (`AbortController` cancel on Ask + Audio pause/stop), and accurate Amharic pronunciation (`normalizeForBroadcastSpeech()` already shipped).
5. **Visuals & Copy:** Pure React/flex/SVG `CopilotVisual[]` (`line_chart`, `bar_chart`, `kpi_strip`, `flow_diagram`, `table`) + 2× `<canvas>` PNG export; collapsible `ExecutionTrace` pill showing sources, tools, regulatory conflicts/status, guardrail ms, and zero-LLM state.

## 4. Engineering Quality, Security & Rollback

- **Deterministic Math Outside LLM:** `calc_fx` handles conversions, bank spreads, `SBB/96/2025` `±18%` exposure check + `10%` annualized penalty, and `FXD/04`+`05/2026` checklist in pure TypeScript. Zero `NaN`/`Infinity` emission.
- **Evidence Grounding:** `validateCopilotVisuals()` strips HTML/SVG/Mermaid, `<`, `>`, URLs, and unknown keys, verifying numeric points against tool outputs (`±0.01` or `±0.1%`). Ungrounded visuals are dropped and counted in `droppedVisuals`.
- **Rate Limiting Review (Telegram Shared NAT):** IP-only limiting (`15 req/60s`) can falsely throttle offices, universities, or mobile CGNAT carriers sharing one IP behind Telegram WebViews. Stage 2 uses a **composite client bucket key** (`session/anon-token` + higher IP ceiling `45 req/60s/IP` with per-client `15 req/60s`) in `api/ask` — documenting that full spoofing resistance requires verified Telegram `initData` HMAC in production.
- **Feature Flag & Rollback:** `COPILOT_V2=0` disables specialized slash/visual routing immediately and falls back to baseline grounded Ask AI (`/api/ask`).
- **Required Test Matrix:** Regulatory version conflicts (`SBB/27/2001` vs `SBB/96/2025`, `FXD/04/2026` vs `FXD/05/2026`, `15B` draft vs `5B` floor), stale FX rates (`>24h`), missing bank data (`CBE`/`BoA` absent), unsupported numeric claims dropped, malicious inputs (`<script>`, prompt injection, URLs, oversized history), provider failures (`429`/timeout/missing key), and calculation accuracy.

## 5. Five Vertical Slices & Acceptance Criteria

| Slice | Deliverables | Acceptance Criteria |
| :--- | :--- | :--- |
| **1. Regulatory Registry & Deterministic Tools** | `regulatory-refs.ts` (v2 metadata + `FXD/05/2026`, `SBB/27/2001`, `15B` draft), `markets-service.ts`, `copilot-tools.ts` | Status/article/date/verification exposed on every ref; `calc_fx` matches exact spread & `SBB/96/2025` penalty math; stale (`>24h`) and missing-bank gaps labeled. |
| **2. Declarative Schema & Grounding Guard** | `copilot-schema.ts` | Slash parser auto-maps `/compare→quant`, `/directive→diagram`, default `brief`; strips XSS/URLs/Mermaid; drops fake numbers and increments `droppedVisuals`. |
| **3. Hardened `/api/ask` Copilot Route** | `src/app/api/ask/route.ts` | Preserves general Zena Brief Ask AI; zero-LLM slash execution; composite NAT-friendly rate limit; 4-turn session bound; bilingual disclaimer; `COPILOT_V2=0` rollback. |
| **4. Pure React Visual Renderer & 2× PNG** | `CopilotVisualRenderer.tsx`, `copilot-canvas.ts` | All 5 declarative visuals render cleanly on `390×844` with inner scroll only; PNG includes source + disclaimer. |
| **5. Specialized FX Copilot UI** | `AskNewsFigmaView.tsx`, `zena-figma.css`, quota sync (`page.tsx`) | Mode chips + manual override, slash tray, `ExecutionTrace` pill, `AbortController` cancel, regulatory status pills, **150/mo Pro / 3/day Free** copy (no "unlimited"), mobile Playwright QA + `tests/copilot-*.test.ts` green. |
