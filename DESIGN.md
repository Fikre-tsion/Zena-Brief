---
version: "1.0"
name: zena-brief-addis-editorial-precision
description: "Warm Ethiopian cotton-bone paper, deep obsidian ink, restrained terracotta (#C84B31) and emerald (#0F6E66) dual semantic signals, pairing Plus Jakarta Sans UI with Newsreader editorial serif, Noto Sans Ethiopic, and tabular JetBrains Mono."

colors:
  paper: "#f8f7f4"
  card: "#ffffff"
  soft: "#eeece7"
  line: "#e6e2da"
  stroke: "#d4cfc5"
  ink: "#141311"
  body: "#33312d"
  mute: "#5e5b55"
  tab-muted: "#6b6760"
  signal: "#c84b31"
  signal-mark: "#e04f2b"
  link: "#a6361f"
  wash: "#faede9"
  selected: "#f3d2c8"
  green: "#0f6e66"
  mint: "#e6f2f0"
  gold: "#945100"
  cream: "#fff3da"
  dark-paper: "#111110"
  dark-card: "#181714"
  dark-soft: "#22201c"
  dark-dock: "#1b1a17"
  dark-line: "#282622"
  dark-stroke: "#3b3832"
  dark-ink: "#f4f2ec"
  dark-body: "#d8d5cc"
  dark-mute: "#aeaaa1"
  dark-tab-muted: "#9e9a91"
  dark-signal: "#e86b4a"
  dark-link: "#f48f73"
  dark-green: "#4ab8ac"

typography:
  ui-family: "Plus Jakarta Sans, Noto Sans Ethiopic, system-ui, sans-serif"
  display-family: "Newsreader, Noto Sans Ethiopic, Georgia, serif"
  mono-family: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
  ethiopic-leading: 1.56
  numeric-feature: "tabular-nums"

spacing:
  shell-max-mobile: "460px"
  shell-max-desktop-ask: "820px"
  page-gutter: "18px"
  card-padding: "16px"
  dock-clearance: "118px"

radii:
  card: "16px"
  chart-card: "18px"
  sheet: "24px"
  control-pill: "999px"
---

# Zena Brief — Design System (`DESIGN.md`)

> Canonical visual contract for Zena Brief (`ዜና ብሪፍ`). Every UI change across web, Telegram Mini App, charts, and pitch visuals must follow these tokens and restraint rules.

## 1. Visual Theme & Atmosphere

**Addis Editorial Precision.** Warm cotton-bone paper meets obsidian ink, hairline rules, and museum-grade restraint. UI chrome recedes so verified journalism, regulatory directives, and live financial figures carry the authority.

- Borrowed *structural discipline* (no cloned assets):
  - Quiet chrome and optical display tracking (editorial product minimalism)
  - Warm paper canvas + terracotta signal (humanist AI workspace)
  - Tabular numeric alignment and hairline financial tables (institutional fintech)
  - Warm obsidian dark elevation with crisp `1px` rims (precision software craft)

## 2. Color Palette & Verified WCAG AA Contrast

60 / 25 / 10 / 5 ratio: **60% paper**, **25% quiet surfaces**, **10% ink hierarchy**, **5% dual semantic signals**.

| Role | Light | On Light Surface | Dark | On Dark Surface |
| :--- | :--- | :--- | :--- | :--- |
| Canvas (`--paper`) | `#f8f7f4` | — | `#111110` | — |
| Card (`--card`) | `#ffffff` | — | `#181714` | — |
| Primary Ink (`--ink`) | `#141311` | `17.3:1` | `#f4f2ec` | `15.8:1` |
| Body (`--body`) | `#33312d` | `12.0:1` | `#d8d5cc` | `12.4:1` |
| Muted (`--mute`) | `#5e5b55` | `6.3:1` | `#aeaaa1` | `7.4:1` |
| Tab Muted (`--tab-muted`) | `#6b6760` | `5.2:1` | `#9e9a91` | `5.46:1` |
| Signal (`--signal`) | `#c84b31` | `#fff` text `4.66:1` | `#e86b4a` | `#141311` text `5.87:1` |
| Positive / Live (`--green`) | `#0f6e66` | `6.1:1` | `#4ab8ac` | `7.28:1` |
| Link (`--link`) | `#a6361f` | `6.2:1` | `#f48f73` | `7.52:1` |

## 3. Typography Rules

Four loaded Google Fonts only (never load `Inter` alongside `Plus Jakarta Sans`):

| Role | Family | Size / Line-Height | Weight | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Masthead & Tab Titles | `Newsreader` | `28–32px / 1.12` | `600–700` | `-0.025em` tracking; paired with `--signal` dot |
| Story Headlines | `Newsreader` | `20–24px / 1.2` | `600` | Editorial gravitas |
| UI, Body & Ask AI | `Plus Jakarta Sans` | `15–15.5px / 1.58` | `450–600` | Warm humanist clarity |
| Amharic (`:lang(am)`) | `Noto Sans Ethiopic` | `>= 13px / 1.56` | `400–700` | `letter-spacing: 0` (never squeeze Ge'ez) |
| Rates, Gaps & Timestamps | `JetBrains Mono` | `11–22px` | `600–800` | Always `font-variant-numeric: tabular-nums` |

## 4. Layout Principles & Spacing

- Mobile-first `460px` Telegram Mini App shell; Ask AI expands to `820px` reading rail on desktop (`>=1024px`).
- Outer gutter `16–18px`, card padding `16px`, minimum interactive hit area `44×44px` on primary icon triggers.
- `.zf-main` reserves `calc(118px + var(--zb-safe-bottom))` bottom clearance so list rows never slip behind the floating dock orb.
- **Hidden raw scrollbars:** `scrollbar-width: none` and `::-webkit-scrollbar { display: none }` on the shell, sheets, and horizontal rails while keeping scroll active.

## 5. Depth, Elevation & Borders

- Light mode: crisp `#ffffff` cards over `#f8f7f4` paper with `1px solid #e6e2da` and whisper shadow `0 1px 2px rgba(20,19,17,0.04), 0 6px 20px rgba(20,19,17,0.04)`.
- Dark mode: **warm obsidian** ladder (`#111110` → `#181714` → `#22201c`). Never mix cold blue-slate `#121417` into the warm obsidian shell.
- **Zero `color-mix()`** for Android 9–11 Telegram WebView safety.

## 6. Component Styling

- **Primary button (`.zf-primary-btn`):** `48px` height, `999px` radius, `--action` background, `#ffffff` ink (light) / `#141311` ink (dark).
- **Dark CTA (`.zf-dark-btn`):** `48px` height, `999px` radius, `--ink` background, `--paper` ink.
- **Pro card (`.zf-pro-glass-card`):** Restored soft pastel glass (`#f4f3eb` light / `#1c1d19` dark with lime/peach/lavender radial wash), `#dff491` Pro badge (`#344714` / `#d9f390` dark), and crisp floating `#fff` / `#f4f2ec` CTA pill per owner preference.
- **Avatar PRO badge:** Solid `#141311` ink pill with warm gold `#f0b65a` text; halo uses terracotta → gold → espresso conic gradient.
- **Charts (`.zf-dv-card`):** Action title states the takeaway, unit/period subtitle, `Actual | Scenarios | Data` (or `Spreads | Savings | Data`, `Gap | Pace | Data`) segmented toggle, luminous `--dv-coral-vivid` / `--dv-pos-vivid` spline, auto-annotated `High`/`Low` callouts, and 3-column summary ledger.

## 7. Do's & Don'ts

- **Do** keep one unmistakable warm palette across all 5 tabs (`For You`, `News`, `Markets`, `Ask AI`, `More`).
- **Do** encode regulatory/chart status using **shape + label + luminance**, never hue alone.
- **Do** include `font-variant-numeric: tabular-nums` on every price, spread, capital figure, and timestamp.
- **Don't** add rainbow Gemini/AI gradients, purple/indigo glows (`#4285f4`, `#9b72cb`, `#7c3aed`, `#d93870`, `#4b6ee8`), or neon lime badges.
- **Don't** show raw developer latency (`3814ms`), preemptive paywall banners on empty screens, or thick OS scrollbars.
- **Don't** repeat `"Zena"` text labels above every chat response (app icon alone is sufficient).

## 8. Responsive & Accessibility Behavior

- Verify zero horizontal overflow at `360px`, `390px`, `412px`, and `1280px`.
- Respect `prefers-reduced-motion: reduce` on all halos, sheens, and transitions.
- Every icon-only button carries a descriptive `aria-label`.

## 9. Agent Prompt Guide

Before modifying any UI component, read `DESIGN.md` and inherit CSS variables from `src/app/zena-figma.css`. Do not hardcode hex values for theme surfaces or text in TSX, do not introduce `color-mix()`, and verify both Light and Dark themes.
