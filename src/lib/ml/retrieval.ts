import { getOfficialClass, getPublisherGroup } from '../source-catalog';
import { normalizeUrl } from '../fetcher';
import type { Article, AskRetrievalMeta, Lang } from '../sources';

export const ML_MODEL_VERSION = 'zena-ir-v1.0';
export const MAX_CONTEXT_ARTICLES = 42;
export const FEATURE_DIM = 7;

export const FEATURE_NAMES = [
  'bm25f',
  'conceptCosine',
  'ngramCosine',
  'pmiExpansion',
  'recencyDecay',
  'officialPrior',
  'clusterConsensus',
] as const;

export type FeedbackRating = 'helpful' | 'needs_work' | 'click';

// Bayesian prior weights: strong day-0 relevance + bounded online adaptation.
export const PRIOR_WEIGHTS: readonly number[] = [
  2.85, // bm25f
  2.15, // conceptCosine
  1.35, // ngramCosine
  1.05, // pmiExpansion
  0.55, // recencyDecay
  0.45, // officialPrior
  0.4,  // clusterConsensus
];
export const PRIOR_BIAS = -1.65;

const WEIGHT_BOUNDS: ReadonlyArray<readonly [number, number]> = [
  [1.8, 4.2],   // bm25f — always dominant lexical anchor
  [1.2, 3.4],   // conceptCosine — always dominant cross-lingual anchor
  [0.6, 2.4],   // ngramCosine — Amharic inflectional & spelling robustness
  [0.3, 1.8],   // pmiExpansion — corpus-learned associations
  [0.15, 1.1],  // recencyDecay
  [0.1, 0.95],  // officialPrior
  [0.05, 0.9],  // clusterConsensus
];
const BIAS_BOUNDS: readonly [number, number] = [-2.6, -0.9];

const BASE_LR = 0.22;
const L2_PRIOR_LAMBDA = 0.08;
const MAX_STEP_DELTA = 0.18;

// BM25F field weights & saturation hyperparameters.
const BM25_K1 = 1.35;
const FIELD_CONFIG = {
  title: { weight: 3.2, b: 0.72 },
  entities: { weight: 2.4, b: 0.55 },
  snippet: { weight: 1.6, b: 0.65 },
  body: { weight: 0.8, b: 0.75 },
} as const;

const RRF_K = 40;
const MMR_LAMBDA = 0.78;
const NEAR_DUP_PENALTY = 0.55;
const MAX_BODY_CHARS = 1200;
const MAX_DOC_CACHE_ENTRIES = 1200;
const MAX_TOKEN_DF_ENTRIES = 2600;
const MAX_NGRAM_DF_ENTRIES = 2600;
const MAX_PMI_TERMS = 260;
const MAX_PMI_NEIGHBORS = 4;
const MAX_SALIENT_PER_DOC = 16;

// Standard English + Amharic linguistic function words (zero trap words hardcoded!).
export const STOPWORDS = new Set([
  // English
  'in', 'to', 'on', 'is', 'it', 'at', 'us', 'do', 'of', 'by', 'as', 'or', 'an', 'we',
  'he', 'so', 'no', 'if', 'go', 'be', 'me', 'my', 'up', 'am', 'pm', 'vs',
  'the', 'and', 'who', 'are', 'was', 'for', 'how', 'why', 'did', 'has', 'have', 'any',
  'can', 'not', 'but', 'all', 'you', 'our', 'out', 'his', 'her', 'its', 'had', 'get',
  'got', 'new', 'now', 'old', 'see', 'way', 'may', 'too', 'use', 'yet', 'were', 'been',
  'will', 'would', 'could', 'should', 'what', 'when', 'where', 'which', 'that', 'this',
  'these', 'those', 'with', 'from', 'into', 'about', 'after', 'before', 'over', 'under',
  'more', 'most', 'some', 'such', 'than', 'then', 'them', 'they', 'their', 'there',
  'very', 'just', 'also', 'only', 'said', 'says', 'tell', 'does', 'did', 'won', 'best',
  'last', 'next', 'week', 'month', 'year', 'news', 'story', 'stories', 'recent', 'latest',
  'today', 'yesterday', 'happen', 'happened', 'ethiopia', 'ethiopian', 'give', 'explain',
  'update', 'updates', 'summarize', 'summary', 'top', 'report', 'reported', 'reports',
  'video', 'photo', 'breaking', 'alert', 'live', 'read', 'more', 'post', 'via',
  'status', 'situation', 'condition', 'conditions', 'system',
  'night', 'tonight', 'morning', 'afternoon', 'evening', 'day', 'days', 'time', 'times',
  'hour', 'hours', 'weeks', 'months', 'years', 'tomorrow', 'ago', 'gets', 'say', 'world',
  // Amharic (stored in homophone-folded form)
  'ምን', 'ማን', 'መቼ', 'የት', 'ለምን', 'እንዴት', 'ነው', 'ናቸው', 'ነበር', 'ነበሩ', 'አለ',
  'አሉ', 'የለም', 'ላይ', 'ውስጥ', 'ጋር', 'ስለ', 'እና', 'ወይም', 'ግን', 'ያለ', 'ይህ', 'ያ',
  'እነዚህ', 'ሁሉ', 'በቅርብ', 'ዛሬ', 'ትናንት', 'ትናንትና', 'ነገ', 'ማታ', 'ጠዋት', 'ሌሊት',
  'ዜና', 'ዜናዎች', 'ኢትዮጵያ', 'የኢትዮጵያ', 'ንገረኝ', 'አስረዳኝ', 'ሆነ', 'ሆኗል', 'ተባለ',
  'ተዘገበ', 'ሳምንት', 'ወር', 'አመት', 'ቀናት', 'ሰአት', 'በዚህ', 'ምንድን', 'አለም',
  'ወደ', 'እንደ', 'ከዚህ', 'በላይ', 'በታች', 'ጊዜ', 'ቀን', 'አጠቃልል', 'አጠቃልልልኝ', 'ዋና',
  'ተናገረ', 'ተናግረዋል', 'ተነገረ', 'ገለጸ', 'ገልጸዋል', 'አስታወቀ', 'አስታውቋል', 'ዘገበ', 'ተዘግቧል', 'ሲሉ', 'ሪፖርት', 'ሁኔታ',
]);

// Unambiguous Ethiopian news & macro acronyms ONLY (never interrogatives like "who"!).
export const STRONG_ACRONYMS = new Set([
  'nbe', 'esx', 'ecma', 'imf', 'gerd', 'etb', 'cbe', 'igad', 'telebirr',
  'safaricom', 'mpesa', 'fx', 'usd', 'gdp', 'cpi', 'vat', 'wmo', 'au', 'un',
  'fao', 'wfp', 'ena', 'ebc', 'dbe', 'awash', 'dashen', 'fxd', 'sbb', 'lc', 'chapa',
]);

// Case-sensitive uppercase-only acronyms that collide with common lowercase English words.
const CASE_SENSITIVE_WHO_RE = /(?:^|[^\p{L}])WHO(?![\p{L}])/u;

const ETHIOPIC_RE = /[\u1200-\u139F]/;
const LATIN_RE = /[a-z]/;
const YEAR_RE = /^(19|20)\d{2}$/;
const ASCII_ONLY_RE = /^[\x00-\x7F]*$/;
const ASCII_LOWER_ALNUM_RE = /^[a-z0-9-]+$/;
const POST_PREFIX_RE =
  /^(?:#?\s*(?:video[_\s-]*news|photo[_\s-]*news|news[_\s-]*alert|as[_\s-]*alert|live[_\s-]*update|etsa|breaking|urgent|update|alert|news|ሰበር(?:\s*ዜና)?)\s*[:\-|•·]*\s*)+/iu;

// Standard 7-order Ethiopic consonant row starts (0x1200..0x1350, excluding labialized blocks).
const STANDARD_FIDEL_BASES: readonly number[] = [
  0x1200, 0x1208, 0x1210, 0x1218, 0x1220, 0x1228, 0x1230, 0x1238,
  0x1240, 0x1260, 0x1268, 0x1270, 0x1278, 0x1280, 0x1290, 0x1298,
  0x12a0, 0x12a8, 0x12b8, 0x12c8, 0x12d0, 0x12d8, 0x12e0, 0x12e8,
  0x12f0, 0x1300, 0x1308, 0x1320, 0x1328, 0x1330, 0x1338, 0x1340,
  0x1348, 0x1350,
];
const STANDARD_FIDEL_BASE_SET = new Set(STANDARD_FIDEL_BASES);

const AM_PREFIXES = ['ስለ', 'እንደ', 'ወደ', 'እና', 'ከየ', 'በየ', 'ለየ', 'የ', 'በ', 'ለ', 'ከ'] as const;
const AM_SUFFIXES = ['ዎችን', 'ዎቹ', 'ዎች', 'ችን', 'ቸው', 'ና', 'ም', 'ን', 'ው', 'ዋ'] as const;

export interface ConceptDef {
  id: string;
  en: readonly string[]; // lowercased phrase or single token (boundary-safe!)
  am: readonly string[]; // Ethiopic phrase or single token (homophone-folded at init!)
}

const RAW_CONCEPTS: readonly ConceptDef[] = [
  {
    id: 'c:nbe',
    en: ['nbe', 'national bank', 'central bank', 'monetary policy', 'directive', 'directives', 'governor'],
    am: ['ብሔራዊ ባንክ', 'ብሄራዊ ባንክ', 'ማዕከላዊ ባንክ', 'የገንዘብ ፖሊሲ', 'መመሪያ', 'መመሪያዎች'],
  },
  {
    id: 'c:ecma',
    en: ['ecma', 'capital market authority', 'capital market', 'licensing', 'broker', 'brokers'],
    am: ['ካፒታል ገበያ', 'ካፒታል ማርኬት', 'ባለስልጣን', 'ደላላ'],
  },
  {
    id: 'c:esx',
    en: ['esx', 'securities exchange', 'stock exchange', 'stock', 'stocks', 'share', 'shares', 'equity', 'ipo', 'listing', 'listed', 'dividend'],
    am: ['ሰነደ መዋዕለ ንዋይ', 'ሰነደ ሙዓለ ንዋይ', 'አክሲዮን', 'አክሲዮኖች', 'ቦርሳ', 'የአክሲዮን ገበያ'],
  },
  {
    id: 'c:fx',
    en: ['fx', 'forex', 'foreign exchange', 'exchange rate', 'currency', 'foreign currency', 'hard currency', 'devaluation', 'birr', 'etb', 'dollar', 'usd', 'surrender', 'retention', 'parallel market', 'remittance', 'remittances'],
    am: ['ምንዛሬ', 'ውጭ ምንዛሬ', 'የውጭ ምንዛሬ', 'ምንዛሬ ተመን', 'ዶላር', 'ብር', 'ገንዘብ ልውውጥ', 'ሀዋላ', 'ሃዋላ'],
  },
  {
    id: 'c:fx_auction',
    en: ['fx auction', 'currency auction', 'forex auction', 'auction', 'bi-weekly auction', 'bid', 'bids'],
    am: ['ምንዛሬ ጨረታ', 'የውጭ ምንዛሬ ጨረታ', 'ጨረታ'],
  },
  {
    id: 'c:banking',
    en: ['bank', 'banks', 'banking', 'banker', 'bankers', 'lender', 'lenders', 'commercial bank', 'cbe', 'awash', 'dashen', 'abyssinia', 'wegagen', 'hibret', 'zemen', 'coopbank', 'deposit', 'deposits', 'liquidity', 'interbank'],
    am: ['ባንክ', 'ባንኮች', 'ንግድ ባንክ', 'ተቀማጭ', 'ገንዘብ', 'ፋይናንስ'],
  },
  {
    id: 'c:market',
    en: ['market', 'markets', 'marketplace', 'trading', 'traders', 'exchange', 'capital'],
    am: ['ገበያ', 'ገበያዎች', 'ግብይት'],
  },
  {
    id: 'c:credit',
    en: ['loan', 'loans', 'credit', 'lending', 'borrower', 'borrowers', 'interest rate', 'interest', 'collateral', 'microfinance', 'debt'],
    am: ['ብድር', 'ወለድ', 'የወለድ መጠን', 'ወለድ ምጣኔ', 'እዳ', 'ዕዳ', 'ማይክሮፋይናንስ'],
  },
  {
    id: 'c:bonds',
    en: ['bond', 'bonds', 'eurobond', 'eurobonds', 'treasury bill', 'treasury', 't-bill', 't-bills', 'yield', 'sovereign debt', 'restructuring'],
    am: ['ቦንድ', 'ዩሮ ቦንድ', 'ግምጃ ቤት ሰነድ', 'እዳ ሽግሽግ'],
  },
  {
    id: 'c:imf',
    en: ['imf', 'international monetary fund', 'world bank', 'macroeconomic', 'reform program', 'tranche', 'review'],
    am: ['አይኤምኤፍ', 'አለም አቀፍ የገንዘብ ድርጅት', 'ዓለም ባንክ', 'አለም ባንክ', 'ኢኮኖሚ ማሻሻያ'],
  },
  {
    id: 'c:inflation',
    en: ['inflation', 'cpi', 'consumer price', 'cost of living', 'price hike', 'prices', 'deflation'],
    am: ['ግሽበት', 'ዋጋ ግሽበት', 'የዋጋ ንረት', 'ዋጋ ንረት', 'የኑሮ ውድነት', 'ኑሮ ውድነት'],
  },
  {
    id: 'c:fuel',
    en: ['fuel', 'petrol', 'diesel', 'gasoline', 'pump price', 'subsidy', 'kerosene', 'oil'],
    am: ['ነዳጅ', 'ቤንዚን', 'ናፍታ', 'የነዳጅ ዋጋ', 'ድጎማ'],
  },
  {
    id: 'c:telecom',
    en: ['telecom', 'ethio telecom', 'safaricom', 'mobile network', '5g', '4g', 'broadband', 'fiber', 'tariff', 'spectrum'],
    am: ['ቴሌኮም', 'ኢትዮ ቴሌኮም', 'ሳፋሪኮም', 'ኔትወርክ', 'ኢንተርኔት'],
  },
  {
    id: 'c:fintech',
    en: ['telebirr', 'mpesa', 'm-pesa', 'chapa', 'fintech', 'mobile money', 'digital payment', 'payment', 'payments', 'ecommerce', 'wallet', 'qr'],
    am: ['ቴሌብር', 'ኤምፔሳ', 'ቻፓ', 'ዲጂታል ክፍያ', 'ሞባይል ገንዘብ', 'ክፍያ', 'ፋይንቴክ'],
  },
  {
    id: 'c:coffee',
    en: ['coffee', 'arabica', 'roaster', 'roasters', 'washed coffee', 'specialty coffee', 'ecta', 'beans'],
    am: ['ቡና', 'የቡና ምርት', 'የቡና ኤክስፖርት', 'ቡና ላኪዎች'],
  },
  {
    id: 'c:trade',
    en: ['export', 'exports', 'exporter', 'exporters', 'import', 'imports', 'importer', 'trade', 'customs', 'tariff', 'logistics', 'port', 'djibouti', 'corridor', 'warehouse'],
    am: ['ኤክስፖርት', 'ኢምፖርት', 'ወጪ ንግድ', 'ገቢ ንግድ', 'ንግድ', 'ጉምሩክ', 'ሎጂስቲክስ', 'ወደብ', 'ጅቡቲ'],
  },
  {
    id: 'c:tax',
    en: ['tax', 'taxes', 'taxation', 'tax collection', 'vat', 'excise', 'revenue', 'customs duty', 'budget', 'fiscal', 'ministry of finance'],
    am: ['ታክስ', 'ግብር', 'ገቢ', 'በጀት', 'ገንዘብ ሚኒስቴር', 'ተጨማሪ እሴት', 'አሰባሰብ'],
  },
  {
    id: 'c:startup',
    en: ['startup', 'startups', 'venture', 'seed round', 'funding', 'founder', 'tech', 'technology', 'ai', 'innovation', 'hub', 'software'],
    am: ['ስታርታፕ', 'ቴክኖሎጂ', 'ፈጠራ', 'ሶፍትዌር', 'ኢንቨስትመንት', 'ኢንቨስተር'],
  },
  {
    id: 'c:airline',
    en: ['ethiopian airlines', 'airline', 'aviation', 'airport', 'bole', 'flight', 'flights', 'cargo', 'aircraft', 'bishoftu airport'],
    am: ['አየር መንገድ', 'ኢትዮጵያ አየር መንገድ', 'አውሮፕላን', 'ኤርፖርት', 'ቦሌ', 'በረራ'],
  },
  {
    id: 'c:manufacturing',
    en: ['manufacturing', 'factory', 'industrial park', 'industry', 'bole lemi', 'textile', 'cement', 'steel', 'mining', 'gold', 'lithium'],
    am: ['ፋብሪካ', 'ኢንዱስትሪ', 'ማዕድን', 'ወርቅ', 'ሲሚንቶ', 'ምርት', 'ኢንዱስትሪ ፓርክ'],
  },
  {
    id: 'c:agriculture',
    en: ['agriculture', 'farmer', 'farmers', 'wheat', 'fertilizer', 'harvest', 'crop', 'crops', 'irrigation', 'livestock', 'food security'],
    am: ['ግብርና', 'አርሶ አደር', 'ስንዴ', 'ማዳበሪያ', 'ምርት', 'ሰብል', 'መስኖ'],
  },
  {
    id: 'c:energy',
    en: ['energy', 'electricity', 'power', 'hydropower', 'eep', 'grid', 'substation', 'megawatt', 'solar', 'geothermal', 'outage'],
    am: ['ኤሌክትሪክ', 'መብራት', 'ሀይል', 'ኃይል', 'ሜጋዋት', 'ፀሀይ ሀይል', 'ታዳሽ'],
  },
  {
    id: 'c:gerd',
    en: ['gerd', 'renaissance dam', 'nile', 'dam', 'turbine', 'filling', 'basin', 'egypt', 'sudan'],
    am: ['ህዳሴ ግድብ', 'ታላቁ ህዳሴ ግድብ', 'አባይ', 'ግድብ', 'ተርባይን', 'ግብጽ', 'ሱዳን'],
  },
  {
    id: 'c:climate',
    en: ['drought', 'flood', 'floods', 'flooding', 'el nino', 'rainfall', 'rain', 'climate', 'weather', 'wmo', 'landslide', 'earthquake', 'disaster'],
    am: ['ድርቅ', 'ጎርፍ', 'ዝናብ', 'አየር ንብረት', 'ኤል ኒኖ', 'ርዕደ መሬት', 'ናዳ', 'አደጋ'],
  },
  {
    id: 'c:health',
    en: ['health', 'hospital', 'outbreak', 'cholera', 'malaria', 'vaccine', 'disease', 'epidemic', 'clinic', 'medicine', 'moh', 'patients', 'measles', 'world health organization'],
    am: ['ጤና', 'ሆስፒታል', 'ወረርሽኝ', 'ኮሌራ', 'ወባ', 'ክትባት', 'በሽታ', 'መድሀኒት', 'መድሃኒት', 'ህክምና'],
  },
  {
    id: 'c:humanitarian',
    en: ['humanitarian', 'aid', 'refugee', 'refugees', 'displaced', 'displacement', 'idp', 'food aid', 'wfp', 'unhcr', 'relief'],
    am: ['ሰብአዊ', 'እርዳታ', 'ስደተኛ', 'ስደተኞች', 'ተፈናቃይ', 'ተፈናቃዮች', 'ድጋፍ'],
  },
  {
    id: 'c:politics',
    en: ['parliament', 'prime minister', 'abiy', 'cabinet', 'minister', 'ministry', 'election', 'elections', 'bill', 'law', 'reform', 'constitution', 'council'],
    am: ['ፓርላማ', 'ጠቅላይ ሚኒስትር', 'ሚኒስቴር', 'ሚኒስትር', 'ምርጫ', 'ህግ', 'ፖሊሲ', 'መንግስት', 'ምክር ቤት'],
  },
  {
    id: 'c:diplomacy',
    en: ['diplomacy', 'diplomatic', 'summit', 'african union', 'igad', 'treaty', 'embassy', 'foreign affairs', 'bilateral', 'mou', 'somalia', 'eritrea', 'kenya', 'uae'],
    am: ['ዲፕሎማሲ', 'አፍሪካ ህብረት', 'ስምምነት', 'ኤምባሲ', 'ውጭ ጉዳይ', 'ሶማሊያ', 'ኤርትራ', 'ኬንያ'],
  },
  {
    id: 'c:security',
    en: ['peace', 'ceasefire', 'conflict', 'security', 'military', 'army', 'endf', 'court', 'arrest', 'arrested', 'detained', 'prosecutor', 'tigray', 'amhara', 'oromia'],
    am: ['ሰላም', 'ጸጥታ', 'ግጭት', 'ጦርነት', 'መከላከያ', 'ፍርድ ቤት', 'እስር', 'ትግራይ', 'አማራ', 'ኦሮሚያ'],
  },
  {
    id: 'c:education',
    en: ['education', 'school', 'schools', 'university', 'universities', 'student', 'students', 'exam', 'curriculum', 'scholarship', 'teacher'],
    am: ['ትምህርት', 'ትምህርት ቤት', 'ዩኒቨርሲቲ', 'ተማሪ', 'ተማሪዎች', 'ፈተና', 'መምህር'],
  },
  {
    id: 'c:sports',
    en: ['football', 'soccer', 'marathon', 'athletics', 'athlete', 'premier league', 'ethiopian coffee fc', 'st george', 'tournament', 'championship', 'runner', 'stadium'],
    am: ['እግር ኳስ', 'ማራቶን', 'አትሌቲክስ', 'አትሌት', 'ፕሪሚየር ሊግ', 'ስፖርት', 'ውድድር', 'ሻምፒዮና'],
  },
  {
    id: 'c:housing',
    en: ['housing', 'real estate', 'rent', 'construction', 'corridor development', 'infrastructure', 'road', 'highway', 'railway', 'urban'],
    am: ['ቤት', 'ሪል እስቴት', 'ግንባታ', 'ኮሪደር ልማት', 'መንገድ', 'ባቡር', 'መሰረተ ልማት'],
  },
  {
    id: 'c:labor',
    en: ['salary', 'wage', 'wages', 'civil servant', 'employment', 'jobs', 'unemployment', 'labor', 'pension', 'strike'],
    am: ['ደመወዝ', 'ስራ እድል', 'ሰራተኛ', 'ጡረታ', 'ቅጥር'],
  },
];

interface CompiledConcept {
  id: string;
  enSingle: Set<string>;
  enPhrases: string[];
  amSingle: Set<string>;
  amPhrases: string[];
  allMemberTokens: Set<string>; // single + phrase sub-tokens for cross-lingual coverage checks
}

export interface PmiNeighbor {
  term: string;
  score: number;
}

export interface SourceSignalStats {
  count: number;
  officialRatio: number;
  avgRecency: number;
  avgTokenLen: number;
}

export interface CorpusModel {
  modelVersion: string;
  trainedAt: string;
  docCount: number;
  avgLenTitle: number;
  avgLenEntities: number;
  avgLenSnippet: number;
  avgLenBody: number;
  vocabSize: number;
  amharicNgramsCount: number;
  pmiEdgesCount: number;
  tokenDf: Record<string, number>;
  ngramDf: Record<string, number>;
  conceptDf: Record<string, number>;
  pmiLinks: Record<string, PmiNeighbor[]>;
  sourceStats: Record<string, SourceSignalStats>;
}

export interface OnlineRerankerState {
  modelVersion: string;
  weights: number[]; // length FEATURE_DIM
  bias: number;
  updates: number;
  helpfulCount: number;
  needsWorkCount: number;
  clickCount: number;
  lastUpdatedAt: string | null;
}

export interface ScoredDocFeatures {
  bm25f: number;
  conceptCosine: number;
  ngramCosine: number;
  pmiExpansion: number;
  recencyDecay: number;
  officialPrior: number;
  clusterConsensus: number;
  bm25fRaw: number;
  rrf: number;
  rrfNorm: number;
  logisticProb: number;
  finalScore: number;
  eligible: boolean;
  queryTokenCoverage: number;
  matchedNonYearTokens: number;
  matchedStrongAcronym: boolean;
  conceptHits: number;
}

export interface RetrievedDoc {
  article: Article;
  score: number;
  features: ScoredDocFeatures;
  featureVector: number[];
}

export interface RetrievalResult {
  articles: Article[]; // MMR-diversified ordered context window (most relevant first)
  ranked: RetrievedDoc[]; // full scored records for selected articles
  abstain: boolean;
  topScore: number;
  confidence: number;
  diversityRatio: number; // unique title clusters / top-K (<= 5)
  queryMs: number;
  candidatesScored: number;
  learningFeatures: number[]; // averaged normalized feature vector for online feedback
  meta: AskRetrievalMeta;
}

/**
 * Folds Amharic homophone rows while preserving vowel order, plus neutralizes
 * /ha/ (ሀ/ሃ/ሐ/ሓ/ኀ/ኃ -> ሀ) and /a/ (አ/ኣ/ዐ/ዓ/ኧ -> አ) which merge in modern Amharic.
 */
export function foldEthiopicHomophones(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    // ሐ..ሇ -> ሀ..ሇ
    if (cp >= 0x1210 && cp <= 0x1217) {
      const mapped = 0x1200 + (cp - 0x1210);
      out += mapped === 0x1203 ? '\u1200' : String.fromCodePoint(mapped);
    } else if (cp >= 0x1280 && cp <= 0x1287) {
      // ኀ..ኇ -> ሀ..ሇ
      const mapped = 0x1200 + (cp - 0x1280);
      out += mapped === 0x1203 ? '\u1200' : String.fromCodePoint(mapped);
    } else if (cp === 0x1203) {
      // ሃ -> ሀ
      out += '\u1200';
    } else if (cp >= 0x1220 && cp <= 0x1227) {
      // ሠ..ሧ -> ሰ..ሷ
      out += String.fromCodePoint(0x1230 + (cp - 0x1220));
    } else if (cp >= 0x12d0 && cp <= 0x12d6) {
      // ዐ..ዖ -> አ..ኦ
      const mapped = 0x12a0 + (cp - 0x12d0);
      out += mapped === 0x12a3 ? '\u12A0' : String.fromCodePoint(mapped);
    } else if (cp === 0x12a3 || cp === 0x12a7) {
      // ኣ / ኧ -> አ
      out += '\u12A0';
    } else if (cp >= 0x1340 && cp <= 0x1346) {
      // ፀ..ፆ -> ጸ..ጾ
      out += String.fromCodePoint(0x1338 + (cp - 0x1340));
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Converts a trailing 7th-order (-o) or 2nd-order (-u) standard Ethiopic Fidel
 * character to its 6th-order (sadis / base consonant) form.
 * Verified Unicode math: within standard 8-codepoint rows, order % 8 === 6 -> -1, order % 8 === 1 -> +4.
 */
function toSadisIfOrder(ch: string, order: 'o' | 'u'): string | null {
  const cp = ch.codePointAt(0);
  if (cp === undefined || cp < 0x1200 || cp > 0x1357) return null;
  const offset = cp - 0x1200;
  const base = 0x1200 + Math.floor(offset / 8) * 8;
  if (!STANDARD_FIDEL_BASE_SET.has(base)) return null;
  const mod = offset % 8;
  if (order === 'o' && mod === 6) return String.fromCodePoint(cp - 1);
  if (order === 'u' && mod === 1) return String.fromCodePoint(cp + 4);
  return null;
}

/** Emits normalized Amharic token plus cautious prefix/suffix/abugida stems. */
export function expandAmharicToken(raw: string): { normalized: string; stems: string[] } {
  const normalized = foldEthiopicHomophones(raw.normalize('NFKC'));
  const stems = new Set<string>();

  const stripSuffixForms = (word: string) => {
    const chars = Array.from(word);
    // Plural/accusative: ባንኮች -> ባንክ, ባንኮችን -> ባንክ
    if (chars.length >= 4 && chars[chars.length - 1] === 'ን' && chars[chars.length - 2] === 'ች') {
      const noN = chars.slice(0, -1).join('');
      stems.add(noN);
      const prev = chars[chars.length - 3];
      const sadis = toSadisIfOrder(prev, 'o');
      if (sadis && chars.length - 3 >= 2) {
        stems.add(chars.slice(0, -3).join('') + sadis);
      } else if (chars.length - 2 >= 3) {
        stems.add(chars.slice(0, -2).join(''));
      }
    }
    if (chars.length >= 3 && chars[chars.length - 1] === 'ች') {
      const prev = chars[chars.length - 2];
      const sadis = toSadisIfOrder(prev, 'o');
      if (sadis && chars.length >= 3) {
        stems.add(chars.slice(0, -2).join('') + sadis);
      }
    }
    if (chars.length >= 4 && chars[chars.length - 1] === 'ቹ' && chars[chars.length - 2] === 'ች') {
      // handled cleanly by char ngrams as well
    }

    // Explicit suffix list
    for (const suf of AM_SUFFIXES) {
      if (word.endsWith(suf)) {
        const minRemain = suf === 'ው' || suf === 'ዋ' || suf === 'ን' ? 2 : 3;
        const remain = word.slice(0, word.length - suf.length);
        const remainChars = Array.from(remain);
        if (remainChars.length >= minRemain) {
          stems.add(remain);
          // Handle stacked plural+accusative e.g. ባንኮችን -> ባንኮች -> ባንክ
          if (suf === 'ን' && remainChars.length >= 3 && remainChars[remainChars.length - 1] === 'ች') {
            const sadis = toSadisIfOrder(remainChars[remainChars.length - 2], 'o');
            if (sadis) stems.add(remainChars.slice(0, -2).join('') + sadis);
          }
          // Handle definite -ው on sadis+u e.g. ግሽበቱን -> ግሽበቱ -> ግሽበት
          if (suf === 'ን' && remainChars.length >= 3) {
            const sadis = toSadisIfOrder(remainChars[remainChars.length - 1], 'u');
            if (sadis) stems.add(remainChars.slice(0, -1).join('') + sadis);
          }
          break;
        }
      }
    }

    // Trailing 2nd-order (-u) definite article: ባንኩ -> ባንክ, ግሽበቱ -> ግሽበት, ነዳጁ -> ነዳጅ
    if (chars.length >= 3) {
      const sadis = toSadisIfOrder(chars[chars.length - 1], 'u');
      if (sadis) {
        stems.add(chars.slice(0, -1).join('') + sadis);
      }
    }
  };

  stripSuffixForms(normalized);

  // Prefix stripping (only when stem stays >= 3 Ethiopic chars).
  for (const pre of AM_PREFIXES) {
    if (normalized.startsWith(pre)) {
      const remain = normalized.slice(pre.length);
      if (Array.from(remain).length >= 3) {
        stems.add(remain);
        stripSuffixForms(remain);
        break;
      }
    }
  }

  stems.delete(normalized);
  return { normalized, stems: [...stems].filter((s) => Array.from(s).length >= 2 && !STOPWORDS.has(s)) };
}

/** Safe English lightweight suffix stemmer preserving strong acronyms & short words. */
export function stemEnglish(token: string): string {
  if (token.length <= 3 || STRONG_ACRONYMS.has(token) || /^\d+$/.test(token)) return token;
  let w = token;
  if (w.length >= 5 && w.endsWith('ies')) {
    return `${w.slice(0, -3)}y`;
  }
  if (w.length >= 8 && w.endsWith('tions')) {
    w = w.slice(0, -5);
  } else if (w.length >= 7 && w.endsWith('tion')) {
    w = w.slice(0, -4);
  } else if (w.length >= 8 && w.endsWith('ments')) {
    w = w.slice(0, -5);
  } else if (w.length >= 7 && w.endsWith('ment')) {
    w = w.slice(0, -4);
  } else if (w.length >= 6 && w.endsWith('ers')) {
    w = w.slice(0, -3);
  } else if (w.length >= 5 && w.endsWith('er') && !w.endsWith('eer') && !w.endsWith('ier')) {
    w = w.slice(0, -2);
  } else if (w.length >= 6 && w.endsWith('ing')) {
    w = w.slice(0, -3);
  } else if (w.length >= 5 && w.endsWith('ed')) {
    w = w.slice(0, -2);
  } else if (w.length >= 5 && /(?:s|x|z|ch|sh)es$/.test(w)) {
    w = w.slice(0, -2);
  } else if (w.length >= 4 && w.endsWith('s') && !/(?:ss|us|is)$/.test(w)) {
    w = w.slice(0, -1);
  }
  if (w.length >= 5 && w.endsWith('e') && !w.endsWith('ee')) {
    w = w.slice(0, -1);
  }
  // Collapse simple doubled consonant created by stripping -ing/-ed (e.g. banning -> ban).
  if (w.length >= 4 && w[w.length - 1] === w[w.length - 2] && /[bdfglmnprt]/.test(w[w.length - 1])) {
    w = w.slice(0, -1);
  }
  return w.length >= 2 ? w : token;
}

const COMPILED_CONCEPTS: readonly CompiledConcept[] = RAW_CONCEPTS.map((def) => {
  const enSingle = new Set<string>();
  const enPhrases: string[] = [];
  const allMemberTokens = new Set<string>();
  for (const raw of def.en) {
    const clean = foldLatinDiacritics(raw.toLowerCase().trim());
    if (clean.includes(' ')) {
      enPhrases.push(clean);
      for (const part of clean.split(/\s+/)) {
        if (part) {
          allMemberTokens.add(part);
          allMemberTokens.add(stemEnglish(part));
        }
      }
    } else {
      const st = stemEnglish(clean);
      enSingle.add(clean);
      enSingle.add(st);
      allMemberTokens.add(clean);
      allMemberTokens.add(st);
    }
  }
  const amSingle = new Set<string>();
  const amPhrases: string[] = [];
  for (const raw of def.am) {
    const clean = foldEthiopicHomophones(raw.normalize('NFKC').trim());
    if (clean.includes(' ')) {
      amPhrases.push(clean);
      for (const part of clean.split(/\s+/)) {
        if (!part) continue;
        const exp = expandAmharicToken(part);
        allMemberTokens.add(exp.normalized);
        for (const s of exp.stems) allMemberTokens.add(s);
      }
    } else {
      const exp = expandAmharicToken(clean);
      amSingle.add(exp.normalized);
      allMemberTokens.add(exp.normalized);
      for (const s of exp.stems) {
        amSingle.add(s);
        allMemberTokens.add(s);
      }
    }
  }
  return { id: def.id, enSingle, enPhrases, amSingle, amPhrases, allMemberTokens };
});

export interface AnalyzedText {
  exactTokens: string[];
  tokenWeights: Map<string, number>; // exact = 1.0, stem = 0.78
  ngrams: Map<string, number>;       // char 2/3-gram (Ethiopic) or 4-gram (Latin)
  concepts: Map<string, number>;     // concept ID counts
  conceptCoveredTokens: Set<string>; // query tokens mapped into each matched concept (for OOS gating!)
  normalizedWords: string[];         // clean non-stopword sequence
  length: number;
}

function isAsciiOnly(s: string): boolean {
  return ASCII_ONLY_RE.test(s);
}

function addWeight(map: Map<string, number>, key: string, weight: number): void {
  map.set(key, (map.get(key) ?? 0) + weight);
}

function extractSubwordNgrams(token: string, isEthiopic: boolean, out: Map<string, number>): void {
  if (isEthiopic) {
    // Strip ASCII digits/punctuation so mixed tokens like "የ2030" never generate fake Ethiopic n-grams.
    if (/\d/.test(token)) return;
    const len = token.length; // BMP Ethiopic U+1200..U+139F fits 1 UTF-16 code unit per char.
    if (len < 3) return;
    for (let i = 0; i <= len - 2; i += 1) {
      addWeight(out, `a:${token.slice(i, i + 2)}`, 0.75);
    }
    for (let i = 0; i <= len - 3; i += 1) {
      addWeight(out, `a:${token.slice(i, i + 3)}`, 1.0);
    }
  } else if (token.length >= 5 && LATIN_RE.test(token) && !STRONG_ACRONYMS.has(token)) {
    const len = token.length;
    for (let i = 0; i <= len - 4; i += 1) {
      addWeight(out, `e:${token.slice(i, i + 4)}`, 0.75);
    }
  }
}

/** Strips combining marks on Latin text (e.g. Niño -> Nino) without altering Ethiopic. */
function foldLatinDiacritics(word: string): string {
  if (ASCII_LOWER_ALNUM_RE.test(word) || ETHIOPIC_RE.test(word)) return word;
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC');
}

function cleanInputText(text: string): string {
  const base = isAsciiOnly(text) ? text : text.normalize('NFKC');
  return base
    .replace(POST_PREFIX_RE, ' ')
    .replace(/['’]s\b/gi, '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[_]+/g, ' ');
}

function splitRawWords(text: string): string[] {
  const cleaned = cleanInputText(text).toLowerCase();
  const parts = isAsciiOnly(cleaned)
    ? cleaned.split(/[^a-z0-9-]+/)
    : cleaned.split(/[^\p{L}\p{N}-]+/u);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    let t = parts[i];
    if (!t) continue;
    if (t.charCodeAt(0) === 45 || t.charCodeAt(t.length - 1) === 45) {
      t = t.replace(/^-+|-+$/g, '');
      if (!t) continue;
    }
    const folded = foldLatinDiacritics(t);
    // Split Ethiopic prefixes attached to digits (e.g. "የ2030" -> "የ", "2030") so years hit YEAR_RE cleanly.
    if (!ASCII_LOWER_ALNUM_RE.test(folded) && ETHIOPIC_RE.test(folded) && /\d/.test(folded)) {
      const chunks = folded.match(/[\u1200-\u139F]+|\d+|[^\u1200-\u139F\d]+/g);
      if (chunks) {
        for (const ch of chunks) out.push(ch);
        continue;
      }
    }
    out.push(folded);
  }
  return out;
}

export function analyzeText(text: string): AnalyzedText {
  // Check all-caps "WHO" before lowercasing so interrogatives ("Who won...") never trigger World Health Org.
  const hasUppercaseWho = CASE_SENSITIVE_WHO_RE.test(text);
  const rawWords = splitRawWords(text);
  const exactTokens: string[] = [];
  const tokenWeights = new Map<string, number>();
  const ngrams = new Map<string, number>();
  const concepts = new Map<string, number>();
  const conceptCoveredTokens = new Set<string>();
  const normalizedWords: string[] = [];
  const amPhraseWords: string[] = [];
  const enPhraseWords: string[] = [];
  let hasEthiopic = false;
  let hasLatin = false;

  if (hasUppercaseWho) {
    concepts.set('c:health', 1);
  }

  for (let i = 0; i < rawWords.length; i += 1) {
    const raw = rawWords[i];
    const isEthiopic = !ASCII_LOWER_ALNUM_RE.test(raw) && ETHIOPIC_RE.test(raw);

    if (isEthiopic) {
      hasEthiopic = true;
      const exp = expandAmharicToken(raw);
      amPhraseWords.push(exp.normalized);
      const charLen = exp.normalized.length;
      if (STOPWORDS.has(exp.normalized) || charLen < 2) continue;
      if (charLen < 3 && exp.stems.length === 0) continue;

      exactTokens.push(exp.normalized);
      normalizedWords.push(exp.normalized);
      addWeight(tokenWeights, exp.normalized, 1.0);
      extractSubwordNgrams(exp.normalized, true, ngrams);

      for (const stem of exp.stems) {
        if (STOPWORDS.has(stem)) continue;
        addWeight(tokenWeights, stem, 0.78);
        if (stem.length >= 3) {
          extractSubwordNgrams(stem, true, ngrams);
        }
      }
    } else {
      hasLatin = true;
      enPhraseWords.push(raw);
      if (STOPWORDS.has(raw)) continue;
      const isStrong = STRONG_ACRONYMS.has(raw);
      if (!isStrong && raw.length < 2) continue;
      if (!isStrong && /^\d+$/.test(raw) && !YEAR_RE.test(raw)) continue;

      const stemmed = stemEnglish(raw);
      exactTokens.push(raw);
      normalizedWords.push(raw);
      addWeight(tokenWeights, raw, 1.0);
      if (stemmed !== raw && !STOPWORDS.has(stemmed)) {
        addWeight(tokenWeights, stemmed, 0.8);
      }
      // Also split hyphenated compounds ("flood-prone", "micro-loan", "m-pesa") so sub-terms match cleanly.
      if (raw.includes('-')) {
        const parts = raw.split('-');
        for (let p = 0; p < parts.length; p += 1) {
          const sub = parts[p];
          if (!sub || (sub.length < 2 && !STRONG_ACRONYMS.has(sub)) || STOPWORDS.has(sub)) continue;
          const subStem = stemEnglish(sub);
          addWeight(tokenWeights, sub, 0.9);
          enPhraseWords.push(sub);
          if (subStem !== sub && !STOPWORDS.has(subStem)) {
            addWeight(tokenWeights, subStem, 0.72);
          }
        }
      }
      extractSubwordNgrams(raw, false, ngrams);
    }
  }

  // Boundary-safe concept projection (skips inactive script branch for speed!).
  const enJoined = hasLatin ? ` ${enPhraseWords.join(' ')} ` : '';
  const amJoined = hasEthiopic ? ` ${amPhraseWords.join(' ')} ` : '';

  for (let i = 0; i < COMPILED_CONCEPTS.length; i += 1) {
    const concept = COMPILED_CONCEPTS[i];
    let hits = 0;
    if (hasLatin) {
      for (const kw of concept.enSingle) {
        if (tokenWeights.has(kw)) {
          hits += 1;
          conceptCoveredTokens.add(kw);
        }
      }
      if (concept.enPhrases.length > 0 && enJoined.length > 2) {
        for (const phrase of concept.enPhrases) {
          if (enJoined.includes(` ${phrase} `)) {
            hits += 1;
            for (const part of phrase.split(' ')) {
              if (tokenWeights.has(part)) conceptCoveredTokens.add(part);
            }
          }
        }
      }
    }
    if (hasEthiopic) {
      for (const kw of concept.amSingle) {
        if (tokenWeights.has(kw)) {
          hits += 1;
          conceptCoveredTokens.add(kw);
        }
      }
      if (concept.amPhrases.length > 0 && amJoined.length > 2) {
        for (const phrase of concept.amPhrases) {
          if (
            amJoined.includes(` ${phrase} `) ||
            amJoined.includes(` የ${phrase} `) ||
            amJoined.includes(` በ${phrase} `) ||
            amJoined.includes(` ለ${phrase} `) ||
            amJoined.includes(` ከ${phrase} `)
          ) {
            hits += 1;
            for (const part of phrase.split(' ')) {
              if (tokenWeights.has(part)) conceptCoveredTokens.add(part);
            }
          }
        }
      }
    }
    if (hits > 0) {
      concepts.set(concept.id, 1);
    }
  }

  return {
    exactTokens,
    tokenWeights,
    ngrams,
    concepts,
    conceptCoveredTokens,
    normalizedWords,
    length: Math.max(1, exactTokens.length),
  };
}

interface PrecomputedDoc {
  sig: string;
  titleA: AnalyzedText;
  titleTokenSet: Set<string>;
  entA: AnalyzedText;
  snippetA: AnalyzedText;
  bodyA: AnalyzedText | null;
  docConcepts: Map<string, number>;
  docConceptSet: Set<string>;
  docNgrams: Map<string, number>;
  hasBody: boolean;
  cachedNormKey?: string;
  cachedNgramNormSq?: number;
  cachedConceptNormSq?: number;
}

interface DerivedModelIdfs {
  normKey: string;
  defaultTokenIdf: number;
  defaultNgramIdf: number;
  defaultConceptIdf: number;
  tokenIdfs: Map<string, number>;
  ngramIdfs: Map<string, number>;
  conceptIdfs: Map<string, number>;
}

const modelIdfCache = new WeakMap<CorpusModel, DerivedModelIdfs>();

function getDerivedIdfs(model: CorpusModel): DerivedModelIdfs {
  const existing = modelIdfCache.get(model);
  if (existing) return existing;
  const tokenIdfs = new Map<string, number>();
  for (const [k, df] of Object.entries(model.tokenDf)) {
    tokenIdfs.set(k, computeIdf(df, model.docCount));
  }
  const ngramIdfs = new Map<string, number>();
  for (const [k, df] of Object.entries(model.ngramDf)) {
    ngramIdfs.set(k, computeIdf(df, model.docCount));
  }
  const conceptIdfs = new Map<string, number>();
  for (const [k, df] of Object.entries(model.conceptDf)) {
    conceptIdfs.set(k, computeIdf(df, model.docCount));
  }
  const derived: DerivedModelIdfs = {
    normKey: `${model.trainedAt}:${model.docCount}`,
    defaultTokenIdf: computeIdf(0, model.docCount),
    defaultNgramIdf: computeIdf(1, model.docCount),
    defaultConceptIdf: computeIdf(1, model.docCount),
    tokenIdfs,
    ngramIdfs,
    conceptIdfs,
  };
  modelIdfCache.set(model, derived);
  return derived;
}

function fastCosine(
  qMap: Map<string, number>,
  qNorm: number,
  dMap: Map<string, number>,
  dNormSq: number,
  idfMap: Map<string, number>,
  defaultIdf: number,
): number {
  if (qNorm <= 0 || dNormSq <= 0 || qMap.size === 0 || dMap.size === 0) return 0;
  let dot = 0;
  for (const [k, qv] of qMap) {
    const dw = dMap.get(k);
    if (dw !== undefined) {
      const idf = idfMap.get(k) ?? defaultIdf;
      dot += qv * dw * idf;
    }
  }
  if (dot <= 0) return 0;
  return clamp(dot / (qNorm * Math.sqrt(dNormSq)), 0, 1);
}

const globalDocCache = globalThis as typeof globalThis & {
  zenaIrDocCache?: Map<string, PrecomputedDoc>;
};
const docCache: Map<string, PrecomputedDoc> = (globalDocCache.zenaIrDocCache ??= new Map());

function getPrecomputedDoc(doc: Article): PrecomputedDoc {
  const entText = `${(doc.entities ?? []).join(' ')} ${doc.badge ?? ''} ${doc.regulator ?? ''}`;
  const bodyLen = doc.fullText ? Math.min(doc.fullText.length, MAX_BODY_CHARS) : 0;
  const sig = `${doc.title.length}:${doc.snippet.length}:${bodyLen}:${entText.length}:${doc.title.slice(0, 24)}`;
  const cached = docCache.get(doc.id);
  if (cached && cached.sig === sig) {
    return cached;
  }

  const titleA = analyzeText(doc.title);
  const entA = analyzeText(entText);
  const snippetA = analyzeText(doc.snippet);
  const bodyA = bodyLen > 0 ? analyzeText(doc.fullText!.slice(0, MAX_BODY_CHARS)) : null;
  const docConcepts = mergeMaps(
    bodyA ? [titleA.concepts, entA.concepts, snippetA.concepts, bodyA.concepts] : [titleA.concepts, entA.concepts, snippetA.concepts],
  );
  const docNgrams = mergeMaps(
    bodyA ? [titleA.ngrams, snippetA.ngrams, bodyA.ngrams] : [titleA.ngrams, snippetA.ngrams],
  );
  const entry: PrecomputedDoc = {
    sig,
    titleA,
    titleTokenSet: new Set(titleA.tokenWeights.keys()),
    entA,
    snippetA,
    bodyA,
    docConcepts,
    docConceptSet: new Set(docConcepts.keys()),
    docNgrams,
    hasBody: bodyA !== null,
  };

  if (docCache.size >= MAX_DOC_CACHE_ENTRIES) {
    // Evict oldest ~25% cleanly to keep warm serverless heap tiny.
    let drop = Math.floor(MAX_DOC_CACHE_ENTRIES / 4);
    for (const k of docCache.keys()) {
      docCache.delete(k);
      drop -= 1;
      if (drop <= 0) break;
    }
  }
  docCache.set(doc.id, entry);
  return entry;
}

/** Clears the in-memory precomputed document analysis cache (useful for cold-start benchmarks). */
export function clearRetrievalCache(): void {
  docCache.clear();
}

/** Deduplicates articles by ID and ensures safe HTTP(S) URLs. */
export function deduplicateArticles(latest: Article[], history: Article[]): Article[] {
  const byId = new Map<string, Article>();
  for (const a of [...latest, ...history]) {
    const cleanUrl = normalizeUrl(a.url);
    if (!cleanUrl || !a.id || !a.title) continue;
    byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
  }
  return [...byId.values()].sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id),
  );
}

/** BM25+ smoothed IDF with safe handling for unseen singleton tokens. */
function computeIdf(df: number, docCount: number): number {
  const n = Math.max(1, docCount);
  const safeDf = Math.max(0, Math.min(n, df));
  return Math.log(1 + (n - safeDf + 0.5) / (safeDf + 0.5));
}

function tokenIdf(model: CorpusModel, token: string): number {
  const df = model.tokenDf[token];
  // Tokens absent from df>=2 map are either singletons (df=1) or OOV (df=0 -> max IDF).
  return computeIdf(df ?? 0, model.docCount);
}

function ngramIdf(model: CorpusModel, ngram: string): number {
  const df = model.ngramDf[ngram];
  return computeIdf(df ?? 1, model.docCount);
}

function conceptIdf(model: CorpusModel, conceptId: string): number {
  const df = model.conceptDf[conceptId];
  return computeIdf(df ?? 1, model.docCount);
}

function capDfMap(counts: Map<string, number>, maxEntries: number, minDf: number): Record<string, number> {
  const filtered = [...counts.entries()].filter(([, df]) => df >= minDf);
  // Keep highest-DF>=2 entries up to cap (rare singletons already get max smoothed IDF!).
  filtered.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out: Record<string, number> = {};
  for (const [key, val] of filtered.slice(0, maxEntries)) {
    out[key] = val;
  }
  return out;
}

/**
 * Unsupervised automatic corpus training:
 * Learns BM25F field-length norms, IDF statistics for tokens / Ethiopic+Latin n-grams /
 * bilingual concepts, smoothed PPMI co-occurrence associations, and per-source telemetry.
 */
export function trainCorpusModel(articles: Article[], nowMs: number = Date.now()): CorpusModel {
  const docs = deduplicateArticles(articles, []);
  const n = docs.length;
  const trainedAt = new Date(nowMs).toISOString();

  if (n === 0) {
    return {
      modelVersion: ML_MODEL_VERSION,
      trainedAt,
      docCount: 0,
      avgLenTitle: 8,
      avgLenEntities: 2,
      avgLenSnippet: 18,
      avgLenBody: 60,
      vocabSize: 0,
      amharicNgramsCount: 0,
      pmiEdgesCount: 0,
      tokenDf: {},
      ngramDf: {},
      conceptDf: {},
      pmiLinks: {},
      sourceStats: {},
    };
  }

  let sumTitle = 0;
  let sumEntities = 0;
  let sumSnippet = 0;
  let sumBody = 0;

  const tokenDfMap = new Map<string, number>();
  const ngramDfMap = new Map<string, number>();
  const conceptDfMap = new Map<string, number>();
  const allVocab = new Set<string>();
  const amNgrams = new Set<string>();

  const docSalientTerms: string[][] = [];
  const sourceAgg = new Map<string, { count: number; official: number; sumRecency: number; sumLen: number }>();

  for (const doc of docs) {
    const pDoc = getPrecomputedDoc(doc);
    const { titleA, entA, snippetA, bodyA } = pDoc;

    sumTitle += titleA.length;
    sumEntities += entA.length;
    sumSnippet += snippetA.length;
    sumBody += bodyA ? bodyA.length : snippetA.length;

    const docTokens = new Set<string>();
    const docNgrams = new Set<string>();
    const docConcepts = new Set<string>();

    for (const a of bodyA ? [titleA, entA, snippetA, bodyA] : [titleA, entA, snippetA]) {
      for (const tok of a.tokenWeights.keys()) {
        docTokens.add(tok);
        allVocab.add(tok);
      }
      for (const ng of a.ngrams.keys()) {
        docNgrams.add(ng);
        if (ng.startsWith('a:')) amNgrams.add(ng);
      }
      for (const cid of a.concepts.keys()) {
        docConcepts.add(cid);
      }
    }

    for (const tok of docTokens) tokenDfMap.set(tok, (tokenDfMap.get(tok) ?? 0) + 1);
    for (const ng of docNgrams) ngramDfMap.set(ng, (ngramDfMap.get(ng) ?? 0) + 1);
    for (const cid of docConcepts) conceptDfMap.set(cid, (conceptDfMap.get(cid) ?? 0) + 1);

    // Collect salient terms from title + entities + snippet for PPMI co-occurrence learning.
    const salient = new Set<string>();
    for (const tok of titleA.exactTokens) {
      if (!YEAR_RE.test(tok) && (STRONG_ACRONYMS.has(tok) || Array.from(tok).length >= 3)) salient.add(tok);
    }
    for (const tok of entA.exactTokens) {
      if (!YEAR_RE.test(tok) && (STRONG_ACRONYMS.has(tok) || Array.from(tok).length >= 3)) salient.add(tok);
    }
    for (const tok of snippetA.exactTokens) {
      if (salient.size >= MAX_SALIENT_PER_DOC) break;
      if (!YEAR_RE.test(tok) && (STRONG_ACRONYMS.has(tok) || Array.from(tok).length >= 3)) salient.add(tok);
    }
    docSalientTerms.push([...salient].slice(0, MAX_SALIENT_PER_DOC));

    // Per-source signal stats
    const pubMs = Date.parse(doc.publishedAt);
    const ageHours = Number.isNaN(pubMs) ? 168 : Math.max(0, nowMs - pubMs) / 3_600_000;
    const recency = Math.exp(-ageHours / 48);
    const prev = sourceAgg.get(doc.sourceId) ?? { count: 0, official: 0, sumRecency: 0, sumLen: 0 };
    prev.count += 1;
    if (doc.isOfficial) prev.official += 1;
    prev.sumRecency += recency;
    prev.sumLen += titleA.length + snippetA.length;
    sourceAgg.set(doc.sourceId, prev);
  }

  // Compute discounted Positive Pointwise Mutual Information (PPMI) co-occurrence graph.
  const maxAllowedDf = Math.max(3, Math.floor(n * 0.4));
  const cooc = new Map<string, Map<string, number>>();
  const eligiblePmi = new Set<string>();

  for (const [tok, df] of tokenDfMap) {
    if (df >= 2 && df <= maxAllowedDf) eligiblePmi.add(tok);
  }

  for (const terms of docSalientTerms) {
    const filtered = terms.filter((t) => eligiblePmi.has(t));
    for (let i = 0; i < filtered.length; i += 1) {
      const u = filtered[i];
      for (let j = i + 1; j < filtered.length; j += 1) {
        const v = filtered[j];
        if (u === v) continue;
        let uMap = cooc.get(u);
        if (!uMap) {
          uMap = new Map();
          cooc.set(u, uMap);
        }
        uMap.set(v, (uMap.get(v) ?? 0) + 1);
        let vMap = cooc.get(v);
        if (!vMap) {
          vMap = new Map();
          cooc.set(v, vMap);
        }
        vMap.set(u, (vMap.get(u) ?? 0) + 1);
      }
    }
  }

  const pmiCandidates: Array<{ term: string; peak: number; neighbors: PmiNeighbor[] }> = [];
  for (const [u, nbrMap] of cooc) {
    const dfU = tokenDfMap.get(u) ?? 0;
    if (dfU < 2) continue;
    const neighbors: PmiNeighbor[] = [];
    for (const [v, cUV] of nbrMap) {
      if (cUV < 2) continue;
      const dfV = tokenDfMap.get(v) ?? 0;
      if (dfV < 2) continue;
      const rawPmi = Math.log2((cUV * n) / (dfU * dfV));
      if (rawPmi <= 0.35) continue;
      // Church-Hanks frequency discount prevents rare coincidences from dominating.
      const discount = cUV / (cUV + 1);
      const score = Math.round(rawPmi * discount * 1000) / 1000;
      neighbors.push({ term: v, score });
    }
    if (neighbors.length === 0) continue;
    neighbors.sort((a, b) => b.score - a.score || a.term.localeCompare(b.term));
    const top = neighbors.slice(0, MAX_PMI_NEIGHBORS);
    pmiCandidates.push({ term: u, peak: top[0].score, neighbors: top });
  }

  pmiCandidates.sort((a, b) => b.peak - a.peak || a.term.localeCompare(b.term));
  const pmiLinks: Record<string, PmiNeighbor[]> = {};
  let pmiEdgesCount = 0;
  for (const item of pmiCandidates.slice(0, MAX_PMI_TERMS)) {
    pmiLinks[item.term] = item.neighbors;
    pmiEdgesCount += item.neighbors.length;
  }

  const sourceStats: Record<string, SourceSignalStats> = {};
  for (const [sid, s] of sourceAgg) {
    sourceStats[sid] = {
      count: s.count,
      officialRatio: Math.round((s.official / s.count) * 1000) / 1000,
      avgRecency: Math.round((s.sumRecency / s.count) * 1000) / 1000,
      avgTokenLen: Math.round((s.sumLen / s.count) * 10) / 10,
    };
  }

  const minDf = n >= 8 ? 2 : 1;
  return {
    modelVersion: ML_MODEL_VERSION,
    trainedAt,
    docCount: n,
    avgLenTitle: Math.max(1, Math.round((sumTitle / n) * 100) / 100),
    avgLenEntities: Math.max(1, Math.round((sumEntities / n) * 100) / 100),
    avgLenSnippet: Math.max(1, Math.round((sumSnippet / n) * 100) / 100),
    avgLenBody: Math.max(1, Math.round((sumBody / n) * 100) / 100),
    vocabSize: allVocab.size,
    amharicNgramsCount: amNgrams.size,
    pmiEdgesCount,
    tokenDf: capDfMap(tokenDfMap, MAX_TOKEN_DF_ENTRIES, minDf),
    ngramDf: capDfMap(ngramDfMap, MAX_NGRAM_DF_ENTRIES, minDf),
    conceptDf: capDfMap(conceptDfMap, 128, 1),
    pmiLinks,
    sourceStats,
  };
}

export function createInitialRerankerState(): OnlineRerankerState {
  return {
    modelVersion: ML_MODEL_VERSION,
    weights: [...PRIOR_WEIGHTS],
    bias: PRIOR_BIAS,
    updates: 0,
    helpfulCount: 0,
    needsWorkCount: 0,
    clickCount: 0,
    lastUpdatedAt: null,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function sigmoid(z: number): number {
  if (z >= 18) return 1;
  if (z <= -18) return 0;
  return 1 / (1 + Math.exp(-z));
}

export function validateCorpusModel(value: unknown): value is CorpusModel {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.modelVersion === ML_MODEL_VERSION &&
    typeof obj.trainedAt === 'string' &&
    typeof obj.docCount === 'number' &&
    Number.isFinite(obj.docCount) &&
    obj.docCount >= 0 &&
    typeof obj.avgLenTitle === 'number' &&
    typeof obj.tokenDf === 'object' &&
    obj.tokenDf !== null &&
    typeof obj.ngramDf === 'object' &&
    obj.ngramDf !== null &&
    typeof obj.conceptDf === 'object' &&
    obj.conceptDf !== null &&
    typeof obj.pmiLinks === 'object' &&
    obj.pmiLinks !== null
  );
}

export function validateRerankerState(value: unknown): value is OnlineRerankerState {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.modelVersion !== ML_MODEL_VERSION) return false;
  if (!Array.isArray(obj.weights) || obj.weights.length !== FEATURE_DIM) return false;
  if (!obj.weights.every((w) => typeof w === 'number' && Number.isFinite(w))) return false;
  if (typeof obj.bias !== 'number' || !Number.isFinite(obj.bias)) return false;
  if (typeof obj.updates !== 'number' || !Number.isFinite(obj.updates) || obj.updates < 0) return false;
  return true;
}

export function sanitizeFeatureVector(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== FEATURE_DIM) return null;
  const out: number[] = [];
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isFinite(item)) return null;
    out.push(clamp(item, 0, 1));
  }
  return out;
}

/**
 * Online L2-prior-anchored Logistic Regression SGD update.
 * Label: helpful/click -> y=1, needs_work -> y=0.
 * Bayesian anchor toward PRIOR_WEIGHTS + hard box bounds guarantee noisy or
 * adversarial clicks can never invert lexical/concept ranking.
 */
export function updateWeightsFromFeedback(
  current: OnlineRerankerState,
  features: readonly number[],
  rating: FeedbackRating,
  nowMs: number = Date.now(),
): OnlineRerankerState {
  const safeFeatures = sanitizeFeatureVector(features);
  if (!safeFeatures) return current;

  const y = rating === 'needs_work' ? 0 : 1;
  const sampleWeight = rating === 'click' ? 0.45 : rating === 'needs_work' ? 0.85 : 1.0;

  let logit = current.bias;
  for (let i = 0; i < FEATURE_DIM; i += 1) {
    logit += current.weights[i] * safeFeatures[i];
  }
  const p = sigmoid(logit);
  const err = y - p;
  const eta = (BASE_LR / Math.sqrt(1 + current.updates * 0.04)) * sampleWeight;

  const nextWeights = current.weights.map((w, i) => {
    const grad = err * safeFeatures[i] - L2_PRIOR_LAMBDA * (w - PRIOR_WEIGHTS[i]);
    const delta = clamp(eta * grad, -MAX_STEP_DELTA, MAX_STEP_DELTA);
    const [lo, hi] = WEIGHT_BOUNDS[i];
    return Math.round(clamp(w + delta, lo, hi) * 10_000) / 10_000;
  });

  const biasGrad = err - L2_PRIOR_LAMBDA * (current.bias - PRIOR_BIAS);
  const nextBias =
    Math.round(clamp(current.bias + clamp(eta * biasGrad * 0.5, -0.08, 0.08), BIAS_BOUNDS[0], BIAS_BOUNDS[1]) * 10_000) /
    10_000;

  return {
    modelVersion: ML_MODEL_VERSION,
    weights: nextWeights,
    bias: nextBias,
    updates: current.updates + 1,
    helpfulCount: current.helpfulCount + (rating === 'helpful' ? 1 : 0),
    needsWorkCount: current.needsWorkCount + (rating === 'needs_work' ? 1 : 0),
    clickCount: current.clickCount + (rating === 'click' ? 1 : 0),
    lastUpdatedAt: new Date(nowMs).toISOString(),
  };
}

function idfCosine(
  qMap: Map<string, number>,
  dMap: Map<string, number>,
  idfFn: (k: string) => number,
): number {
  if (qMap.size === 0 || dMap.size === 0) return 0;
  let dot = 0;
  let qNormSq = 0;
  let dNormSq = 0;

  for (const [k, qw] of qMap) {
    const idf = idfFn(k);
    const qv = qw * idf;
    qNormSq += qv * qv;
    const dw = dMap.get(k);
    if (dw !== undefined) {
      dot += qv * (dw * idf);
    }
  }
  if (dot <= 0) return 0;
  for (const [k, dw] of dMap) {
    const idf = idfFn(k);
    const dv = dw * idf;
    dNormSq += dv * dv;
  }
  const denom = Math.sqrt(qNormSq) * Math.sqrt(dNormSq);
  return denom > 0 ? clamp(dot / denom, 0, 1) : 0;
}

function jaccardSets(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function mergeMaps(maps: Map<string, number>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of maps) {
    for (const [k, v] of m) {
      out.set(k, (out.get(k) ?? 0) + v);
    }
  }
  return out;
}

interface CandidatePrecomp {
  article: Article;
  titleTokens: Set<string>;
  concepts: Set<string>;
  features: ScoredDocFeatures;
  featureVector: number[];
}

export interface RetrieveOptions {
  maxContext?: number;
  nowMs?: number;
  mmrLambda?: number;
}

/**
 * Full hybrid bilingual retrieval pipeline:
 * 1) Multi-field BM25F + EN<->AM concept cosine + Ethiopic/Latin subword n-gram cosine
 *    + corpus-learned PPMI expansion + temporal recency + official prior + cluster consensus
 * 2) Reciprocal Rank Fusion (k=40) blended with online L2-anchored logistic scorer
 * 3) Calibrated multi-evidence abstention gate (0-token local refusal for off-topic queries)
 * 4) Maximal Marginal Relevance (MMR, lambda=0.78) diversity reranking
 */
export function retrieveForAsk(
  latest: Article[],
  history: Article[],
  question: string,
  providedModel?: CorpusModel | null,
  providedReranker?: OnlineRerankerState | null,
  opts: RetrieveOptions = {},
): RetrievalResult {
  const t0 = performance.now();
  const nowMs = opts.nowMs ?? Date.now();
  const maxContext = opts.maxContext ?? MAX_CONTEXT_ARTICLES;
  const mmrLambda = opts.mmrLambda ?? MMR_LAMBDA;

  const docs = deduplicateArticles(latest, history);
  const model =
    providedModel && validateCorpusModel(providedModel) && providedModel.docCount > 0
      ? providedModel
      : trainCorpusModel(docs, nowMs);
  const reranker =
    providedReranker && validateRerankerState(providedReranker)
      ? providedReranker
      : createInitialRerankerState();

  const qA = analyzeText(question);
  const emptyVec = new Array<number>(FEATURE_DIM).fill(0);

  if (docs.length === 0 || (qA.tokenWeights.size === 0 && qA.concepts.size === 0)) {
    const queryMs = Math.round((performance.now() - t0) * 100) / 100;
    return {
      articles: [],
      ranked: [],
      abstain: true,
      topScore: 0,
      confidence: 0,
      diversityRatio: 1,
      queryMs,
      candidatesScored: docs.length,
      learningFeatures: emptyVec,
      meta: {
        engine: 'zena-ir-v1',
        modelVersion: model.modelVersion,
        topScore: 0,
        confidence: 0,
        diversityRatio: 1,
        corpusTrainedAt: model.trainedAt,
        abstainedLocally: true,
        queryMs,
        candidatesScored: docs.length,
        contextSelected: 0,
      },
    };
  }

  // Unique canonical query tokens (exact terms only for coverage denominator so stems don't double-count).
  const queryCanonical = [...new Set(qA.exactTokens)];
  const queryTermWeights = new Map<string, number>();
  let totalQueryWeight = 0;
  let queryTermsInCorpus = 0;
  for (const tok of queryCanonical) {
    const w = tokenIdf(model, tok);
    queryTermWeights.set(tok, w);
    totalQueryWeight += w;
    if ((model.tokenDf[tok] ?? 0) >= 2) queryTermsInCorpus += 1;
  }
  const hasMultipleTokens = queryCanonical.length >= 2;

  // Map each canonical query token to its allowed surface/stem match keys.
  const canonicalMatchKeys = queryCanonical.map((tok) => {
    const keys = new Set<string>([tok]);
    if (ETHIOPIC_RE.test(tok)) {
      const exp = expandAmharicToken(tok);
      keys.add(exp.normalized);
      for (const s of exp.stems) keys.add(s);
    } else {
      keys.add(stemEnglish(tok));
    }
    return {
      tok,
      keys,
      idf: queryTermWeights.get(tok) ?? 1,
      isYear: YEAR_RE.test(tok),
      isStrongAcronym: STRONG_ACRONYMS.has(tok),
    };
  });

  // Expand query with corpus-learned PPMI neighbor terms.
  const pmiExpanded = new Map<string, number>();
  for (const tok of queryCanonical) {
    const neighbors = model.pmiLinks[tok];
    if (!neighbors) continue;
    for (const nbr of neighbors) {
      if (qA.tokenWeights.has(nbr.term)) continue;
      const w = clamp(nbr.score / 4.0, 0, 1);
      const prev = pmiExpanded.get(nbr.term) ?? 0;
      if (w > prev) pmiExpanded.set(nbr.term, w);
    }
  }
  let pmiNormDenom = 0;
  for (const [term, w] of pmiExpanded) {
    pmiNormDenom += w * tokenIdf(model, term);
  }

  // Pass 1: score every document across lexical, concept, subword n-gram, PPMI, recency, official signals.
  const pre: Array<{
    article: Article;
    titleTokenSet: Set<string>;
    concepts: Set<string>;
    bm25fRaw: number;
    bm25f: number;
    conceptCosine: number;
    ngramCosine: number;
    pmiExpansion: number;
    recencyDecay: number;
    officialPrior: number;
    eligible: boolean;
    queryTokenCoverage: number;
    matchedNonYearTokens: number;
    matchedStrongAcronym: boolean;
    conceptHits: number;
  }> = [];

  // Map non-year canonical tokens to whether they are covered by any query concept (for cross-lingual OOS gating).
  const conceptIdfByToken = new Map<string, number>();
  let totalNonYearTokens = 0;
  let conceptKnownNonYearTokens = 0;
  for (const qItem of canonicalMatchKeys) {
    if (qItem.isYear) continue;
    totalNonYearTokens += 1;
    let coveredByConcept = false;
    for (const k of qItem.keys) {
      if (qA.conceptCoveredTokens.has(k)) {
        coveredByConcept = true;
        break;
      }
    }
    conceptIdfByToken.set(qItem.tok, coveredByConcept ? 1 : 0);
    if (coveredByConcept) conceptKnownNonYearTokens += 1;
  }
  const allQueryTokensInDomain = totalNonYearTokens > 0 && conceptKnownNonYearTokens === totalNonYearTokens;

  const derived = getDerivedIdfs(model);
  // Precompute query IDF-weighted vectors & norms once (avoids 600x redundant Math.log()!).
  const qConceptWeighted = new Map<string, number>();
  let qConceptNormSq = 0;
  for (const [cid, qw] of qA.concepts) {
    const idf = derived.conceptIdfs.get(cid) ?? derived.defaultConceptIdf;
    const qv = qw * idf;
    qConceptWeighted.set(cid, qv);
    qConceptNormSq += qv * qv;
  }
  const qConceptNorm = Math.sqrt(qConceptNormSq);

  const qNgramWeighted = new Map<string, number>();
  let qNgramNormSq = 0;
  for (const [ng, qw] of qA.ngrams) {
    const idf = derived.ngramIdfs.get(ng) ?? derived.defaultNgramIdf;
    const qv = qw * idf;
    qNgramWeighted.set(ng, qv);
    qNgramNormSq += qv * qv;
  }
  const qNgramNorm = Math.sqrt(qNgramNormSq);

  const activeConcepts = COMPILED_CONCEPTS.filter((c) => qA.concepts.has(c.id));

  for (const doc of docs) {
    const pDoc = getPrecomputedDoc(doc);
    const { titleA, titleTokenSet, entA, snippetA, bodyA, docConcepts, docConceptSet, docNgrams } = pDoc;

    if (pDoc.cachedNormKey !== derived.normKey) {
      let cSq = 0;
      for (const [cid, dw] of docConcepts) {
        const dv = dw * (derived.conceptIdfs.get(cid) ?? derived.defaultConceptIdf);
        cSq += dv * dv;
      }
      let nSq = 0;
      for (const [ng, dw] of docNgrams) {
        const dv = dw * (derived.ngramIdfs.get(ng) ?? derived.defaultNgramIdf);
        nSq += dv * dv;
      }
      pDoc.cachedConceptNormSq = cSq;
      pDoc.cachedNgramNormSq = nSq;
      pDoc.cachedNormKey = derived.normKey;
    }

    // 1) Multi-field BM25F
    let bm25fRaw = 0;
    let matchedWeight = 0;
    let semanticMatchedWeight = 0;
    let matchedNonYearTokens = 0;
    let matchedStrongAcronym = false;
    let matchedExactPrimary = false;
    let nonYearTotalWeight = 0;

    for (const qItem of canonicalMatchKeys) {
      if (!qItem.isYear) nonYearTotalWeight += qItem.idf;
      let tfTitle = 0;
      let tfEnt = 0;
      let tfSnip = 0;
      let tfBody = 0;

      for (const k of qItem.keys) {
        const wT = titleA.tokenWeights.get(k);
        if (wT && wT > tfTitle) tfTitle = wT;
        const wE = entA.tokenWeights.get(k);
        if (wE && wE > tfEnt) tfEnt = wE;
        const wS = snippetA.tokenWeights.get(k);
        if (wS && wS > tfSnip) tfSnip = wS;
        if (bodyA) {
          const wB = bodyA.tokenWeights.get(k);
          if (wB && wB > tfBody) tfBody = wB;
        }
      }

      const normTitle = tfTitle / (1 - FIELD_CONFIG.title.b + FIELD_CONFIG.title.b * (titleA.length / model.avgLenTitle));
      const normEnt = tfEnt / (1 - FIELD_CONFIG.entities.b + FIELD_CONFIG.entities.b * (entA.length / model.avgLenEntities));
      const normSnip = tfSnip / (1 - FIELD_CONFIG.snippet.b + FIELD_CONFIG.snippet.b * (snippetA.length / model.avgLenSnippet));
      const normBody = bodyA
        ? tfBody / (1 - FIELD_CONFIG.body.b + FIELD_CONFIG.body.b * (bodyA.length / model.avgLenBody))
        : 0;

      const pseudoTf =
        FIELD_CONFIG.title.weight * normTitle +
        FIELD_CONFIG.entities.weight * normEnt +
        FIELD_CONFIG.snippet.weight * normSnip +
        FIELD_CONFIG.body.weight * normBody;

      if (pseudoTf > 0) {
        const tfFactor = (pseudoTf * (BM25_K1 + 1)) / (pseudoTf + BM25_K1);
        bm25fRaw += qItem.idf * tfFactor;
        matchedWeight += qItem.idf;
        if (!qItem.isYear) {
          semanticMatchedWeight += qItem.idf;
          matchedNonYearTokens += 1;
          matchedExactPrimary = true;
        }
        if (qItem.isStrongAcronym) matchedStrongAcronym = true;
      }
    }
    const bm25f = clamp(bm25fRaw / (bm25fRaw + 4.8), 0, 1);
    const queryTokenCoverage = totalQueryWeight > 0 ? clamp(matchedWeight / totalQueryWeight, 0, 1) : 0;

    // 2) Cross-lingual EN<->AM Concept Cosine + Joint Query Concept Coverage
    const conceptCosine = fastCosine(
      qConceptWeighted,
      qConceptNorm,
      docConcepts,
      pDoc.cachedConceptNormSq ?? 0,
      derived.conceptIdfs,
      derived.defaultConceptIdf,
    );
    let conceptHits = 0;
    for (const cid of qA.concepts.keys()) {
      if (docConcepts.has(cid)) conceptHits += 1;
    }

    // Account for query tokens mapped to concepts (single OR phrase tokens!) present in THIS document.
    let conceptAndLexWeight = semanticMatchedWeight;
    if (conceptHits > 0) {
      for (const qItem of canonicalMatchKeys) {
        if (qItem.isYear || conceptIdfByToken.get(qItem.tok) !== 1) continue;
        let alreadyLexMatched = false;
        for (const k of qItem.keys) {
          if (titleA.tokenWeights.has(k) || entA.tokenWeights.has(k) || snippetA.tokenWeights.has(k) || (bodyA ? bodyA.tokenWeights.has(k) : false)) {
            alreadyLexMatched = true;
            break;
          }
        }
        if (!alreadyLexMatched) {
          const tokInDocConcept = activeConcepts.some((c) => {
            if (!docConceptSet.has(c.id)) return false;
            for (const k of qItem.keys) {
              if (c.allMemberTokens.has(k)) return true;
            }
            return false;
          });
          if (tokInDocConcept) conceptAndLexWeight += qItem.idf;
        }
      }
    }
    const semanticCoverage = nonYearTotalWeight > 0 ? clamp(conceptAndLexWeight / nonYearTotalWeight, 0, 1) : 0;

    // 3) Subword Character N-gram Cosine (Ethiopic 2/3-grams + Latin 4-grams)
    const ngramCosine = fastCosine(
      qNgramWeighted,
      qNgramNorm,
      docNgrams,
      pDoc.cachedNgramNormSq ?? 0,
      derived.ngramIdfs,
      derived.defaultNgramIdf,
    );

    // 4) Unsupervised PPMI Expansion Score
    let pmiDot = 0;
    if (pmiNormDenom > 0) {
      for (const [term, w] of pmiExpanded) {
        const hitT = titleA.tokenWeights.has(term) ? 1.0 : 0;
        const hitE = entA.tokenWeights.has(term) ? 0.9 : 0;
        const hitS = snippetA.tokenWeights.has(term) ? 0.75 : 0;
        const best = Math.max(hitT, hitE, hitS);
        if (best > 0) {
          pmiDot += best * w * (derived.tokenIdfs.get(term) ?? derived.defaultTokenIdf);
        }
      }
    }
    const pmiExpansion = pmiNormDenom > 0 ? clamp((pmiDot / pmiNormDenom) * 1.4, 0, 1) : 0;

    // 5) Temporal Recency Decay (only meaningful when there is topical match!)
    const pubMs = Date.parse(doc.publishedAt);
    const ageHours = Number.isNaN(pubMs) ? 168 : Math.max(0, nowMs - pubMs) / 3_600_000;
    const rawRecency = Math.exp(-ageHours / 48);

    // 6) Multi-evidence relevance eligibility gate (strictly >50% IDF semantic coverage blocks single-word OOV traps,
    // while allowing cross-lingual multi-concept queries when 100% of query tokens map to known domain concepts!).
    const strongConceptMatch =
      conceptHits >= 1 &&
      conceptCosine >= 0.3 &&
      (semanticCoverage >= 0.55 ||
        (conceptHits >= 2 && semanticCoverage >= 0.38) ||
        (allQueryTokensInDomain && conceptCosine >= 0.45));
    const strongSingleToken =
      !hasMultipleTokens && matchedNonYearTokens >= 1 && (bm25fRaw >= 1.2 || ngramCosine >= 0.28);
    const strongMultiToken =
      hasMultipleTokens &&
      ((matchedNonYearTokens >= 2 && queryTokenCoverage >= 0.38) ||
        (matchedStrongAcronym && matchedNonYearTokens >= 1 && bm25fRaw >= 1.8) ||
        (matchedExactPrimary && ngramCosine >= 0.3 && bm25fRaw >= 2.2));
    // PPMI expansion is a ranking booster — never let 1 low-coverage word + its PMI neighbors
    // hijack an out-of-scope multi-token query (e.g. generic word inside a holiday greeting cluster).
    const strongPmiMatch =
      pmiExpansion >= 0.42 &&
      queryTermsInCorpus >= 1 &&
      (hasMultipleTokens
        ? matchedNonYearTokens >= 2 || (queryTokenCoverage >= 0.45 && (matchedNonYearTokens >= 1 || conceptHits >= 1))
        : matchedNonYearTokens >= 1 || conceptHits >= 1);

    const eligible = strongConceptMatch || strongSingleToken || strongMultiToken || strongPmiMatch;
    const hasTopical = eligible || bm25fRaw > 0 || (conceptCosine > 0 && semanticCoverage >= 0.45);

    pre.push({
      article: doc,
      titleTokenSet,
      concepts: docConceptSet,
      bm25fRaw,
      bm25f,
      conceptCosine,
      ngramCosine,
      pmiExpansion,
      recencyDecay: hasTopical ? rawRecency : 0,
      officialPrior: getOfficialClass(doc.sourceId) === 'primary_regulator' && hasTopical ? 1 : 0,
      eligible,
      queryTokenCoverage,
      matchedNonYearTokens,
      matchedStrongAcronym,
      conceptHits,
    });
  }

  // Pass 2: compute clusterConsensus on top topical candidates (avoids O(N*40) set churn on 600 identical matches).
  const topicalPool = pre.filter((p) => p.eligible).sort((a, b) => b.bm25f + b.conceptCosine - (a.bm25f + a.conceptCosine));
  const consensusSource = topicalPool.length > 0 ? topicalPool.slice(0, 24) : pre.filter((p) => p.bm25f > 0 || p.conceptCosine > 0).slice(0, 16);
  const consensusMap = new Map<string, number>();

  for (let idx = 0; idx < topicalPool.length && idx < 96; idx += 1) {
    const item = topicalPool[idx];
    const sources = new Set<string>([getPublisherGroup(item.article.sourceId)]);
    for (let p = 0; p < consensusSource.length; p += 1) {
      const peer = consensusSource[p];
      if (getPublisherGroup(peer.article.sourceId) === getPublisherGroup(item.article.sourceId)) continue;
      if (sources.size >= 4) break;
      const tSim = jaccardSets(item.titleTokenSet, peer.titleTokenSet);
      if (tSim >= 0.28) {
        sources.add(peer.article.sourceId);
      } else if (tSim >= 0.16 && jaccardSets(item.concepts, peer.concepts) >= 0.45) {
        sources.add(peer.article.sourceId);
      }
    }
    consensusMap.set(item.article.id, clamp((sources.size - 1) / 3, 0, 1));
  }

  // Pass 3: Reciprocal Rank Fusion (3 retrieval channels: BM25F, Concept, Subword+PMI)
  const rrfScores = new Map<string, number>();
  const rankListA = [...pre].filter((p) => p.bm25f > 0).sort((a, b) => b.bm25f - a.bm25f);
  const rankListB = [...pre].filter((p) => p.conceptCosine > 0).sort((a, b) => b.conceptCosine - a.conceptCosine);
  const rankListC = [...pre]
    .filter((p) => p.ngramCosine + 0.5 * p.pmiExpansion > 0)
    .sort((a, b) => b.ngramCosine + 0.5 * b.pmiExpansion - (a.ngramCosine + 0.5 * a.pmiExpansion));

  for (const list of [rankListA, rankListB, rankListC]) {
    for (let i = 0; i < list.length; i += 1) {
      const id = list[i].article.id;
      rrfScores.set(id, (rrfScores.get(id) ?? 0) + 1 / (RRF_K + i + 1));
    }
  }
  const maxTheoreticalRrf = 3 / (RRF_K + 1);

  // Pass 4: Learned logistic probability + blended finalScore
  const candidates: CandidatePrecomp[] = pre.map((item) => {
    const clusterConsensus = consensusMap.get(item.article.id) ?? 0;
    const featureVector = [
      Math.round(item.bm25f * 10000) / 10000,
      Math.round(item.conceptCosine * 10000) / 10000,
      Math.round(item.ngramCosine * 10000) / 10000,
      Math.round(item.pmiExpansion * 10000) / 10000,
      Math.round(item.recencyDecay * 10000) / 10000,
      item.officialPrior,
      Math.round(clusterConsensus * 10000) / 10000,
    ];
    let logit = reranker.bias;
    for (let i = 0; i < FEATURE_DIM; i += 1) {
      logit += reranker.weights[i] * featureVector[i];
    }
    const logisticProb = sigmoid(logit);
    const rrf = rrfScores.get(item.article.id) ?? 0;
    const rrfNorm = clamp(rrf / maxTheoreticalRrf, 0, 1);
    const finalScore = clamp(0.62 * logisticProb + 0.38 * rrfNorm, 0, 1);

    return {
      article: item.article,
      titleTokens: item.titleTokenSet,
      concepts: item.concepts,
      featureVector,
      features: {
        bm25f: featureVector[0],
        conceptCosine: featureVector[1],
        ngramCosine: featureVector[2],
        pmiExpansion: featureVector[3],
        recencyDecay: featureVector[4],
        officialPrior: featureVector[5],
        clusterConsensus: featureVector[6],
        bm25fRaw: Math.round(item.bm25fRaw * 1000) / 1000,
        rrf: Math.round(rrf * 10000) / 10000,
        rrfNorm: Math.round(rrfNorm * 10000) / 10000,
        logisticProb: Math.round(logisticProb * 10000) / 10000,
        finalScore: Math.round(finalScore * 10000) / 10000,
        eligible: item.eligible,
        queryTokenCoverage: Math.round(item.queryTokenCoverage * 1000) / 1000,
        matchedNonYearTokens: item.matchedNonYearTokens,
        matchedStrongAcronym: item.matchedStrongAcronym,
        conceptHits: item.conceptHits,
      },
    };
  });

  // Sort eligible candidates first; check abstention gate before MMR.
  const eligible = candidates
    .filter((c) => c.features.eligible)
    .sort(
      (a, b) =>
        b.features.finalScore - a.features.finalScore ||
        b.article.publishedAt.localeCompare(a.article.publishedAt) ||
        a.article.id.localeCompare(b.article.id),
    );

  const topCandidate = eligible[0];
  const abstain = !topCandidate || topCandidate.features.finalScore < 0.34;

  if (abstain) {
    const queryMs = Math.round((performance.now() - t0) * 100) / 100;
    const peakNonEligible = [...candidates].sort((a, b) => b.features.finalScore - a.features.finalScore)[0];
    const rawTop = peakNonEligible ? peakNonEligible.features.finalScore : 0;
    return {
      articles: [],
      ranked: [],
      abstain: true,
      topScore: Math.round(rawTop * 1000) / 1000,
      confidence: Math.round(clamp(rawTop * 0.45, 0, 0.28) * 1000) / 1000,
      diversityRatio: 1,
      queryMs,
      candidatesScored: docs.length,
      learningFeatures: peakNonEligible ? peakNonEligible.featureVector : emptyVec,
      meta: {
        engine: 'zena-ir-v1',
        modelVersion: model.modelVersion,
        topScore: Math.round(rawTop * 1000) / 1000,
        confidence: Math.round(clamp(rawTop * 0.45, 0, 0.28) * 1000) / 1000,
        diversityRatio: 1,
        corpusTrainedAt: model.trainedAt,
        abstainedLocally: true,
        queryMs,
        candidatesScored: docs.length,
        contextSelected: 0,
      },
    };
  }

  // Pass 5: Incremental O(K * M) MMR diversity reranking (maintains running maxSim[] & nearDup[]).
  const selected: CandidatePrecomp[] = [];
  const pool = eligible.slice(0, Math.min(eligible.length, maxContext * 3));
  const m = pool.length;
  const used = new Uint8Array(m);
  const maxSimArr = new Float64Array(m);
  const nearDupArr = new Uint8Array(m);
  const limit = Math.min(maxContext, m);

  for (let step = 0; step < limit; step += 1) {
    let bestIdx = -1;
    let bestMmr = -Infinity;

    for (let i = 0; i < m; i += 1) {
      if (used[i]) continue;
      const cand = pool[i];
      const mmrScore =
        mmrLambda * cand.features.finalScore -
        (1 - mmrLambda) * maxSimArr[i] -
        (nearDupArr[i] ? NEAR_DUP_PENALTY : 0);

      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    used[bestIdx] = 1;
    const picked = pool[bestIdx];
    selected.push(picked);

    if (step + 1 < limit) {
      for (let i = 0; i < m; i += 1) {
        if (used[i]) continue;
        const cand = pool[i];
        const titleSim = jaccardSets(cand.titleTokens, picked.titleTokens);
        const conceptSim = jaccardSets(cand.concepts, picked.concepts);
        const sim = 0.65 * titleSim + 0.35 * conceptSim;
        if (sim > maxSimArr[i]) maxSimArr[i] = sim;
        if (titleSim >= 0.62) nearDupArr[i] = 1;
      }
    }
  }

  // Compute Top-5 diversity ratio (unique title clusters / K).
  const topK = selected.slice(0, Math.min(5, selected.length));
  const clusters: Set<string>[] = [];
  for (const item of topK) {
    const matchedCluster = clusters.find((c) => jaccardSets(c, item.titleTokens) >= 0.6);
    if (!matchedCluster) {
      clusters.push(new Set(item.titleTokens));
    }
  }
  const diversityRatio = topK.length > 0 ? Math.round((clusters.length / topK.length) * 1000) / 1000 : 1;

  // Compact learning feature summary = mean of top 3 selected docs.
  const topForLearning = selected.slice(0, Math.min(3, selected.length));
  const learningFeatures = emptyVec.slice();
  for (const item of topForLearning) {
    for (let i = 0; i < FEATURE_DIM; i += 1) {
      learningFeatures[i] += item.featureVector[i];
    }
  }
  for (let i = 0; i < FEATURE_DIM; i += 1) {
    learningFeatures[i] = Math.round((learningFeatures[i] / topForLearning.length) * 10_000) / 10_000;
  }

  // Calibrated confidence in [0.35, 0.99] blending top score + multi-evidence strength.
  const topScore = Math.round(topCandidate.features.finalScore * 1000) / 1000;
  const rawConf =
    0.55 * topCandidate.features.finalScore +
    0.25 * Math.max(topCandidate.features.queryTokenCoverage, topCandidate.features.conceptCosine) +
    0.2 * topCandidate.features.logisticProb;
  const confidence = Math.round(clamp(rawConf, 0.35, 0.99) * 1000) / 1000;
  const queryMs = Math.round((performance.now() - t0) * 100) / 100;

  return {
    articles: selected.map((s) => s.article),
    ranked: selected.map((s) => ({
      article: s.article,
      score: s.features.finalScore,
      features: s.features,
      featureVector: s.featureVector,
    })),
    abstain: false,
    topScore,
    confidence,
    diversityRatio,
    queryMs,
    candidatesScored: docs.length,
    learningFeatures,
    meta: {
      engine: 'zena-ir-v1',
      modelVersion: model.modelVersion,
      topScore,
      confidence,
      diversityRatio,
      corpusTrainedAt: model.trainedAt,
      abstainedLocally: false,
      queryMs,
      candidatesScored: docs.length,
      contextSelected: selected.length,
      learningFeatures,
    },
  };
}
