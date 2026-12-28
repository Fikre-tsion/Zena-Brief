# Source Universe Live Probe Report

**Probed:** 2026-12-28 (plain Node `fetch`, no `cache: 'no-store'`, `AbortSignal.timeout(7500)`, exact `parseRss` / `parseTelegram` parsers from `src/lib/fetcher.ts`).
**Total endpoints probed:** 81 (13 existing core + 49 batch-1 candidates + 19 batch-2 candidates).
**Promoted registry size:** **38** verified public HTTPS sources (**32 active by default** in `fetchAll()`, **6 opt-in** niche/deep verticals).

## Registry Summary

| Tier | Count | Poll Cadence | Breakdown |
| :--- | ---: | :--- | :--- |
| `core` | 13 | 10 min | 1 tech (`shega`), 2 business, 3 regulators (NBE/ECMA/ESX), 7 general |
| `extended` | 8 | 20 min | 4 business, 3 general, 1 horn |
| `vertical` | 17 | 30 min | **13 tech/AI/startups/dev** (11 default-on, 2 opt-in) + 1 public_services + 2 health + 1 sports (all 4 opt-in) |
| **Total** | **38** | — | **14 total `tech` vertical sources** (`shega` core + 13 vertical) |

Vertical totals: `tech`: 14, `general`: 10, `business`: 6, `regulators`: 3, `horn`: 1, `public_services`: 1, `health`: 2, `sports`: 1.

## Key Quality & Security Catches

1. **Scam/impersonator rejected:** `https://t.me/s/safaricomethiopia` contains fake giveaway bait ("1000 ዶላር በነፃ ቶሎ ውሰዱ" / claim $1,000 free now) and a job notice — **REJECTED**.
2. **Duplicate RSS theme trap caught:** Africanews ignores `?themes=business` and `?themes=sci-tech`, returning the exact same general feed (Mozambique lead story). Promoted once as `africanews`.
3. **Duplicate Telegram cross-post caught:** `telebirr` repeats the same remittance/SIM promo posts as `ethio_telecom`; rejected `telebirr` and kept `ethio-telecom` opt-in (`defaultEnabled: false`) so promos never crowd the default newsroom feed or trigger the `+20` official bonus by default.
4. **Mislabeled handle caught:** `EMA_Ethiopia` is the **Ethiopian Medical Association** (award/abstract notices), not the Ethiopian Meteorology Institute. Held/deferred.
5. **Abandoned/stub/job-spam filtered:** `voaamharic` (2022-04), `AddisZeybe` (2023-10), `ethiopia_tech` (2021-11), `chapapayment` ("Channel created"), `gebeyainc` ("Channel created"), `birrmetrics` TG (username-for-sale ad), `freelance_ethio` / `Ethiojobs2000` (pure job boards), `ethiopian-monitor` (>90d stale), and `addis-maleda` (~60d stale).

## Core 13 Live Check (Untouched)

| ID | Type | URL | HTTP | Latency | Items | Latest | Notes |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| `shega` | rss | `https://shega.co/rss` | 200 | 1286ms | 20 | 2026-12-27 | Existing verified core source (`tier: core`, untouched) |
| `addis-standard` | telegram | `https://t.me/s/AddisstandardEng` | 200 | 445ms | 20 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `addis-standard-am` | telegram | `https://t.me/s/AddisstandardAmh` | 200 | 477ms | 20 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `reporter` | telegram | `https://t.me/s/thereporterethiopia` | 200 | 415ms | 18 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `capital` | rss | `https://capitalethiopia.com/feed/` | 200 | 1012ms | 4 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `addis-fortune` | rss | `https://addisfortune.news/feed` | 200 | 1240ms | 12 | 2026-12-27 | Existing verified core source (`tier: core`, untouched) |
| `tikvah` | telegram | `https://t.me/s/tikvahethiopia` | 200 | 423ms | 9 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `ena` | telegram | `https://t.me/s/EthiopianNewsA` | 200 | 280ms | 2 | 2026-12-27 | Kept untouched (`tier: core`); only 2 non-forwarded parseable items on probe page (live 200 OK) |
| `fana` | telegram | `https://t.me/s/fanatelevision` | 200 | 460ms | 20 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `ebc` | telegram | `https://t.me/s/EBCNEWSNOW` | 200 | 373ms | 14 | 2026-12-28 | Existing verified core source (`tier: core`, untouched) |
| `nbe` | telegram | `https://t.me/s/nbethiopia` | 200 | 380ms | 13 | 2026-12-22 | Existing verified core source (`tier: core`, untouched) |
| `ecma` | rss | `https://ecma.gov.et/feed/` | 200 | 2043ms | 10 | 2026-12-07 | Existing verified core source (`tier: core`, untouched) |
| `esx` | rss | `https://esx.et/feed/` | 200 | 2476ms | 8 | 2026-12-22 | Existing verified core source (`tier: core`, untouched) |

## Batch 1 Candidates (Original 17 + Extra Tech/Africa — 49 Endpoints)

| ID | Type | URL | HTTP | Latency | Items | Latest | Sample Title | Verdict | Reason |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- | :--- | :--- |
| `voa-amharic-api` | rss | `https://amharic.voanews.com/api/z-pqo_epvqo` | 200 | 1261ms | 0 | — |  | **REJECT** | HTTP 200 but returns 11-byte text/plain, not RSS/Atom XML |
| `voa-amharic-rss` | rss | `https://amharic.voanews.com/rss` | 200 | 1325ms | 0 | — |  | **REJECT** | HTTP 200 but returns 11-byte text/plain, not RSS/Atom XML |
| `voa-amharic-tg` | telegram | `https://t.me/s/voaamharic` | 200 | 1134ms | 17 | 2022-04-01 | የአማራ ክልል እስልምና ጉዳዮች ከፍተኛ ምክር ቤት የሮመዳን መልእክት | **REJECT** | Abandoned (>4.7 yr stale; latest post 2022-04-01) |
| `ethiopia-insight` | rss | `https://www.ethiopia-insight.com/feed/` | 429 | 1318ms | 0 | — |  | **REJECT** | Bot-captcha redirect + HTTP 429 |
| `new-business-ethiopia` | rss | `https://newbusinessethiopia.com/feed/` | 200 | 1377ms | 14 | 2026-12-21 | Africa’s Investment Outlook Improves, But Risks Persist – Report | **PROMOTED (extended)** | Fresh Ethiopian/African business RSS |
| `birrmetrics-rss` | rss | `https://birrmetrics.com/feed/` | 200 | 1393ms | 10 | 2026-12-28 | Nestlé Withdraws Ethiopian Coffee Capsules From UK, Japan and Australia | **PROMOTED (extended)** | Fresh Ethiopian finance/business RSS |
| `birrmetrics-tg` | telegram | `https://t.me/s/birrmetrics` | 200 | 283ms | 2 | 2023-12-09 | Contact us at @ContactMikeBot, If you want to buy this username. | **REJECT** | Username-for-sale stub (`@ContactMikeBot`), <3 items |
| `borkena` | rss | `https://borkena.com/feed/` | 200 | 3064ms | 0 | — |  | **REJECT** | Redirects to HTML homepage instead of RSS XML |
| `borkena-am` | rss | `https://amharic.borkena.com/feed/` | 200 | 2535ms | 10 | 2026-12-28 | የኢትዮጵያና ሱዳን ድንበር ይዞታ፤ ታሪካዊ ምልከታ | **PROMOTED (extended)** | Fresh Amharic news RSS |
| `wazema-rss` | rss | `https://wazemaradio.com/feed/` | 200 | 1830ms | 10 | 2026-12-25 | በኢትዮጵያ እና ሱዳን መተማ-ገላባት ድንበር ግጭት ተቀሰቀሰ | **PROMOTED (extended)** | Fresh Amharic news RSS |
| `wazema-tg` | telegram | `https://t.me/s/wazemaradio` | 200 | 445ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview (no public web view) |
| `walta-rss` | rss | `https://waltainfo.com/feed/` | 200 | 2037ms | 0 | — |  | **REJECT** | Empty RSS body (0 parsed items) |
| `walta-tv-tg` | telegram | `https://t.me/s/walta_tv` | 200 | 641ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `walta-media-tg` | telegram | `https://t.me/s/waltamedia` | 200 | 576ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `addis-zeybe-tg` | telegram | `https://t.me/s/AddisZeybe` | 200 | 590ms | 18 | 2023-10-02 | በኦሮሚያ እና ሶማሊ የክልል ፀጥታ ኃይሎች መካከል በተደረገ ተኩስ ልውውጥ ስድስት ሰዎች ተገድለዋል ተባለ | **REJECT** | Abandoned (>3 yr stale; latest post 2023-10-02) |
| `addis-zeybe-rss` | rss | `https://addiszeybe.com/feed/` | 404 | 1103ms | 0 | — |  | **REJECT** | HTTP 404 |
| `ethio-telecom` | telegram | `https://t.me/s/ethio_telecom` | 200 | 537ms | 8 | 2026-12-28 | ከባሕርማዶ በቴሌብር ሬሚት እንዲሁም በአጋሮቻችን ከወዳጅ ዘመድ የተላከልዎን ዓለም አቀፍ ሐዋላ በቴሌብር ሲቀበሉ ም | **PROMOTED (vertical, opt-in)** | Official state telecom; `defaultEnabled: false` (marketing/promo mix) |
| `telebirr` | telegram | `https://t.me/s/telebirr` | 200 | 283ms | 7 | 2026-12-28 | ከባሕርማዶ በቴሌብር ሬሚት እንዲሁም በአጋሮቻችን ከወዳጅ ዘመድ የተላከልዎን ዓለም አቀፍ ሐዋላ በቴሌብር ሲቀበሉ ም | **REJECT** | Near-100% duplicate cross-post of `ethio_telecom` promos |
| `ics-ethiopia` | telegram | `https://t.me/s/ICS_Ethiopia` | 200 | 493ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `tikvah-sport` | telegram | `https://t.me/s/tikvahethsport` | 200 | 316ms | 19 | 2026-12-28 | ሮናልዶ የምንግዜም ታላቅ ተጨዋች ተባለ ! | **PROMOTED (vertical, opt-in)** | Active Amharic sports channel (`defaultEnabled: false`) |
| `zetena-dekika-sport` | telegram | `https://t.me/s/Zetena_Dekika_Sport` | 200 | 346ms | 18 | 2026-12-28 | የ 2026ቱ የግሎብ ስኮር ሽልማት አሸናፊዎች በሙሉ በአንድ መድረክ ላይ ! | **HELD (deferred)** | Live & fresh, deferred to keep sports lean (`tikvah-sport` promoted) |
| `ephi` | telegram | `https://t.me/s/EthPHI` | 200 | 316ms | 5 | 2026-12-28 | የኢትዮጵያ የሕብረተሰብ ጤና ኢንስቲትዩት ከተለያዩ የአሜሪካ ዩኒቨርሲቲዎች የተውጣጡ የሁለተኛ ትውልድ የኢትዮጵያ ዲ | **PROMOTED (vertical, opt-in)** | Official Ethiopian Public Health Institute (`defaultEnabled: false`) |
| `ema` | telegram | `https://t.me/s/EMA_Ethiopia` | 200 | 444ms | 19 | 2026-12-21 | 2027 EMA MERIT AWARD NOMINATIONS ARE OPEN! | **HELD (deferred)** | Misidentified handle: actually Ethiopian Medical Association (award/abstract notices), not Meteorology Institute |
| `spmmc` | telegram | `https://t.me/s/SPMMC` | 200 | 275ms | 4 | 2026-12-28 | The SPHMMC Cardiac Division, led by Dr. Abdu and Dr. Seifu | **PROMOTED (vertical, opt-in)** | Official St. Paul's Hospital Millennium Medical College (`defaultEnabled: false`) |
| `freelance-ethio` | telegram | `https://t.me/s/freelance_ethio` | 200 | 249ms | 20 | 2026-12-28 | Job Title: Medical Manger | **REJECT** | Pure job-listing feed (not news) |
| `ethiojobs` | telegram | `https://t.me/s/Ethiojobs2000` | 200 | 463ms | 13 | 2026-12-28 | ሌሎች የስራ ማስታዎቂያዎችን ለማየት ከስር ያሉትን ሊንኮች በመጫን በየቀኑ የሚወጡ ስራዎችን በስልክዎ ወይም በኮምፒ | **REJECT** | Pure job-listing spam / link promos (not news) |
| `techcabal` | rss | `https://techcabal.com/feed/` | 200 | 609ms | 10 | 2026-12-28 | Nigeria’s data centres form coalition before January 1 CBN deadline | **PROMOTED (vertical, tech)** | Fresh African tech & fintech RSS (`defaultEnabled: true`) |
| `techpoint-africa` | rss | `https://techpoint.africa/feed/` | 403 | 722ms | 0 | — |  | **REJECT** | HTTP 403 |
| `disrupt-africa` | rss | `https://disruptafrica.com/feed/` | 200 | 1111ms | 10 | 2026-12-28 | Borrowed growth: inside Africa’s startup debt boom | **PROMOTED (vertical, tech)** | Fresh African startups & VC RSS (`defaultEnabled: true`) |
| `weetracker` | rss | `https://weetracker.com/feed/` | 200 | 2294ms | 8 | 2026-12-22 | Nigerian-Born Fintech Infra Startup Blaaiz Acquires Toronto-Based Knit | **PROMOTED (vertical, tech)** | Fresh African tech/startup RSS (`defaultEnabled: true`) |
| `tech-in-africa` | rss | `https://techinafrica.com/feed/` | 200 | 2959ms | 10 | 2026-12-23 | Ledig Raises Pre-Seed Round to Bring Currency Hedging Onchain | **PROMOTED (vertical, tech)** | Fresh African fintech/startup RSS; canonicalized to `www.techinafrica.com/feed/` |
| `rest-of-world` | rss | `https://restofworld.org/feed/latest/` | 200 | 1481ms | 12 | 2026-12-28 | China’s AI data center boom is drawing in non-tech companies — and debt | **PROMOTED (vertical, tech)** | Fresh emerging-market tech & AI RSS (`defaultEnabled: true`) |
| `techcrunch-ai` | rss | `https://techcrunch.com/category/artificial-intelligence/feed/` | 200 | 703ms | 20 | 2026-12-27 | Trump warns Republicans that chip export bill would make attack on Taiwa | **PROMOTED (vertical, tech)** | Fresh global AI RSS (`defaultEnabled: true`) |
| `techcrunch-startups` | rss | `https://techcrunch.com/category/startups/feed/` | 200 | 450ms | 20 | 2026-12-28 | The 16 top e-commerce, retail, marketing, advertising, entertainment, an | **PROMOTED (vertical, tech)** | Fresh global startups RSS (`defaultEnabled: true`) |
| `verge-ai` | rss | `https://www.theverge.com/rss/ai-artificial-intelligence/index.xml` | ERR | 28ms | 0 | — |  | **REJECT** | Connection refused (`ECONNREFUSED`) |
| `huggingface-blog` | rss | `https://huggingface.co/blog/feed.xml` | 200 | 657ms | 20 | 2026-12-21 | Up to 4.5x faster LFM3 on laptops and phones with DFlash2 drafters | **PROMOTED (vertical, tech, opt-in)** | Fresh open-source AI/ML engineering RSS (`defaultEnabled: false`) |
| `mint-ethiopia` | telegram | `https://t.me/s/MInT_Ethiopia` | 200 | 294ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `eaii-tg` | telegram | `https://t.me/s/EthiopianArtificialIntelligence` | 200 | 338ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `eai-gov` | telegram | `https://t.me/s/eaigov` | 200 | 317ms | 0 | — |  | **REJECT** | Redirected off `/s/` preview |
| `chapa-payment` | telegram | `https://t.me/s/chapapayment` | 200 | 208ms | 1 | 2024-04-23 | Channel created | **REJECT** | Empty stub ("Channel created", 1 item from 2024-04-23) |
| `gebeya-inc` | telegram | `https://t.me/s/gebeyainc` | 200 | 220ms | 1 | 2025-10-20 | Channel created | **REJECT** | Empty stub ("Channel created", 1 item from 2025-10-20) |
| `gdg-addis` | telegram | `https://t.me/s/gdgaddis` | 200 | 283ms | 19 | 2026-12-25 | TELEGRAM CREATIVE AWARDS \| DevFest Addis ’26 | **PROMOTED (vertical, tech)** | Active Ethiopian dev/tech community TG (`defaultEnabled: true`) |
| `ethiopia-tech` | telegram | `https://t.me/s/ethiopia_tech` | 200 | 481ms | 2 | 2021-11-05 | Channel le channel mastewawk ymetfelgu | **REJECT** | Dead promo stub (2 items, latest 2021-11-05) |
| `safaricom-ethiopia` | telegram | `https://t.me/s/safaricomethiopia` | 200 | 4637ms | 20 | 2026-10-12 | የስራ ቅጥር ማስታወቂያ | **REJECT (SECURITY)** | Impersonator/scam bait ("$1000 free claim now" posts + job notice); NOT official Safaricom |
| `national-id-et` | telegram | `https://t.me/s/NationalID_Ethiopia` | 200 | 297ms | 2 | 2025-07-10 | ፋይዳ ዲጂታል መታወቂያና ኢኮኖሚያዊ ፋይዳው | **REJECT** | Too few items (2 < 3) and stale (2025-07-10) |
| `africanews-biz` | rss | `https://www.africanews.com/feed/rss?themes=business` | 200 | 1117ms | 20 | 2026-12-28 | Deadly attacks in northern Mozambique leave dozens killed and thousands | **REJECT (DUPLICATE)** | Server ignores `?themes=business` and returns general feed |
| `africanews-scitech` | rss | `https://www.africanews.com/feed/rss?themes=sci-tech` | 200 | 971ms | 20 | 2026-12-28 | Deadly attacks in northern Mozambique leave dozens killed and thousands | **REJECT (DUPLICATE)** | Server ignores `?themes=sci-tech` and returns general feed |
| `further-africa` | rss | `https://furtherafrica.com/feed/` | 200 | 1164ms | 10 | 2026-12-28 | Nigeria gas licences open 25-year distribution bids | **PROMOTED (extended)** | Fresh African business/investment RSS |
| `daba-finance` | rss | `https://dabafinance.com/feed/` | 404 | 1617ms | 0 | — |  | **REJECT** | HTTP 404 (redirected to `/en/feed`) |

## Batch 2 Extra Candidates (Ethiopia + Africa + AI/Dev — 19 Endpoints)

| ID | Type | URL | HTTP | Latency | Items | Latest | Sample Title | Verdict | Reason |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- | :--- | :--- |
| `ethiopian-monitor` | rss | `https://ethiopianmonitor.com/feed/` | 200 | 1282ms | 10 | 2026-09-25 | Sudan 1-0 Ethiopia: The Walias Start AFCON 2027 Qualifying Campaign with | **REJECT** | Stale (>90 days; latest post 2026-09-25) |
| `addis-maleda` | rss | `https://addismaleda.com/feed/` | 200 | 1086ms | 10 | 2026-10-30 | ዓለም አቀፉን የክፍያ ገበያ ለመቀየር የተዘጋጀውን ፈጠራ የታከለበት አዲስ መድረክ ኤ ሰቨን ኢንተርናሽናልን (A7 | **REJECT** | Stale (~60 days; latest post 2026-10-30, promotional top item) |
| `fana-en` | rss | `https://www.fanabc.com/english/feed/` | 200 | 3193ms | 10 | 2026-12-28 | While Iago Manipulates, Ethiopia Stands for Sudan: The Contrast Between | **PROMOTED (extended)** | Fresh English RSS complementing Amharic `fana` TG |
| `tech-review-et` | rss | `https://techreviewethiopia.com/feed/` | ERR | 372ms | 0 | — |  | **REJECT** | DNS failure (`ENOTFOUND`) |
| `africabusiness-et` | rss | `https://african.business/feed/` | 403 | 1189ms | 0 | — |  | **REJECT** | HTTP 403 |
| `the-africa-report` | rss | `https://www.theafricareport.com/feed/` | ERR | 7508ms | 0 | — |  | **REJECT** | Timed out (>7500ms) |
| `howwemadeit` | rss | `https://www.howwemadeitinafrica.com/feed/` | 200 | 1642ms | 20 | 2026-12-26 | Togolese entrepreneur expands from handmade shoes to military boots | **PROMOTED (extended)** | Fresh pan-African entrepreneurship/business RSS |
| `techmoran` | rss | `https://techmoran.com/feed/` | 200 | 1929ms | 15 | 2026-12-23 | Choosing the Right Monitor for Work and Home | **HELD (deferred)** | Live & fresh, gadget-heavy lead sample ("Choosing the Right Monitor...") |
| `it-news-africa` | rss | `https://www.itnewsafrica.com/feed/` | 200 | 3813ms | 0 | — |  | **REJECT** | Returned HTML instead of RSS/Atom XML |
| `benjamin-dada` | rss | `https://www.benjamindada.com/rss/` | 200 | 3198ms | 20 | 2026-12-28 | Bayse gives Nigeria’s election arguments a live channel on Twitch | **PROMOTED (vertical, tech)** | Promoted as `condia` (fresh African startup/tech RSS, `defaultEnabled: true`) |
| `openai-news` | rss | `https://openai.com/news/rss.xml` | 200 | 853ms | 20 | 2026-12-23 | Animating worlds | **PROMOTED (vertical, tech)** | Fresh AI lab release RSS (`defaultEnabled: true`, `isOfficial: false`) |
| `mit-tech-review` | rss | `https://www.technologyreview.com/feed/` | 200 | 4140ms | 10 | 2026-12-28 | This invisible light could make indoor air safer | **HELD (deferred)** | Live & fresh, deferred due to high latency (4140ms) |
| `ars-technica` | rss | `https://feeds.arstechnica.com/arstechnica/technology-lab` | 200 | 1513ms | 20 | 2026-12-28 | 2026 was the year that AI changed security forever | **PROMOTED (vertical, tech, opt-in)** | Fresh tech/security/AI RSS (`defaultEnabled: false`) |
| `wired-ai` | rss | `https://www.wired.com/feed/tag/ai/latest/rss` | 200 | 714ms | 10 | 2026-12-28 | Math Drama Is Officially the Sexiest Drama | **HELD (deferred)** | Live & fresh, pop-culture lead headline; deferred behind focused AI/dev feeds |
| `venturebeat-ai` | rss | `https://venturebeat.com/category/ai/feed/` | 429 | 850ms | 0 | — |  | **REJECT** | HTTP 429 |
| `deepmind-blog` | rss | `https://deepmind.google/blog/rss.xml` | 200 | 2404ms | 20 | 2026-12-27 | Dedicated cryptanalysis safeguards for Gemini | **PROMOTED (vertical, tech)** | Fresh AI research/safety RSS (`defaultEnabled: true`, `isOfficial: false`) |
| `simon-willison` | rss | `https://simonwillison.net/atom/everything/` | 200 | 1599ms | 20 | 2026-12-27 | Publishing Git repos with a static site generator | **HELD (deferred)** | Live & fresh Atom blog, deferred (personal engineering blog vs newsroom/lab) |
| `hn-front` | rss | `https://news.ycombinator.com/rss` | ERR | 16ms | 0 | — |  | **REJECT** | Connection refused (`ECONNREFUSED`) |
| `africanews-general` | rss | `https://www.africanews.com/feed/rss` | 200 | 2152ms | 20 | 2026-12-28 | Deadly attacks in northern Mozambique leave dozens killed and thousands | **PROMOTED (extended)** | Promoted once as `africanews` (general RSS without bogus `?themes=`) |

## Follow-up Notes (Outside This Worker's File Ownership)

1. **Image allowlist (`src/lib/image-policy.ts`):** Newly promoted RSS sources emit thumbnail URLs on these external hosts (currently filtered safely to `undefined` until allowlisted):
- `birrmetrics-rss`: `birrmetrics.com`
- `borkena-am`: `amharic.borkena.com`
- `wazema-rss`: `wazemaradio.com`
- `techcabal`: `c76c7bbc41.mjedge.net`
- `tech-in-africa`: `www.techinafrica.com`, `media-techinafrica.fra1.digitaloceanspaces.com`
- `rest-of-world`: `fastly.restofworld.org`
- `further-africa`: `i0.wp.com`
- `fana-en`: `www.fanamc.com`
- `howwemadeit`: `substackcdn.com`, `api.substack.com`, `images.unsplash.com`, `substack-post-media.s3.amazonaws.com`
- `benjamin-dada`: `thecondia.com`, `public.flourish.studio`
- `ars-technica`: `cdn.arstechnica.net`
- `deepmind-blog`: `lh3.googleusercontent.com`
- `africanews-general`: `images.euronews.com`, `video.euronews.com`
   *(Telegram sources already serve thumbnails via allowlisted `cdn*.telesco.pe`.)*
2. **Official bonus interaction (`src/lib/fetcher.ts`):** `ethio-telecom`, `ephi`, and `sphmmc` carry `isOfficial: true` and are kept `defaultEnabled: false` so promotional telecom posts do not receive the `+20` 48h official bonus in the default briefing. Consider splitting `officialTier: 'regulator' | 'utility' | 'health'` before enabling them by default.
3. **Health endpoint wording (`src/app/api/health/route.ts`):** `sourceCount` returns `SOURCES.length` (38), while `fetchAll()` defaults to active sources (32); callers can pass `{ tier: 'core' }` or `{ selectOptions: { includeDisabled: true } }` explicitly.

## Live `fetchAll()` End-to-End Smoke Test

- Command: `fetchAll({ useCircuitBreaker: false })` (default 32 active feeds, `FETCH_CONCURRENCY = 10`, `PRIMARY_TIMEOUT_MS = 8500`)
- Result: **31/32 OK, 430 deduplicated articles in 10,490ms** (well within `maxDuration = 30` in `src/app/api/feed/route.ts`).
- Single transient failure: `new-business-ethiopia` (`Timed out` at 8,500ms; passed in batch-1 probe at 1,377ms). Circuit breaker threshold (`3` consecutive failures) intentionally keeps it closed on a single blip.
