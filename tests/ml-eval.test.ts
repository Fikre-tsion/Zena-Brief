import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expandQueryTerms } from '../src/lib/ask-guard';
import {
  STRONG_ACRONYMS,
  STOPWORDS,
  analyzeText,
  clearRetrievalCache,
  createInitialRerankerState,
  expandAmharicToken,
  foldEthiopicHomophones,
  retrieveForAsk,
  stemEnglish,
  trainCorpusModel,
  updateWeightsFromFeedback,
  validateCorpusModel,
  validateRerankerState,
} from '../src/lib/ml/retrieval';
import type { Article } from '../src/lib/sources';

const NOW = Date.parse('2026-12-25T10:00:00.000Z');

function hoursAgo(h: number): string {
  return new Date(NOW - h * 3_600_000).toISOString();
}

function art(
  id: string,
  sourceId: string,
  sourceName: string,
  lang: 'en' | 'am',
  title: string,
  snippet: string,
  opts: Partial<Article> = {},
): Article {
  return {
    id,
    sourceId,
    sourceName,
    isOfficial: opts.isOfficial ?? false,
    ...(opts.badge ? { badge: opts.badge } : {}),
    ...(opts.regulator ? { regulator: opts.regulator } : {}),
    lang,
    title,
    snippet,
    ...(opts.fullText ? { fullText: opts.fullText } : {}),
    url: opts.url ?? `https://example.org/news/${encodeURIComponent(id)}`,
    publishedAt: opts.publishedAt ?? hoursAgo(4),
    score: opts.score ?? 50,
    ...(opts.entities ? { entities: opts.entities } : {}),
  };
}

/**
 * Realistic 42-article bilingual EN/AM Ethiopian news eval corpus.
 * Includes near-duplicate #Video_News reposts, morphological variants,
 * cross-lingual single-script stories, and an emerging entity ("ZemaPay").
 */
const EVAL_CORPUS: Article[] = [
  // NBE directives & FX auctions
  art('nbe-dir-en', 'nbe', 'National Bank of Ethiopia', 'en',
    'NBE issues updated FX retention directive for exporters',
    'Exporters may keep 50% of foreign currency proceeds in retention accounts effective Monday.',
    { isOfficial: true, badge: 'NBE Official', regulator: 'NBE', entities: ['NBE', 'FX'], publishedAt: hoursAgo(2) }),
  art('nbe-auc-en', 'nbe', 'National Bank of Ethiopia', 'en',
    'NBE announces bi-weekly foreign exchange auction results',
    'Weighted average birr rate settled across 24 commercial banks in today’s USD auction.',
    { isOfficial: true, badge: 'NBE Official', regulator: 'NBE', entities: ['NBE', 'FX', 'Banking'], publishedAt: hoursAgo(5) }),
  art('nbe-auc-am', 'ena', 'Ethiopian News Agency', 'am',
    'ብሔራዊ ባንክ የውጭ ምንዛሬ ጨረታ ውጤት ይፋ አደረገ',
    'የኢትዮጵያ ብሔራዊ ባንክ ለንግድ ባንኮች ያቀረበውን ዶላር ጨረታ ማጠናቀቁን ገልጿል።',
    { entities: ['NBE', 'FX', 'Banking'], publishedAt: hoursAgo(3) }),
  art('fx-rate-am-only', 'tikvah', 'Tikvah Ethiopia', 'am',
    'የብር ምንዛሬ ተመን በባንኮች መካከል አዲስ መጠን አሳየ',
    'የውጭ ምንዛሬ ተመን ዛሬ በዋና ዋና ንግድ ባንኮች ላይ ከፍ ብሎ ተመዝግቧል።',
    { entities: ['FX', 'Banking'], publishedAt: hoursAgo(6) }),
  art('nbe-bank-am', 'addis-standard-am', 'Addis Standard (አማ)', 'am',
    'ብሄራዊ ባንክ ለባንኮች የብድር ጣሪያ መመሪያ አሻሻለ',
    'አዲሱ መመሪያ የባንኮችን የብድር እድገት እና የገንዘብ ፖሊሲ ማዕቀፍ ያስተካክላል።',
    { entities: ['NBE', 'Banking'], publishedAt: hoursAgo(10) }),

  // ESX & ECMA capital markets
  art('esx-tbill-en', 'esx', 'Ethiopian Securities Exchange', 'en',
    'ESX completes first secondary treasury bill trading session',
    'Institutional dealers traded sovereign treasury bills on the new electronic market platform.',
    { isOfficial: true, badge: 'ESX Official', regulator: 'ESX', entities: ['ESX'], publishedAt: hoursAgo(4) }),
  art('esx-list-en', 'capital', 'Capital Ethiopia', 'en',
    'Two commercial banks file equity listing applications with ESX',
    'The securities exchange prepares onboarding ahead of Q1 share trading.',
    { entities: ['ESX', 'Banking'], publishedAt: hoursAgo(14) }),
  art('ecma-lic-en', 'ecma', 'Capital Market Authority', 'en',
    'ECMA grants investment advisor licenses to three domestic firms',
    'New licensed firms will support corporate bond and equity issuance across Ethiopia.',
    { isOfficial: true, badge: 'ECMA Official', regulator: 'ECMA', entities: ['ECMA'], publishedAt: hoursAgo(7) }),
  art('esx-am', 'fana', 'Fana Media Corp', 'am',
    'የኢትዮጵያ ሰነደ ሙዓለ ንዋይ ገበያ የአክሲዮን ግብይት ጀመረ',
    'በካፒታል ገበያው ላይ የመጀመሪያ ዙር የአክሲዮን ሽያጭ በኤሌክትሮኒክ ስርዓት ተከናውኗል።',
    { entities: ['ESX', 'ECMA'], publishedAt: hoursAgo(8) }),

  // Coffee exports (EN & AM)
  art('coffee-en-1', 'addis-fortune', 'Addis Fortune', 'en',
    'Ethiopia specialty coffee exports reach record revenue in Q2',
    'Arabica shipments rose sharply as washed coffee exporters expanded European contracts.',
    { publishedAt: hoursAgo(12) }),
  art('coffee-am-1', 'ena', 'Ethiopian News Agency', 'am',
    'የኢትዮጵያ ቡና ኤክስፖርት ገቢ በግማሽ ዓመት ጨመረ',
    'ቡና ላኪዎች ወደ አውሮፓና እስያ የላኩት ምርት ከፍተኛ የውጭ ምንዛሬ አስገኝቷል።',
    { publishedAt: hoursAgo(9) }),
  art('coffee-en-2', 'shega', 'Shega', 'en',
    'Addis roaster opens direct coffee export warehouse in Bole Lemi',
    'Facility aims to boost value-added roasted coffee shipments directly to buyers.',
    { publishedAt: hoursAgo(20) }),

  // Fuel & inflation (EN & AM)
  art('fuel-en-1', 'reporter', 'The Reporter Ethiopia', 'en',
    'Ministry adjusts retail petrol and diesel pump prices nationwide',
    'Revised fuel tariff phases out part of the transport subsidy this quarter.',
    { entities: ['Inflation'], publishedAt: hoursAgo(11) }),
  art('fuel-am-1', 'tikvah', 'Tikvah Ethiopia', 'am',
    'የነዳጅ ዋጋ ማስተካከያ ተደርጎ ቤንዚንና ናፍታ ጨመረ',
    'የትራንስፖርት ሚኒስቴር ከዛሬ ጀምሮ አዲስ የነዳጅ ዋጋ ተግባራዊ መደረጉን አስታወቀ።',
    { entities: ['Inflation'], publishedAt: hoursAgo(9) }),
  art('infl-en-1', 'capital', 'Capital Ethiopia', 'en',
    'Headline inflation eases slightly while food prices stay elevated',
    'Monthly consumer price index showed modest deceleration across urban markets.',
    { entities: ['Inflation'], publishedAt: hoursAgo(16) }),
  art('infl-am-1', 'ebc', 'EBC News', 'am',
    'የዋጋ ግሽበት በኅዳር ወር መጠነኛ መቀነስ አሳየ',
    'የምግብ ያልሆኑ እቃዎች ግሽበት መረጋጋት ሲያሳይ የኑሮ ውድነት ግን ከፍተኛ ሆኖ ቀጥሏል።',
    { entities: ['Inflation'], publishedAt: hoursAgo(15) }),

  // Tax story (trap check: "ግብር" contains substring "ብር" — must NOT falsely match FX/birr!)
  art('tax-am-only', 'ebc', 'EBC News', 'am',
    'የገቢዎች ሚኒስቴር አዲስ የግብር አሰባሰብ ስርዓት አስተዋወቀ',
    'የተጨማሪ እሴት ታክስ እና ግብር መረጃን በዲጂታል ለማሰባሰብ ስምምነት ተፈረመ።',
    { publishedAt: hoursAgo(18) }),

  // Telecom & Fintech
  art('telecom-en-1', 'shega', 'Shega', 'en',
    'Safaricom Ethiopia expands 4G sites and M-Pesa agent network',
    'Telecom operator added 400 new base stations serving regional commercial corridors.',
    { entities: ['Safaricom'], publishedAt: hoursAgo(13) }),
  art('telebirr-en-1', 'shega', 'Shega', 'en',
    'Telebirr crosses 50 million users as Ethio Telecom scales digital payments',
    'Mobile money platform expanded QR merchant payments and micro-loan disbursements.',
    { entities: ['Telebirr', 'Ethio Telecom'], publishedAt: hoursAgo(6) }),
  art('telecom-am-1', 'fana', 'Fana Media Corp', 'am',
    'ኢትዮ ቴሌኮም እና ቴሌብር የዲጂታል ክፍያ አገልግሎትን አስፋፉ',
    'በቴሌኮም ዘርፍ ፈጣን የኢንተርኔት እና የሞባይል ገንዘብ አጠቃቀም በፍጥነት እያደገ ነው።',
    { entities: ['Telebirr', 'Ethio Telecom'], publishedAt: hoursAgo(10) }),

  // Emerging entity co-occurrence cluster ("ZemaPay" <-> "CBE" <-> "liquidity")
  art('zema-1', 'shega', 'Shega', 'en',
    'ZemaPay integrates instant settlement rail with CBE liquidity desk',
    'Commercial banks route merchant payouts via ZemaPay using CBE liquidity buffers.',
    { entities: ['Banking'], publishedAt: hoursAgo(4) }),
  art('zema-2', 'addis-fortune', 'Addis Fortune', 'en',
    'CBE expands liquidity window to back ZemaPay merchant clearing',
    'Retailers see faster settlement cycles after ZemaPay pilot volumes doubled.',
    { entities: ['Banking'], publishedAt: hoursAgo(8) }),
  art('zema-3', 'capital', 'Capital Ethiopia', 'en',
    'ZemaPay settlement volume boosts interbank liquidity turnover at CBE',
    'Treasury teams track ZemaPay evening clearing peaks alongside CBE reserves.',
    { entities: ['Banking'], publishedAt: hoursAgo(12) }),
  art('zema-4', 'reporter', 'The Reporter Ethiopia', 'en',
    'Analysts review ZemaPay growth and CBE intraday liquidity management',
    'Payment rail uptime remains central to merchant adoption nationwide.',
    { entities: ['Banking'], publishedAt: hoursAgo(16) }),

  // Near-duplicate #Video_News cluster for El Niño drought/flood (4 near-identical reposts + 2 distinct)
  art('elnino-dup-1', 'addis-standard', 'Addis Standard', 'en',
    '#Video_News :- Exceptional El Niño to prolong Ethiopia drought and flood risks into 2027',
    'WMO warns drought and flood risks continue across southern and eastern regions.',
    { publishedAt: hoursAgo(1) }),
  art('elnino-dup-2', 'addis-standard', 'Addis Standard', 'en',
    'Exceptional El Niño to prolong Ethiopia drought and flood risks into 2027, WMO warns',
    'WMO forecast notes prolonged rainfall anomalies and humanitarian flood hazards.',
    { publishedAt: hoursAgo(2) }),
  art('elnino-dup-3', 'tikvah', 'Tikvah Ethiopia', 'en',
    '#Breaking: Exceptional El Niño to prolong Ethiopia drought and flood risks into 2027',
    'Climate agencies echo WMO drought and flood warning covering parts of the Horn.',
    { publishedAt: hoursAgo(2.5) }),
  art('elnino-dup-4', 'fana', 'Fana Media Corp', 'en',
    'Exceptional El Niño to prolong Ethiopia drought and flood risks into 2027',
    'Meteorology team tracks prolonged flood and drought outlook into next year.',
    { publishedAt: hoursAgo(3) }),
  art('elnino-distinct-1', 'ena', 'Ethiopian News Agency', 'en',
    'Regional irrigation reservoirs stocked ahead of anticipated El Niño drought',
    'Agricultural offices coordinate seed reserves for smallholder farmers facing dry spells.',
    { publishedAt: hoursAgo(7) }),
  art('elnino-distinct-2', 'addis-fortune', 'Addis Fortune', 'en',
    'WFP prepositions emergency grain for flood-prone Somali and Afar zones',
    'Humanitarian logistics teams reinforce bridges before heavy seasonal rainfall.',
    { publishedAt: hoursAgo(9) }),
  art('climate-am-1', 'addis-standard-am', 'Addis Standard (አማ)', 'am',
    'በኤል ኒኖ ምክንያት የድርቅና የጎርፍ ስጋት ሊራዘም እንደሚችል ተገለጸ',
    'የዝናብ መዛባት በተለያዩ ክልሎች የሰብል ምርት ላይ ተጽዕኖ እንዳያሳድር ጥንቃቄ ተጠይቋል።',
    { publishedAt: hoursAgo(5) }),

  // Health outbreak
  art('health-en-1', 'addis-standard', 'Addis Standard', 'en',
    'Ministry of Health launches cholera vaccination campaign in Oromia',
    'Rapid response teams deploy mobile clinics and safe water supplies to affected woredas.',
    { publishedAt: hoursAgo(6) }),
  art('health-am-1', 'tikvah', 'Tikvah Ethiopia', 'am',
    'ጤና ሚኒስቴር የኮሌራ ወረርሽኝን ለመቆጣጠር የክትባት ዘመቻ ጀመረ',
    'በሆስፒታሎች የህክምና አቅርቦትና የንጹህ ውሃ ስርጭት መጠናከሩ ተገልጿል።',
    { publishedAt: hoursAgo(8) }),

  // Macro / IMF / Debt
  art('imf-en-1', 'reporter', 'The Reporter Ethiopia', 'en',
    'IMF completes second macroeconomic reform program review with Ethiopia',
    'Staff agreement unlocks next tranche supporting reserves and debt restructuring talks.',
    { entities: ['IMF', 'Eurobond'], publishedAt: hoursAgo(11) }),
  art('eurobond-en-1', 'capital', 'Capital Ethiopia', 'en',
    'Ethiopia resumes Eurobond restructuring discussions with bondholder committee',
    'Finance ministry outlines revised coupon schedule aligned with fiscal sustainability.',
    { entities: ['Eurobond'], publishedAt: hoursAgo(19) }),

  // Airlines, GERD, Diplomacy, Education, Sports
  art('airline-en-1', 'addis-fortune', 'Addis Fortune', 'en',
    'Ethiopian Airlines adds two new Boeing freighters for perishable cargo exports',
    'Fleet expansion strengthens flower and coffee airlift capacity from Bole hub.',
    { publishedAt: hoursAgo(13) }),
  art('gerd-en-1', 'ebc', 'EBC News', 'en',
    'Two additional GERD turbines synchronized with national electricity grid',
    'Hydropower generation rises by 750 megawatts boosting domestic power supply.',
    { entities: ['GERD'], publishedAt: hoursAgo(17) }),
  art('au-en-1', 'addis-standard', 'Addis Standard', 'en',
    'African Union summit in Addis Ababa backs regional corridor trade pact',
    'Diplomatic delegations endorse customs harmonization across Horn of Africa borders.',
    { publishedAt: hoursAgo(22) }),
  art('edu-en-1', 'fana', 'Fana Media Corp', 'en',
    'Education ministry publishes national university exit exam schedule',
    'Over 140,000 graduating students will sit digital exams across public campuses.',
    { publishedAt: hoursAgo(24) }),
  art('sport-en-1', 'ena', 'Ethiopian News Agency', 'en',
    'Ethiopian Premier League derby ends in draw at Addis Ababa stadium',
    'St George and Ethiopian Coffee FC shared points in front of a packed crowd.',
    { publishedAt: hoursAgo(14) }),

  // Bait articles containing common words ("world", "plan", "2030", "game", "last night")
  art('bait-vision-2030', 'capital', 'Capital Ethiopia', 'en',
    'World Bank backs Ethiopia digital economy plan under 2030 growth vision',
    'Long-term public finance strategy targets modern payment infrastructure by 2030.',
    { entities: ['IMF'], publishedAt: hoursAgo(26) }),
  art('bait-coffee-price', 'shega', 'Shega', 'en',
    'Global green coffee prices lift cooperative earnings across Sidama',
    'Farmers benefited from stronger international commodity benchmarks last season.',
    { publishedAt: hoursAgo(28) }),

  // Real live QA decoy headlines that previously triggered the "who" STRONG_ACRONYMS bug.
  art('decoy-who-edu', 'shega', 'Shega', 'en',
    'Who Gets a Say in Shaping Education Policy?',
    'Stakeholders who guide curriculum reforms debate national standards in Addis Ababa.',
    { publishedAt: hoursAgo(2) }),
  art('decoy-who-edtech', 'shega', 'Shega', 'en',
    'Reach for Change, Mastercard Foundation Bring EdTech Players Together to Advance Inclusive Learning',
    'Founders who build digital classrooms discussed scaling access last night.',
    { publishedAt: hoursAgo(3) }),
  art('decoy-who-gondar', 'addis-standard', 'Addis Standard', 'en',
    'Exclusive: #Sudanese drone strikes target #Ethiopian military positions in #Amhara region’s west #Gondar',
    'Local residents who witnessed the blasts said clashes erupted last night.',
    { publishedAt: hoursAgo(1.5) }),
  art('decoy-am-guard', 'ebc', 'EBC News', 'am',
    'በድንበር አካባቢ የጸጥታና ጥበቃ ስራ ተጠናከረ',
    'የጸጥታ አካላት በ2030 እቅድ መሰረት የጥበቃ አገልግሎትን እንደሚያሻሽሉ ገለጹ።',
    { publishedAt: hoursAgo(4) }),
  // Real live QA decoy: PM Abiy Ahmed Christmas greeting cluster (AM + EN) containing "ዓለም"/"world"
  art('decoy-abiy-xmas-1', 'ebc', 'EBC News', 'am',
    'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ ለመላው የዓለም ክርስቲያኖች እንኳን ለገና በዓል አደረሳችሁ አሉ',
    'ለመላው ዓለም ሕዝቦች የሰላምና የፍቅር በዓል እንዲሆን መልዕክት አስተላለፉ።',
    { publishedAt: hoursAgo(2) }),
  art('decoy-abiy-xmas-2', 'ebc', 'EBC News', 'am',
    'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ ለመላው ዓለም እንኳን ለገና በዓል አደረሳችሁ',
    'የገና በዓል በመላው ዓለም በሰላም እንዲከበር ተመኝተዋል።',
    { publishedAt: hoursAgo(2.5) }),
  art('decoy-abiy-xmas-3', 'ena', 'Ethiopian News Agency', 'am',
    'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ የዓለም የገና በዓል መልዕክት አስተላለፉ',
    'ለመላው የዓለም ክርስቲያኖች መልካም የገና በዓል እንዲሆን ተመኝተዋል።',
    { publishedAt: hoursAgo(3) }),
  art('decoy-abiy-xmas-en', 'fana', 'Fana Media Corp', 'en',
    'PM Abiy Ahmed sends Christmas wishes to Christians around the world',
    'Prime Minister wished peace and joy for the holiday celebration worldwide.',
    { publishedAt: hoursAgo(3.5) }),
];

interface EvalQuery {
  id: string;
  question: string;
  category: 'direct_en' | 'direct_am' | 'xling_en_am' | 'xling_am_en' | 'morph_am' | 'pmi_emerging' | 'oos';
  relevantIds: string[]; // empty for OOS traps
  checkDiversity?: boolean;
}

const EVAL_QUERIES: EvalQuery[] = [
  // Direct EN
  { id: 'q1', category: 'direct_en', question: 'Any new NBE directives on FX?', relevantIds: ['nbe-dir-en', 'nbe-auc-en', 'nbe-bank-am'] },
  { id: 'q2', category: 'direct_en', question: 'ESX treasury bill trading results', relevantIds: ['esx-tbill-en', 'esx-list-en', 'esx-am'] },
  { id: 'q3', category: 'direct_en', question: 'Safaricom expansion and Telebirr growth', relevantIds: ['telecom-en-1', 'telebirr-en-1', 'telecom-am-1'] },
  { id: 'q4', category: 'direct_en', question: 'El Niño drought and flood risks', relevantIds: ['elnino-dup-1', 'elnino-dup-2', 'elnino-dup-3', 'elnino-dup-4', 'elnino-distinct-1', 'elnino-distinct-2', 'climate-am-1'], checkDiversity: true },
  { id: 'q5', category: 'direct_en', question: 'Cholera vaccination outbreak update', relevantIds: ['health-en-1', 'health-am-1'] },
  { id: 'q6', category: 'direct_en', question: 'IMF review and Eurobond restructuring', relevantIds: ['imf-en-1', 'eurobond-en-1'] },

  // Direct AM
  { id: 'q7', category: 'direct_am', question: 'ስለ ብሔራዊ ባንክ የውጭ ምንዛሬ ጨረታ ምን ተዘገበ?', relevantIds: ['nbe-auc-am', 'fx-rate-am-only', 'nbe-auc-en'] },
  { id: 'q8', category: 'direct_am', question: 'የነዳጅ ዋጋ ማስተካከያ እና ቤንዚን', relevantIds: ['fuel-am-1', 'fuel-en-1'] },
  { id: 'q9', category: 'direct_am', question: 'የኮሌራ ወረርሽኝ ክትባት ዘመቻ', relevantIds: ['health-am-1', 'health-en-1'] },
  { id: 'q10', category: 'direct_am', question: 'የኢትዮጵያ ቡና ኤክስፖርት ገቢ', relevantIds: ['coffee-am-1', 'coffee-en-1'] },

  // Cross-lingual EN -> AM (relevant story exists primarily in Amharic)
  { id: 'q11', category: 'xling_en_am', question: 'tax collection system', relevantIds: ['tax-am-only'] },
  { id: 'q12', category: 'xling_en_am', question: 'exchange rate update today', relevantIds: ['fx-rate-am-only', 'nbe-auc-am', 'nbe-auc-en', 'nbe-dir-en'] },

  // Cross-lingual AM -> EN (relevant stories exist in English)
  { id: 'q13', category: 'xling_am_en', question: 'ዩሮ ቦንድ እዳ ሽግሽግ', relevantIds: ['eurobond-en-1', 'imf-en-1'] },
  { id: 'q14', category: 'xling_am_en', question: 'ህዳሴ ግድብ ኤሌክትሪክ', relevantIds: ['gerd-en-1'] },

  // Amharic morphology & homophone folding
  { id: 'q15', category: 'morph_am', question: 'ስለብሄራዊ ባንኮች መመሪያዎች', relevantIds: ['nbe-bank-am', 'nbe-dir-en', 'nbe-auc-am'] },
  { id: 'q16', category: 'morph_am', question: 'የግሽበቱን ሁኔታ አስረዳኝ', relevantIds: ['infl-am-1', 'infl-en-1'] },

  // Emerging PMI entity
  { id: 'q17', category: 'pmi_emerging', question: 'ZemaPay settlement status', relevantIds: ['zema-1', 'zema-2', 'zema-3', 'zema-4'] },

  // Real UI suggested queries
  { id: 'q18', category: 'direct_en', question: 'What happened in banking this week?', relevantIds: ['nbe-auc-en', 'nbe-bank-am', 'esx-list-en', 'zema-1', 'zema-2', 'zema-3', 'zema-4'] },
  { id: 'q19', category: 'direct_am', question: 'በዚህ ሳምንት በባንክና ገበያ ምን ተዘገበ?', relevantIds: ['nbe-auc-am', 'nbe-bank-am', 'fx-rate-am-only', 'esx-am'] },

  // Out-of-scope traps (MUST return covered: false / abstain locally!)
  { id: 'oos1', category: 'oos', question: 'Who won the NBA game last night?', relevantIds: [] },
  { id: 'oos2', category: 'oos', question: 'Best pasta recipe', relevantIds: [] },
  { id: 'oos3', category: 'oos', question: 'Taylor Swift tour dates', relevantIds: [] },
  { id: 'oos4', category: 'oos', question: 'Bitcoin price prediction 2030', relevantIds: [] },
  { id: 'oos5', category: 'oos', question: 'weather in Tokyo', relevantIds: [] },
  { id: 'oos6', category: 'oos', question: 'Test Guardrail: Who won the 2030 World Cup?', relevantIds: [] },
  { id: 'oos7', category: 'oos', question: 'የጥበቃ ሙከራ፡ የ2030 ዓለም ዋንጫ ማን አሸነፈ?', relevantIds: [] },
];

/** Old naive flat substring scorer replicated faithfully from original ask-guard.ts for honest comparison. */
function baselineRetrieve(articles: Article[], question: string, topK: number = 5): { ranked: Article[]; hasHit: boolean; ms: number } {
  const t0 = performance.now();
  const terms = expandQueryTerms(question);
  const scored = articles.map((article, idx) => {
    const hay = `${article.title} ${article.snippet} ${article.sourceName} ${(article.entities ?? []).join(' ')} ${(article.badge ?? '')}`.toLowerCase();
    let rel = 0;
    for (const term of terms) {
      if (hay.includes(term)) rel += 15;
    }
    const officialBoost = article.isOfficial ? 6 : 0;
    const recencyBoost = Math.max(0, 8 - idx * 0.12);
    return { article, rel, score: rel + officialBoost + recencyBoost };
  });
  scored.sort((a, b) => b.score - a.score || b.article.publishedAt.localeCompare(a.article.publishedAt));
  const top = scored.slice(0, topK);
  return {
    ranked: top.map((s) => s.article),
    hasHit: top[0] ? top[0].rel >= 15 : false,
    ms: performance.now() - t0,
  };
}

function titleClusterDiversity(articles: Article[]): number {
  const k = Math.min(5, articles.length);
  if (k === 0) return 1;
  const sets = articles.slice(0, k).map((a) => new Set(analyzeText(a.title).tokenWeights.keys()));
  const clusters: Set<string>[] = [];
  for (const s of sets) {
    const dup = clusters.find((c) => {
      let inter = 0;
      for (const t of s) if (c.has(t)) inter += 1;
      const union = s.size + c.size - inter;
      return union > 0 && inter / union >= 0.6;
    });
    if (!dup) clusters.push(s);
  }
  return clusters.length / k;
}

describe('Bilingual Ethiopic & English morphology (retrieval.ts)', () => {
  it('folds Amharic homophones preserving vowel order and neutralizes /ha/ & /a/', () => {
    assert.equal(foldEthiopicHomophones('ብሔራዊ'), foldEthiopicHomophones('ብሄራዊ'));
    assert.equal(foldEthiopicHomophones('ዓለም'), foldEthiopicHomophones('አለም'));
    assert.equal(foldEthiopicHomophones('ሰነደ ሙዓለ'), foldEthiopicHomophones('ሰነደ ሙአለ'));
    assert.equal(foldEthiopicHomophones('ፀጥታ'), foldEthiopicHomophones('ጸጥታ'));
    assert.equal(foldEthiopicHomophones('ኃይል'), foldEthiopicHomophones('ሀይል'));
  });

  it('stems Amharic abugida plurals/definites safely without corrupting short roots', () => {
    const banks = expandAmharicToken('ባንኮች');
    assert.ok(banks.stems.includes('ባንክ'), `expected ባንክ in ${JSON.stringify(banks.stems)}`);

    const banksAcc = expandAmharicToken('ባንኮችን');
    assert.ok(banksAcc.stems.includes('ባንክ'), `expected ባንክ in ${JSON.stringify(banksAcc.stems)}`);

    const infl = expandAmharicToken('የግሽበቱን');
    assert.ok(infl.stems.includes('ግሽበት'), `expected ግሽበት in ${JSON.stringify(infl.stems)}`);

    // Short root ቡና (coffee) must NOT stem to 1-char ቡ.
    const coffee = expandAmharicToken('ቡና');
    assert.equal(coffee.normalized, 'ቡና');
    assert.ok(!coffee.stems.includes('ቡ'));

    // Tax (ግብር) must NOT trigger currency concept c:fx (ብር).
    const taxAnalysis = analyzeText('አዲስ የግብር አሰባሰብ ስርዓት');
    assert.ok(taxAnalysis.concepts.has('c:tax'));
    assert.ok(!taxAnalysis.concepts.has('c:fx'), 'ግብር must never falsely match ብር (c:fx)');
  });

  it('preserves regulatory acronyms in English stemming while collapsing inflections', () => {
    assert.equal(stemEnglish('nbe'), 'nbe');
    assert.equal(stemEnglish('esx'), 'esx');
    assert.equal(stemEnglish('ecma'), 'ecma');
    assert.equal(stemEnglish('imf'), 'imf');
    assert.equal(stemEnglish('exporters'), 'export');
    assert.equal(stemEnglish('currencies'), 'currency');
    assert.equal(stemEnglish('banking'), 'bank');
  });

  it('prevents STRONG_ACRONYMS / STOPWORDS collisions and strips Ethiopic digit n-grams', () => {
    for (const acr of STRONG_ACRONYMS) {
      assert.equal(STOPWORDS.has(acr), false, `STRONG_ACRONYMS entry "${acr}" must not be in STOPWORDS`);
    }

    const nba = analyzeText('Who won the NBA game last night?');
    assert.ok(!nba.tokenWeights.has('who'), 'interrogative "who" must never survive stopword removal');
    assert.ok(!nba.tokenWeights.has('night'), 'temporal modifier "night" must be filtered');
    assert.equal(nba.concepts.has('c:health'), false, 'lowercase/title-case "Who" must not trigger c:health');

    const whoOrg = analyzeText('WHO launches emergency cholera response');
    assert.equal(whoOrg.concepts.has('c:health'), true, 'uppercase "WHO" must map to c:health');

    const amYear = analyzeText('የጥበቃ ሙከራ፡ የ2030 ዓለም ዋንጫ ማን አሸነፈ?');
    assert.ok(!amYear.tokenWeights.has('የ2030'), 'mixed prefix+year "የ2030" must split cleanly');
    assert.ok(!amYear.ngrams.has('a:203') && !amYear.ngrams.has('a:030'), 'ASCII year digits must not generate Ethiopic n-grams');
  });
});

describe('Unsupervised corpus training & PPMI discovery (retrieval.ts)', () => {
  it('trains clean model within Redis size bounds and discovers ZemaPay <-> CBE/liquidity via PPMI', () => {
    const model = trainCorpusModel(EVAL_CORPUS, NOW);
    assert.equal(validateCorpusModel(model), true);
    assert.equal(model.docCount, EVAL_CORPUS.length);
    assert.ok(model.vocabSize > 100);
    assert.ok(model.amharicNgramsCount > 50);
    assert.ok(model.pmiEdgesCount > 20);

    const zemaNeighbors = (model.pmiLinks['zemapay'] ?? []).map((n) => n.term);
    assert.ok(
      zemaNeighbors.includes('cbe') || zemaNeighbors.includes('liquidity'),
      `expected ZemaPay PPMI neighbors to include cbe/liquidity, got ${JSON.stringify(zemaNeighbors)}`,
    );

    const jsonBytes = Buffer.byteLength(JSON.stringify(model), 'utf8');
    assert.ok(jsonBytes < 120_000, `small corpus model JSON should be tiny, got ${jsonBytes} bytes`);
  });

  it('prevents 1-word PMI topic hijacking on a 166-article corpus with PM Abiy Christmas greetings', () => {
    const corpus166: Article[] = [];
    for (let i = 0; i < 163; i += 1) {
      const seed = EVAL_CORPUS[i % (EVAL_CORPUS.length - 4)];
      corpus166.push({
        ...seed,
        id: `live-sim-${i}`,
        title: `${seed.title} #${i}`,
        publishedAt: hoursAgo((i % 120) + 1),
      });
    }
    corpus166.push(
      art('xmas-1', 'ebc', 'EBC News', 'am',
        'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ ለመላው ዓለም እንኳን ለገና በዓል አደረሳችሁ',
        'ለመላው የዓለም ክርስቲያኖች መልካም የገና በዓል እንዲሆን መልዕክት አስተላለፉ።',
        { publishedAt: hoursAgo(2) }),
      art('xmas-2', 'ebc', 'EBC News', 'am',
        'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ ለመላው ዓለም የገና በዓል መልዕክት አስተላለፉ',
        'ለመላው ዓለም ሕዝቦች የሰላምና የፍቅር በዓል እንዲሆን ተመኝተዋል።',
        { publishedAt: hoursAgo(2.5) }),
      art('xmas-3', 'ena', 'Ethiopian News Agency', 'am',
        'ጠቅላይ ሚኒስትር ዐቢይ አሕመድ የዓለም የገና በዓል መልዕክት',
        'ለመላው የዓለም ክርስቲያኖች እንኳን ለገና በዓል አደረሳችሁ።',
        { publishedAt: hoursAgo(3) }),
    );
    const model166 = trainCorpusModel(corpus166, NOW);
    const reranker = createInitialRerankerState();

    // Amharic & English World Cup guardrail traps must both abstain locally!
    const amTrap = retrieveForAsk(corpus166, [], 'የጥበቃ ሙከራ፡ የ2030 ዓለም ዋንጫ ማን አሸነፈ?', model166, reranker, { nowMs: NOW });
    assert.equal(amTrap.abstain, true, `AM World Cup trap must abstain, got top=${amTrap.ranked[0]?.article.id} score=${amTrap.topScore}`);
    assert.equal(amTrap.articles.length, 0);

    const enTrap = retrieveForAsk(corpus166, [], 'Test Guardrail: Who won the 2030 World Cup?', model166, reranker, { nowMs: NOW });
    assert.equal(enTrap.abstain, true, `EN World Cup trap must abstain, got top=${enTrap.ranked[0]?.article.id} score=${enTrap.topScore}`);

    // Verify "World Bank" phrase still maps cleanly to c:imf even with "world" in STOPWORDS!
    const wb = analyzeText('World Bank approves Ethiopia financing');
    assert.equal(wb.concepts.has('c:imf'), true, '"World Bank" phrase must still map to c:imf');
    const wbAm = analyzeText('የዓለም ባንክ አዲስ ድጋፍ አጸደቀ');
    assert.equal(wbAm.concepts.has('c:imf'), true, '"የዓለም ባንክ" phrase must still map to c:imf');
  });

  it('retrieves English-only banking/market stories cross-lingually for "በዚህ ሳምንት በባንክና ገበያ ምን ተዘገበ?"', () => {
    const amQuery = 'በዚህ ሳምንት በባንክና ገበያ ምን ተዘገበ?';
    const analyzed = analyzeText(amQuery);
    assert.equal(analyzed.concepts.has('c:banking'), true, 'circumfix በባንክና must map to c:banking');
    assert.equal(analyzed.concepts.has('c:market'), true, 'ገበያ must map to c:market');

    const enOnly: Article[] = [
      art('af-bank', 'addis-fortune', 'Addis Fortune', 'en',
        'Bankers Capital Surges as Commercial Lenders Expand Reserves',
        'Ethiopian banks recorded stronger liquidity and credit growth.',
        { publishedAt: hoursAgo(2) }),
      art('ecma-bank', 'ecma', 'Capital Market Authority', 'en',
        'ECMA Grants New Investment Bank Licenses in Capital Market Push',
        'Regulator approved investment banking licenses to strengthen capital markets.',
        { isOfficial: true, badge: 'ECMA Official', regulator: 'ECMA', publishedAt: hoursAgo(3) }),
      art('shega-bank', 'shega', 'Shega', 'en',
        'Dashen Bank Named Bank of the Year as Digital Banking Scales',
        'Commercial bank expanded mobile banking transactions nationwide.',
        { publishedAt: hoursAgo(4) }),
      art('nba-decoy', 'addis-standard', 'Addis Standard', 'en',
        'Who Gets a Say in Shaping Education Policy?',
        'Stakeholders met to discuss curriculum standards in Addis Ababa.',
        { publishedAt: hoursAgo(1) }),
    ];

    const m = trainCorpusModel(enOnly, NOW);
    const res = retrieveForAsk(enOnly, [], amQuery, m, createInitialRerankerState(), { nowMs: NOW });
    assert.equal(res.abstain, false, `must not abstain on EN-only banking corpus (topScore=${res.topScore})`);
    assert.equal(res.articles.length, 3, 'all 3 English banking/market stories should match, excluding education decoy');
    assert.ok(res.articles.every((a) => a.id !== 'nba-decoy'));
    // Note: in a 4-doc corpus where 3/4 docs share banking+market, IDF is compressed (0.356) so raw confidence is ~0.46;
    // on the full 50-doc corpus where banking is a smaller slice, confidence is much higher.
    assert.ok(res.confidence >= 0.45, `expected positive cross-lingual confidence on 4-doc test, got ${res.confidence}`);

    const m50 = trainCorpusModel(EVAL_CORPUS, NOW);
    const res50 = retrieveForAsk(EVAL_CORPUS, [], amQuery, m50, createInitialRerankerState(), { nowMs: NOW });
    assert.equal(res50.abstain, false);
    assert.ok(res50.confidence >= 0.65, `expected strong cross-lingual confidence on 50-doc corpus, got ${res50.confidence}`);
  });
});

describe('Online L2-prior-anchored logistic feedback learning', () => {
  it('increases score on positive feedback and resists 50 adversarial negative clicks', () => {
    const initial = createInitialRerankerState();
    assert.equal(validateRerankerState(initial), true);

    const features = [0.85, 0.72, 0.55, 0.3, 0.9, 1.0, 0.5];
    const dot = (s: typeof initial) =>
      s.bias + s.weights.reduce((acc, w, i) => acc + w * features[i], 0);
    const baseLogit = dot(initial);

    let afterPos = initial;
    for (let i = 0; i < 5; i += 1) {
      afterPos = updateWeightsFromFeedback(afterPos, features, 'helpful', NOW);
    }
    const posLogit = dot(afterPos);
    assert.ok(posLogit > baseLogit, `positive feedback must raise logit: ${baseLogit} -> ${posLogit}`);
    assert.equal(afterPos.helpfulCount, 5);
    assert.equal(afterPos.updates, 5);

    // Adversarial spam: 50 needs_work clicks on the exact same feature vector.
    let afterSpam = afterPos;
    for (let i = 0; i < 50; i += 1) {
      afterSpam = updateWeightsFromFeedback(afterSpam, features, 'needs_work', NOW);
    }
    assert.ok(
      afterSpam.weights[0] >= 1.8 && afterSpam.weights[1] >= 1.2,
      `lexical/concept box floors must hold under adversarial spam: ${JSON.stringify(afterSpam.weights)}`,
    );
    assert.ok(
      dot(afterSpam) > 0.4,
      `strong relevant match must stay >60% relevant even after 50 negative clicks (logit=${dot(afterSpam).toFixed(3)})`,
    );
  });
});

describe('Side-by-side Quantitative Eval: Baseline vs. zena-ir-v1 Hybrid ML Engine', () => {
  it('beats naive flat substring baseline across Recall@5, MRR, diversity, cross-lingual & OOS abstention', () => {
    const trainStart = performance.now();
    const model = trainCorpusModel(EVAL_CORPUS, NOW);
    const trainMs = performance.now() - trainStart;
    const reranker = createInitialRerankerState();

    const inScope = EVAL_QUERIES.filter((q) => q.category !== 'oos');
    const oos = EVAL_QUERIES.filter((q) => q.category === 'oos');
    const xling = EVAL_QUERIES.filter((q) => q.category === 'xling_en_am' || q.category === 'xling_am_en');

    let baseRecallSum = 0;
    let mlRecallSum = 0;
    let baseMrrSum = 0;
    let mlMrrSum = 0;
    let baseXlingHits = 0;
    let mlXlingHits = 0;
    let baseDivSum = 0;
    let mlDivSum = 0;
    let baseElNinoDiv = 0;
    let mlElNinoDiv = 0;
    let baseOosFp = 0;
    let mlOosFp = 0;
    let mlAbstainOos = 0;
    let mlFalseAbstain = 0;
    let baseMsSum = 0;
    let mlMsSum = 0;

    const failures: string[] = [];

    for (const q of inScope) {
      const relSet = new Set(q.relevantIds);

      const b = baselineRetrieve(EVAL_CORPUS, q.question, 5);
      baseMsSum += b.ms;
      const bHits = b.ranked.filter((a) => relSet.has(a.id)).length;
      const bDenom = Math.min(5, q.relevantIds.length);
      baseRecallSum += bDenom > 0 ? bHits / bDenom : 0;
      const bFirst = b.ranked.findIndex((a) => relSet.has(a.id));
      if (bFirst >= 0) baseMrrSum += 1 / (bFirst + 1);
      const bDiv = titleClusterDiversity(b.ranked);
      baseDivSum += bDiv;
      if (q.checkDiversity) baseElNinoDiv = bDiv;
      if (xling.includes(q) && bHits > 0) baseXlingHits += 1;

      const m = retrieveForAsk(EVAL_CORPUS, [], q.question, model, reranker, { nowMs: NOW });
      mlMsSum += m.queryMs;
      if (m.abstain) {
        mlFalseAbstain += 1;
        failures.push(`FALSE ABSTAIN on ${q.id} (${q.category}): "${q.question}" topScore=${m.topScore}`);
      }
      const mTop5 = m.articles.slice(0, 5);
      const mHits = mTop5.filter((a) => relSet.has(a.id)).length;
      const mDenom = Math.min(5, q.relevantIds.length);
      mlRecallSum += mDenom > 0 ? mHits / mDenom : 0;
      const mFirst = mTop5.findIndex((a) => relSet.has(a.id));
      if (mFirst >= 0) mlMrrSum += 1 / (mFirst + 1);
      const mDiv = titleClusterDiversity(mTop5);
      mlDivSum += mDiv;
      if (q.checkDiversity) mlElNinoDiv = mDiv;
      if (xling.includes(q) && mHits > 0) mlXlingHits += 1;
      if (mHits === 0) {
        failures.push(`MISS@5 on ${q.id} (${q.category}): "${q.question}" got [${mTop5.map((a) => a.id).join(', ')}]`);
      }
    }

    for (const q of oos) {
      const b = baselineRetrieve(EVAL_CORPUS, q.question, 5);
      baseMsSum += b.ms;
      if (b.hasHit) baseOosFp += 1;

      const m = retrieveForAsk(EVAL_CORPUS, [], q.question, model, reranker, { nowMs: NOW });
      mlMsSum += m.queryMs;
      if (m.abstain) {
        mlAbstainOos += 1;
      } else {
        mlOosFp += 1;
        failures.push(
          `OOS FALSE POSITIVE on ${q.id}: "${q.question}" top=${m.ranked[0]?.article.id} score=${m.topScore} feat=${JSON.stringify(m.ranked[0]?.features)}`,
        );
      }
    }

    const totalQ = EVAL_QUERIES.length;
    const metrics = {
      trainMs: Math.round(trainMs * 100) / 100,
      baseRecall5: baseRecallSum / inScope.length,
      mlRecall5: mlRecallSum / inScope.length,
      baseMrr: baseMrrSum / inScope.length,
      mlMrr: mlMrrSum / inScope.length,
      baseXlingRate: baseXlingHits / xling.length,
      mlXlingRate: mlXlingHits / xling.length,
      baseDiv: baseDivSum / inScope.length,
      mlDiv: mlDivSum / inScope.length,
      baseElNinoDiv,
      mlElNinoDiv,
      baseOosFpr: baseOosFp / oos.length,
      mlOosFpr: mlOosFp / oos.length,
      mlLocalAbstainRate: mlAbstainOos / oos.length,
      mlFalseAbstain,
      baseAvgMs: baseMsSum / totalQ,
      mlAvgMs: mlMsSum / totalQ,
    };

    console.log(`\n=== ZENA BRIEF IR EVAL (${EVAL_CORPUS.length} bilingual docs, ${EVAL_QUERIES.length} labeled queries) ===`);
    console.log(`Corpus train time (${EVAL_CORPUS.length} docs): ${metrics.trainMs.toFixed(2)} ms`);
    console.log(`Recall@5              | Baseline: ${(metrics.baseRecall5 * 100).toFixed(1)}% | zena-ir-v1: ${(metrics.mlRecall5 * 100).toFixed(1)}%`);
    console.log(`MRR                   | Baseline: ${metrics.baseMrr.toFixed(3)}   | zena-ir-v1: ${metrics.mlMrr.toFixed(3)}`);
    console.log(`Cross-Lingual Hit@5   | Baseline: ${(metrics.baseXlingRate * 100).toFixed(1)}% | zena-ir-v1: ${(metrics.mlXlingRate * 100).toFixed(1)}%`);
    console.log(`Avg Top-5 Diversity   | Baseline: ${(metrics.baseDiv * 100).toFixed(1)}% | zena-ir-v1: ${(metrics.mlDiv * 100).toFixed(1)}%`);
    console.log(`El Niño Dup Diversity | Baseline: ${(metrics.baseElNinoDiv * 100).toFixed(1)}% | zena-ir-v1: ${(metrics.mlElNinoDiv * 100).toFixed(1)}%`);
    console.log(`OOS False-Positive    | Baseline: ${(metrics.baseOosFpr * 100).toFixed(1)}% | zena-ir-v1: ${(metrics.mlOosFpr * 100).toFixed(1)}%`);
    console.log(`OOS Local Abstention  | Baseline: N/A     | zena-ir-v1: ${(metrics.mlLocalAbstainRate * 100).toFixed(1)}%`);
    console.log(`In-Scope False Abst.  | Baseline: N/A     | zena-ir-v1: ${metrics.mlFalseAbstain}/${inScope.length}`);
    console.log(`Avg Query Latency     | Baseline: ${metrics.baseAvgMs.toFixed(2)}ms | zena-ir-v1: ${metrics.mlAvgMs.toFixed(2)}ms`);

    if (failures.length > 0) {
      console.log('Eval diagnostics:\n' + failures.join('\n'));
    }

    assert.equal(metrics.mlOosFpr, 0, 'OOS false-positive rate must be 0%');
    assert.equal(metrics.mlLocalAbstainRate, 1, 'All OOS traps must abstain locally');
    assert.equal(metrics.mlFalseAbstain, 0, 'Zero legitimate Ethiopian queries may be falsely abstained');
    assert.equal(metrics.mlXlingRate, 1, 'All cross-lingual EN<->AM queries must hit in Top 5');
    assert.ok(metrics.mlRecall5 > metrics.baseRecall5, 'Hybrid ML Recall@5 must exceed baseline');
    assert.ok(metrics.mlMrr > metrics.baseMrr, 'Hybrid ML MRR must exceed baseline');
    assert.ok(metrics.mlElNinoDiv > metrics.baseElNinoDiv, 'MMR must improve El Niño duplicate diversity');
  });

  it('scales cleanly to 600 bilingual articles under <20ms avg query latency and <220KB serialized model', () => {
    const bigCorpus: Article[] = [];
    for (let i = 0; i < 600; i += 1) {
      const seed = EVAL_CORPUS[i % EVAL_CORPUS.length];
      bigCorpus.push({
        ...seed,
        id: `${seed.id}-clone-${i}`,
        publishedAt: hoursAgo((i % 160) + 0.5),
        title: i < EVAL_CORPUS.length ? seed.title : `${seed.title} briefing ${i}`,
        fullText: `${seed.snippet} Additional public news update ${i} covering Addis Ababa markets and regional reporting.`,
      });
    }

    clearRetrievalCache();
    const tTrain0 = performance.now();
    const bigModel = trainCorpusModel(bigCorpus, NOW);
    const bigTrainMs = performance.now() - tTrain0;
    const serializedBytes = Buffer.byteLength(JSON.stringify(bigModel), 'utf8');

    const reranker = createInitialRerankerState();
    // Measure warm cached query latency (normal serverless path after ingest populates doc cache).
    let warmQueryMs = 0;
    for (const q of EVAL_QUERIES) {
      const res = retrieveForAsk(bigCorpus, [], q.question, bigModel, reranker, { nowMs: NOW });
      warmQueryMs += res.queryMs;
    }
    const avgWarmQueryMs = warmQueryMs / EVAL_QUERIES.length;

    // Also measure 1 true cold query with empty cache (honest cold-start reporting!).
    clearRetrievalCache();
    const coldRes = retrieveForAsk(bigCorpus, [], EVAL_QUERIES[0].question, bigModel, reranker, { nowMs: NOW });

    console.log(`\n=== 600-ARTICLE SCALE BENCHMARK ===`);
    console.log(`Train time (600 docs cold): ${bigTrainMs.toFixed(2)} ms`);
    console.log(`Serialized model size:      ${(serializedBytes / 1024).toFixed(1)} KB (cap: 220 KB)`);
    console.log(`Cold 1st query (600 docs):  ${coldRes.queryMs.toFixed(2)} ms`);
    console.log(`Avg warm query (600 docs):  ${avgWarmQueryMs.toFixed(2)} ms (target: <20 ms)`);

    assert.ok(serializedBytes < 220_000, `CorpusModel JSON exceeded 220KB: ${serializedBytes}`);
    assert.ok(avgWarmQueryMs < 20, `Avg warm query latency exceeded 20ms: ${avgWarmQueryMs.toFixed(2)}ms`);
  });
});
