# Outside-User Real Phone Test & Video Guide — Zena Brief

**Goal:** Complete **Item #4** from the organizer review before **Checkpoint 4 (14:00 EAT)** and feed your real findings straight into the **2-minute no-slides demo video (due 20:00 EAT)**.

> **Important reminder from Kidus:** Submit a **NEW form** for Checkpoint 4 — editing the Checkpoint 3 response does **not** count as a new checkpoint submission.

---

## 1. Real Phone Test Protocol (10 Minutes, 2–3 Non-Team Readers)

Ask 2–3 people outside Team Qene Tech to open **`https://t.me/ZenaBriefBot/app`** (and once in Chrome/Safari: **`https://zena-brief.vercel.app`**) on **their own phones over Ethiopian mobile data** (Ethio Telecom / Safaricom). Do **not** guide their fingers — just watch and note where they hesitate.

| # | Task to give tester | What to observe & time |
|---|---|---|
| 1 | Open `https://zena-brief.vercel.app` in Chrome/Safari first, then open `https://t.me/ZenaBriefBot/app` in Telegram | Did the Welcome page appear right away (no blank screen)? Could they spot the **Open in Telegram** button? Cold-open seconds? |
| 2 | Tap **Get Started →**, pick 2–3 topic pills, tap **Ready →** | Did the pills feel clean and fast on their phone width? Any clipping or cramped text? |
| 3 | Read the lead story, open **Full Coverage**, and toggle **`EN ↔ አማ`** | Is the Amharic readable and accurate? Did the headline match the real publisher image? Any weird literal translation? |
| 4 | Open **Ask Zena**: ask one real Ethiopia/NBE/banking question, then ask **`"Who won the NBA game last night?"`** | Did the first question return clickable `[1]` citations? Did the NBA question reply **`"Not covered in recent collected stories."`**? |

### Copy-Paste Results Log (Paste Real Notes into `AI_LOG.md` & `SUBMISSION_PACK.md`)

```text
Tester 1: [Name/role, phone model, Android/iOS Telegram version, Ethio Telecom / Safaricom 3G/4G]
- Cold open time (browser / Telegram): [__ s / __ s]
- Completed tasks 1–4 without help?: [Yes / No — where they paused]
- Issue spotted: [exact wording or screenshot]
- Fix shipped: [commit SHA or note]

Tester 2: [...]
```

---

## 2. Two-Minute No-Slides Demo Video Shot List (Target: 1:50–1:58)

Record a real phone screen (no slides, natural voiceover):

1. **0:00–0:15 (Browser + Telegram):** Show `zena-brief.vercel.app` loading instantly with **Open in Telegram** button → launch `@ZenaBriefBot/app` inside Telegram.
2. **0:15–0:35 (Welcome → Capsule Pills → Feed):** Tap **Get Started →** pick 2 compact topic pills → land on live **For You** feed with real publisher logos, photos, and NBE/ECMA/ESX badges.
3. **0:35–0:55 (Deduplication & Bilingual Toggle):** Open a multi-source story → show **Sources & Confidence** + uncut **Full Report** → toggle **`EN ↔ አማ`**.
4. **0:55–1:25 (Ask Zena + Refusal Test):** Ask one live Ethiopian banking/NBE question and tap **`[1]`** to open the publisher link. Then ask **`"Who won the NBA game last night?"`** → show **`"Not covered in recent collected stories."`** (`0` citations).
5. **1:25–1:48 (Sandbox Plans + Real Test Lesson):** Open **Briefing plans** → clearly state **sandbox checkout (0 ETB charged today)**, explain why **Pro (200 ETB/mo)** is for analysts/founders/diaspora and **Enterprise (8,000–15,000 ETB/mo)** is for banks/fintechs/NGOs. Share **one real thing your outside phone test caught and fixed**.
6. **1:48–1:58 (Close):** Show live `t.me/ZenaBriefBot/app` and `zena-brief.vercel.app`.
