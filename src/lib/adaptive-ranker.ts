import { getPublisherGroup } from './source-catalog';
import {
  REGULATORS,
  SOURCES,
  type Lang,
  type NewsSource,
  type Regulator,
  type Story,
  type Topic,
} from './sources';
import { getTelegram, isTelegramContext, supportsTelegramVersion } from './telegram';

export type FeedSignalType =
  | 'follow_topic'
  | 'unfollow_topic'
  | 'share'
  | 'save'
  | 'audio_complete'
  | 'ask_ai'
  | 'open_source'
  | 'read_complete'
  | 'brief_expand'
  | 'dwell_8s'
  | 'fast_skip'
  | 'mute_source';

export const SIGNAL_WEIGHTS: Readonly<Record<FeedSignalType, number>> = {
  save: 5,
  share: 4,
  audio_complete: 4,
  follow_topic: 3,
  ask_ai: 3,
  open_source: 3,
  read_complete: 2.5,
  brief_expand: 1.5,
  dwell_8s: 1.0,
  fast_skip: -1.0,
  unfollow_topic: -3.0,
  mute_source: -4.0,
};

export type TasteFacet = 'sources' | 'topics' | 'regulators' | 'langs' | 'entities';

export interface TasteWindow {
  sources: Record<string, number>;
  topics: Record<string, number>;
  regulators: Record<string, number>;
  langs: Record<string, number>;
  entities: Record<string, number>;
}

export interface TasteProfile {
  v: 1;
  enabled: boolean;
  updatedAt: number;
  signalCount: number;
  shortTerm: TasteWindow;
  longTerm: TasteWindow;
  followedSources: string[];
  boostedSources: string[];
  mutedSources: string[];
  pausedSources: Record<string, number>;
  recentReadIds: string[];
}

export interface FeedSignalEvent {
  type: FeedSignalType;
  storyId?: string;
  sourceId?: string;
  topic?: Topic | string | null;
  regulators?: readonly (Regulator | string)[];
  lang?: Lang;
  entities?: readonly string[];
  ts?: number;
}

export type SourceControlAction = 'follow' | 'boost' | 'mute' | 'pause' | 'clear';

export type RankBucket = 'pinned' | 'exploit' | 'consensus' | 'explore' | 'serendipity';

export interface StoryReason {
  en: string;
  am: string;
  codes: string[];
}

export interface RankedStory {
  story: Story;
  adaptiveScore: number;
  bucket: RankBucket;
  reasons: StoryReason;
  regulatorDowngraded?: boolean;
}

export interface RegulatorWarning {
  sourceId: string;
  regulator: Regulator;
  messageEn: string;
  messageAm: string;
}

export interface RankStats {
  exploit: number;
  consensus: number;
  explore: number;
  serendipity: number;
  pinned: number;
  durationMs: number;
}

export interface RankOptions {
  nowMs?: number;
  followedTopics?: readonly string[];
  followedSources?: readonly string[];
  followedRegulators?: readonly Regulator[];
  recentReadIds?: readonly string[];
  seenTopics?: Readonly<Record<string, number>>;
  seenSources?: Readonly<Record<string, number>>;
  maxConsecutiveSameSource?: number;
  pinWindowHours?: number;
  consensusPinWindowHours?: number;
  seed?: number;
}

export interface AdaptiveFeedResult {
  stories: RankedStory[];
  warnings: RegulatorWarning[];
  stats: RankStats;
}

export const TASTE_PROFILE_VERSION = 1 as const;
export const TASTE_STORAGE_KEY = 'zb:taste:v1';
export const TASTE_MAX_BYTES = 2048;
export const CLOUD_TOTAL_SAFE_BYTES = 4096;

export const SHORT_HALF_LIFE_MS = 48 * 60 * 60 * 1000;
export const LONG_HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000;
export const DEFAULT_PAUSE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export const FACET_MIN_WEIGHT = -6;
export const FACET_MAX_WEIGHT = 8;
export const COLD_START_MIN_SIGNALS = 3;

const HOUR_MS = 60 * 60 * 1000;
const FLOOD_WINDOW_MS = 6 * HOUR_MS;
const FLOOD_THRESHOLD = 4;
const DEFAULT_MAX_CONSECUTIVE = 2;
const DEFAULT_PIN_WINDOW_HOURS = 24;
const DEFAULT_CONSENSUS_PIN_HOURS = 18;
const MAX_PAUSE_DURATION_MS = 90 * 24 * HOUR_MS;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_RAW_TASTE_JSON_CHARS = TASTE_MAX_BYTES * 4;
const MAX_RECENT_READ_IDS = 24;
const MAX_CONTROL_LIST = 30;
const MAX_ENTITIES_PER_SIGNAL = 6;
const MAX_KEY_LENGTH = 48;
const MIN_STORED_WEIGHT = 0.01;

const SHORT_TERM_BLEND = 0.45;
const LONG_TERM_BLEND = 0.55;

const EXPLOIT_WEIGHT = 0.7;
const CONSENSUS_WEIGHT = 0.15;
const EXPLORE_WEIGHT = 0.1;
const SERENDIPITY_WEIGHT = 0.05;

const READ_COOLDOWN_PENALTY = 0.28;
const REGULATOR_URGENT_PENALTY = 0.08;
const REGULATOR_ROUTINE_PENALTY = 0.7;
const MUTED_SOURCE_PENALTY = 0.9;

const BOOST_SOURCE_BONUS = 0.25;
const FOLLOW_SOURCE_BONUS = 0.15;
const FOLLOW_TOPIC_BONUS = 0.12;
const FOLLOW_REGULATOR_BONUS = 0.12;

const READ_SIGNAL_TYPES = new Set<FeedSignalType>([
  'read_complete',
  'open_source',
  'audio_complete',
  'save',
  'share',
  'ask_ai',
]);

const FACET_ORDER: readonly TasteFacet[] = [
  'entities',
  'langs',
  'regulators',
  'topics',
  'sources',
];

const FACET_PRIORITY: Readonly<Record<TasteFacet, number>> = {
  entities: 0,
  langs: 1,
  regulators: 2,
  topics: 3,
  sources: 4,
};

const VALID_SIGNALS = new Set<string>(Object.keys(SIGNAL_WEIGHTS));
const VALID_REGULATORS = new Set<string>(REGULATORS);
const VALID_LANGS = new Set<string>(['en', 'am']);
const FORBIDDEN_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

function ownNumber(record: Readonly<Record<string, number>> | undefined, key: string): number {
  if (!record || !Object.prototype.hasOwnProperty.call(record, key)) return 0;
  const val = record[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

const SOURCE_BY_ID = new Map<string, NewsSource>(SOURCES.map((s) => [s.id, s]));

const REGULATOR_LABELS: Readonly<Record<Regulator, { en: string; am: string }>> = {
  NBE: { en: 'NBE', am: 'ብሔራዊ ባንክ' },
  ECMA: { en: 'ECMA', am: 'ካፒታል ገበያ ባለስልጣን' },
  ESX: { en: 'ESX', am: 'ኢትዮጵያ ሰነደ መዋዕለ ንዋይ' },
};

const TOPIC_LABELS: Readonly<Record<string, { en: string; am: string }>> = {
  markets: { en: 'Markets', am: 'ገበያ' },
  business: { en: 'Business', am: 'ንግድ' },
  politics: { en: 'Politics', am: 'ፖለቲካ' },
  society: { en: 'Society', am: 'ማኅበረሰብ' },
  official: { en: 'Policy', am: 'ፖሊሲ' },
  tech: { en: 'Tech', am: 'ቴክ' },
  sports: { en: 'Sports', am: 'ስፖርት' },
  health: { en: 'Health', am: 'ጤና' },
  climate: { en: 'Climate', am: 'አየር ንብረት' },
  world: { en: 'World', am: 'ዓለም' },
  other: { en: 'General', am: 'አጠቃላይ' },
};

const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

interface FacetMultipliers {
  source: number;
  topic: number;
  regulator: number;
  lang: number;
  entity: number;
}

const DEFAULT_FACET_MULTIPLIERS: FacetMultipliers = {
  source: 1.0,
  topic: 1.0,
  regulator: 0.85,
  lang: 0.35,
  entity: 0.65,
};

function getFacetMultipliers(type: FeedSignalType): FacetMultipliers {
  switch (type) {
    case 'follow_topic':
      return { source: 0, topic: 1.0, regulator: 0.5, lang: 0.15, entity: 0.4 };
    case 'unfollow_topic':
      return { source: 0, topic: 1.0, regulator: 0.4, lang: 0, entity: 0.3 };
    case 'mute_source':
      return { source: 1.0, topic: 0, regulator: 0, lang: 0, entity: 0 };
    default:
      return DEFAULT_FACET_MULTIPLIERS;
  }
}

interface ReasonDriver {
  code: string;
  weight: number;
  en: string;
  am: string;
}

interface Candidate {
  story: Story;
  leadSourceId: string;
  leadSourceName: string;
  regulators: Regulator[];
  isUrgentDirective: boolean;
  isHighConsensus: boolean;
  outletCount: number;
  ageHours: number;
  publishedMs: number;
  baseEditorial: number;
  exploitScore: number;
  consensusScore: number;
  exploreScore: number;
  serendipityScore: number;
  adaptiveScore: number;
  tasteAffinity: number;
  readCooldownApplied: boolean;
  regulatorDowngraded: boolean;
  mutedNonOfficial: boolean;
  mutedRegulator: Regulator | null;
  floodDamped: boolean;
  bucket: RankBucket;
  drivers: ReasonDriver[];
  suppressed: boolean;
}

interface PruneEntry {
  window: 'shortTerm' | 'longTerm';
  facet: TasteFacet;
  key: string;
  absWeight: number;
}

function nowOrFallback(nowMs?: number): number {
  return typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0
    ? Math.floor(nowMs)
    : Date.now();
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function roundWeight(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundScore(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function isSafeKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    key.length > 0 &&
    key.length <= MAX_KEY_LENGTH &&
    !FORBIDDEN_KEYS.has(key)
  );
}

function normalizeFacetKey(facet: TasteFacet, raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (facet === 'regulators') {
    cleaned = cleaned.toUpperCase();
  } else {
    cleaned = cleaned.toLowerCase();
  }
  if (cleaned.length > MAX_KEY_LENGTH) {
    cleaned = cleaned.slice(0, MAX_KEY_LENGTH).trim();
  }
  if (!isSafeKey(cleaned)) return null;
  if (facet === 'langs' && !VALID_LANGS.has(cleaned)) return null;
  return cleaned;
}

function normalizeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 96 || FORBIDDEN_KEYS.has(cleaned)) return null;
  return cleaned;
}

function normalizeSourceId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!isSafeKey(cleaned)) return null;
  return cleaned;
}

function emptyWindow(): TasteWindow {
  return {
    sources: {},
    topics: {},
    regulators: {},
    langs: {},
    entities: {},
  };
}

function cloneWindow(window: TasteWindow): TasteWindow {
  return {
    sources: { ...window.sources },
    topics: { ...window.topics },
    regulators: { ...window.regulators },
    langs: { ...window.langs },
    entities: { ...window.entities },
  };
}

function cloneProfile(profile: TasteProfile): TasteProfile {
  return {
    v: TASTE_PROFILE_VERSION,
    enabled: profile.enabled,
    updatedAt: profile.updatedAt,
    signalCount: profile.signalCount,
    shortTerm: cloneWindow(profile.shortTerm),
    longTerm: cloneWindow(profile.longTerm),
    followedSources: [...profile.followedSources],
    boostedSources: [...profile.boostedSources],
    mutedSources: [...profile.mutedSources],
    pausedSources: { ...profile.pausedSources },
    recentReadIds: [...profile.recentReadIds],
  };
}

function dedupeIds(raw: unknown, limit: number, lower = false): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const id = lower ? normalizeSourceId(item) : normalizeId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= limit) break;
  }
  return out;
}

function normalizeFacetRecord(raw: unknown, facet: TasteFacet): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [rawKey, rawVal] of entries) {
    const key = normalizeFacetKey(facet, rawKey);
    if (!key) continue;
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
    const clamped = roundWeight(clamp(rawVal, FACET_MIN_WEIGHT, FACET_MAX_WEIGHT));
    if (Math.abs(clamped) < MIN_STORED_WEIGHT) continue;
    out[key] = clamped;
  }
  return out;
}

function normalizeWindow(raw: unknown): TasteWindow {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyWindow();
  const obj = raw as Record<string, unknown>;
  return {
    sources: normalizeFacetRecord(obj.sources, 'sources'),
    topics: normalizeFacetRecord(obj.topics, 'topics'),
    regulators: normalizeFacetRecord(obj.regulators, 'regulators'),
    langs: normalizeFacetRecord(obj.langs, 'langs'),
    entities: normalizeFacetRecord(obj.entities, 'entities'),
  };
}

function normalizePausedSources(raw: unknown, nowMs: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const maxExpiry = nowMs + MAX_PAUSE_DURATION_MS;
  const pairs = Object.entries(raw as Record<string, unknown>)
    .map(([rawKey, rawExp]) => {
      const key = normalizeSourceId(rawKey);
      const rawFloor = typeof rawExp === 'number' && Number.isFinite(rawExp) ? Math.floor(rawExp) : 0;
      const expiry = Math.min(rawFloor, maxExpiry);
      return key && expiry > nowMs ? ([key, expiry] as const) : null;
    })
    .filter((entry): entry is readonly [string, number] => entry !== null)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_CONTROL_LIST);
  for (const [key, expiry] of pairs) {
    out[key] = expiry;
  }
  return out;
}

export function getUtf8ByteLength(text: string): number {
  if (textEncoder) return textEncoder.encode(text).byteLength;
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export function createEmptyTasteProfile(
  nowMs: number = Date.now(),
  enabled = true,
): TasteProfile {
  return {
    v: TASTE_PROFILE_VERSION,
    enabled,
    updatedAt: nowOrFallback(nowMs),
    signalCount: 0,
    shortTerm: emptyWindow(),
    longTerm: emptyWindow(),
    followedSources: [],
    boostedSources: [],
    mutedSources: [],
    pausedSources: {},
    recentReadIds: [],
  };
}

/**
 * Resets learned weights and read cooldowns while preserving explicit enabled state.
 */
export function resetTasteProfile(
  nowMs: number = Date.now(),
  existing?: Pick<TasteProfile, 'enabled'>,
): TasteProfile {
  return createEmptyTasteProfile(nowMs, existing?.enabled ?? true);
}

export function normalizeTasteProfile(raw: unknown, nowMs: number = Date.now()): TasteProfile {
  const safeNow = nowOrFallback(nowMs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyTasteProfile(safeNow);
  }
  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt >= 0
      ? Math.floor(obj.updatedAt)
      : safeNow;
  const signalCount =
    typeof obj.signalCount === 'number' &&
    Number.isFinite(obj.signalCount) &&
    obj.signalCount >= 0
      ? Math.floor(obj.signalCount)
      : 0;

  const mutedSources = dedupeIds(obj.mutedSources, MAX_CONTROL_LIST, true);
  const mutedSet = new Set(mutedSources);
  const pausedSources = normalizePausedSources(obj.pausedSources, safeNow);
  for (const muted of mutedSet) {
    delete pausedSources[muted];
  }
  const followedSources = dedupeIds(obj.followedSources, MAX_CONTROL_LIST, true).filter(
    (id) => !mutedSet.has(id),
  );
  const boostedSources = dedupeIds(obj.boostedSources, MAX_CONTROL_LIST, true).filter(
    (id) => !mutedSet.has(id) && !Object.prototype.hasOwnProperty.call(pausedSources, id),
  );
  const recentReadIds = dedupeIds(obj.recentReadIds, MAX_RECENT_READ_IDS, false);

  return enforceProfileBudget({
    v: TASTE_PROFILE_VERSION,
    enabled,
    updatedAt,
    signalCount,
    shortTerm: normalizeWindow(obj.shortTerm),
    longTerm: normalizeWindow(obj.longTerm),
    followedSources,
    boostedSources,
    mutedSources,
    pausedSources,
    recentReadIds,
  });
}

function collectPruneEntries(profile: TasteProfile): PruneEntry[] {
  const entries: PruneEntry[] = [];
  const windows: readonly ('shortTerm' | 'longTerm')[] = ['shortTerm', 'longTerm'];
  for (const win of windows) {
    const winObj = profile[win];
    for (const facet of FACET_ORDER) {
      const record = winObj[facet];
      for (const [key, value] of Object.entries(record)) {
        entries.push({
          window: win,
          facet,
          key,
          absWeight: Math.abs(value),
        });
      }
    }
  }
  entries.sort((a, b) => {
    if (a.absWeight !== b.absWeight) return a.absWeight - b.absWeight;
    const facetDiff = FACET_PRIORITY[a.facet] - FACET_PRIORITY[b.facet];
    if (facetDiff !== 0) return facetDiff;
    if (a.window !== b.window) return a.window === 'shortTerm' ? -1 : 1;
    if (a.key < b.key) return -1;
    if (a.key > b.key) return 1;
    return 0;
  });
  return entries;
}

function dropFacetEntries(base: TasteProfile, entries: readonly PruneEntry[], count: number): TasteProfile {
  const next = cloneProfile(base);
  for (let i = 0; i < count; i += 1) {
    const entry = entries[i];
    delete next[entry.window][entry.facet][entry.key];
  }
  return next;
}

/**
 * Deterministically clamps weights and prunes the lowest-|weight| entries across
 * both decay windows until UTF-8 serialized JSON is strictly <= maxBytes (default 2,048 B).
 */
export function enforceProfileBudget(
  profile: TasteProfile,
  maxBytes: number = TASTE_MAX_BYTES,
): TasteProfile {
  const safeMax = Number.isFinite(maxBytes) && maxBytes >= 256 ? Math.floor(maxBytes) : TASTE_MAX_BYTES;
  const cleaned: TasteProfile = {
    v: TASTE_PROFILE_VERSION,
    enabled: Boolean(profile.enabled),
    updatedAt:
      typeof profile.updatedAt === 'number' && Number.isFinite(profile.updatedAt) && profile.updatedAt >= 0
        ? Math.floor(profile.updatedAt)
        : 0,
    signalCount:
      typeof profile.signalCount === 'number' &&
      Number.isFinite(profile.signalCount) &&
      profile.signalCount >= 0
        ? Math.floor(profile.signalCount)
        : 0,
    shortTerm: normalizeWindow(profile.shortTerm),
    longTerm: normalizeWindow(profile.longTerm),
    followedSources: dedupeIds(profile.followedSources, MAX_CONTROL_LIST, true),
    boostedSources: dedupeIds(profile.boostedSources, MAX_CONTROL_LIST, true),
    mutedSources: dedupeIds(profile.mutedSources, MAX_CONTROL_LIST, true),
    pausedSources: { ...profile.pausedSources },
    recentReadIds: dedupeIds(profile.recentReadIds, MAX_RECENT_READ_IDS, false),
  };

  if (getUtf8ByteLength(JSON.stringify(cleaned)) <= safeMax) {
    return cleaned;
  }

  const entries = collectPruneEntries(cleaned);
  // Binary search finds the exact minimum prefix of lowest-|weight| entries to prune.
  let lo = 1;
  let hi = entries.length;
  let best = dropFacetEntries(cleaned, entries, entries.length);

  if (getUtf8ByteLength(JSON.stringify(best)) <= safeMax) {
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const candidate = dropFacetEntries(cleaned, entries, mid);
      if (getUtf8ByteLength(JSON.stringify(candidate)) <= safeMax) {
        best = candidate;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
    return best;
  }

  // Fallback if explicit arrays alone exceeded budget (e.g., long IDs).
  const trimmed = cloneProfile(best);
  while (trimmed.recentReadIds.length > 0 && getUtf8ByteLength(JSON.stringify(trimmed)) > safeMax) {
    trimmed.recentReadIds.pop();
  }
  const pauseKeys = Object.entries(trimmed.pausedSources)
    .sort((a, b) => a[1] - b[1])
    .map(([key]) => key);
  for (const key of pauseKeys) {
    if (getUtf8ByteLength(JSON.stringify(trimmed)) <= safeMax) break;
    delete trimmed.pausedSources[key];
  }
  while (trimmed.followedSources.length > 0 && getUtf8ByteLength(JSON.stringify(trimmed)) > safeMax) {
    trimmed.followedSources.pop();
  }
  while (trimmed.boostedSources.length > 0 && getUtf8ByteLength(JSON.stringify(trimmed)) > safeMax) {
    trimmed.boostedSources.pop();
  }
  while (trimmed.mutedSources.length > 0 && getUtf8ByteLength(JSON.stringify(trimmed)) > safeMax) {
    trimmed.mutedSources.pop();
  }
  return trimmed;
}

function decayFacetRecord(record: Record<string, number>, factor: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!Number.isFinite(value)) continue;
    const decayed = roundWeight(clamp(value * factor, FACET_MIN_WEIGHT, FACET_MAX_WEIGHT));
    if (Math.abs(decayed) < MIN_STORED_WEIGHT) continue;
    out[key] = decayed;
  }
  return out;
}

function decayWindow(window: TasteWindow, factor: number): TasteWindow {
  return {
    sources: decayFacetRecord(window.sources, factor),
    topics: decayFacetRecord(window.topics, factor),
    regulators: decayFacetRecord(window.regulators, factor),
    langs: decayFacetRecord(window.langs, factor),
    entities: decayFacetRecord(window.entities, factor),
  };
}

/**
 * Applies exponential decay to both windows (48h shortTerm, 14d longTerm)
 * and removes expired temporary source pauses.
 */
export function decayTasteProfile(profile: TasteProfile, nowMs: number = Date.now()): TasteProfile {
  const safeNow = nowOrFallback(nowMs);
  const dt = Math.max(0, safeNow - (Number.isFinite(profile.updatedAt) ? profile.updatedAt : safeNow));
  const shortFactor = dt > 0 ? Math.pow(0.5, dt / SHORT_HALF_LIFE_MS) : 1;
  const longFactor = dt > 0 ? Math.pow(0.5, dt / LONG_HALF_LIFE_MS) : 1;

  const pausedSources: Record<string, number> = {};
  for (const [key, expiry] of Object.entries(profile.pausedSources)) {
    if (Number.isFinite(expiry) && expiry > safeNow) {
      pausedSources[key] = Math.floor(expiry);
    }
  }

  return {
    v: TASTE_PROFILE_VERSION,
    enabled: profile.enabled,
    updatedAt: safeNow,
    signalCount: profile.signalCount,
    shortTerm: dt > 0 ? decayWindow(profile.shortTerm, shortFactor) : cloneWindow(profile.shortTerm),
    longTerm: dt > 0 ? decayWindow(profile.longTerm, longFactor) : cloneWindow(profile.longTerm),
    followedSources: [...profile.followedSources],
    boostedSources: [...profile.boostedSources],
    mutedSources: [...profile.mutedSources],
    pausedSources,
    recentReadIds: [...profile.recentReadIds],
  };
}

function applyFacetDelta(window: TasteWindow, facet: TasteFacet, rawKey: unknown, delta: number): void {
  if (!Number.isFinite(delta) || delta === 0) return;
  const key = normalizeFacetKey(facet, rawKey);
  if (!key) return;
  const current = ownNumber(window[facet], key);
  const updated = roundWeight(clamp(current + delta, FACET_MIN_WEIGHT, FACET_MAX_WEIGHT));
  if (Math.abs(updated) < MIN_STORED_WEIGHT) {
    delete window[facet][key];
  } else {
    window[facet][key] = updated;
  }
}

/**
 * Pure immutable update: decays both windows to event timestamp/nowMs, applies
 * weighted deltas across story facets, updates source controls & read cooldowns,
 * and enforces the strict 2,048-byte UTF-8 budget.
 */
export function applySignal(
  profile: TasteProfile,
  event: FeedSignalEvent,
  nowMs?: number,
): TasteProfile {
  if (!event || !VALID_SIGNALS.has(event.type)) {
    return enforceProfileBudget(profile);
  }
  const effectiveNow = nowOrFallback(event.ts ?? nowMs);
  if (!profile.enabled) {
    return enforceProfileBudget(profile);
  }

  const next = decayTasteProfile(profile, effectiveNow);
  const weight = SIGNAL_WEIGHTS[event.type];
  const mult = getFacetMultipliers(event.type);

  const normalizedSource = normalizeSourceId(event.sourceId);

  if (event.type === 'mute_source' && normalizedSource) {
    next.mutedSources = dedupeIds([normalizedSource, ...next.mutedSources], MAX_CONTROL_LIST, true);
    next.followedSources = next.followedSources.filter((id) => id !== normalizedSource);
    next.boostedSources = next.boostedSources.filter((id) => id !== normalizedSource);
    delete next.pausedSources[normalizedSource];
  }

  if (normalizedSource && mult.source > 0) {
    const delta = weight * mult.source;
    applyFacetDelta(next.shortTerm, 'sources', normalizedSource, delta);
    applyFacetDelta(next.longTerm, 'sources', normalizedSource, delta);
  }

  if (event.topic && mult.topic > 0) {
    const delta = weight * mult.topic;
    applyFacetDelta(next.shortTerm, 'topics', event.topic, delta);
    applyFacetDelta(next.longTerm, 'topics', event.topic, delta);
  }

  if (event.regulators?.length && mult.regulator > 0) {
    const seen = new Set<string>();
    for (const rawReg of event.regulators) {
      const regKey = normalizeFacetKey('regulators', rawReg);
      if (!regKey || !VALID_REGULATORS.has(regKey) || seen.has(regKey)) continue;
      seen.add(regKey);
      const delta = weight * mult.regulator;
      applyFacetDelta(next.shortTerm, 'regulators', regKey, delta);
      applyFacetDelta(next.longTerm, 'regulators', regKey, delta);
    }
  }

  if (event.lang && mult.lang > 0) {
    const delta = weight * mult.lang;
    applyFacetDelta(next.shortTerm, 'langs', event.lang, delta);
    applyFacetDelta(next.longTerm, 'langs', event.lang, delta);
  }

  if (event.entities?.length && mult.entity > 0) {
    const seen = new Set<string>();
    for (const rawEntity of event.entities) {
      if (seen.size >= MAX_ENTITIES_PER_SIGNAL) break;
      const entityKey = normalizeFacetKey('entities', rawEntity);
      if (!entityKey || seen.has(entityKey)) continue;
      seen.add(entityKey);
      const delta = weight * mult.entity;
      applyFacetDelta(next.shortTerm, 'entities', entityKey, delta);
      applyFacetDelta(next.longTerm, 'entities', entityKey, delta);
    }
  }

  if (READ_SIGNAL_TYPES.has(event.type)) {
    const storyId = normalizeId(event.storyId);
    if (storyId) {
      next.recentReadIds = dedupeIds([storyId, ...next.recentReadIds], MAX_RECENT_READ_IDS, false);
    }
  }

  next.signalCount += 1;
  return enforceProfileBudget(next);
}

/**
 * Explicit per-source user control (Follow / Boost / Mute / Pause 7d / Clear).
 * Works cleanly even when adaptive personalization is paused.
 */
export function setSourceControl(
  profile: TasteProfile,
  sourceId: string,
  action: SourceControlAction,
  nowMs: number = Date.now(),
  pauseDurationMs: number = DEFAULT_PAUSE_DURATION_MS,
): TasteProfile {
  const id = normalizeSourceId(sourceId);
  if (!id) return enforceProfileBudget(profile);

  const safeNow = nowOrFallback(nowMs);
  const next = cloneProfile(profile);
  next.followedSources = next.followedSources.filter((item) => item !== id);
  next.boostedSources = next.boostedSources.filter((item) => item !== id);
  next.mutedSources = next.mutedSources.filter((item) => item !== id);
  delete next.pausedSources[id];

  switch (action) {
    case 'follow':
      next.followedSources = dedupeIds([id, ...next.followedSources], MAX_CONTROL_LIST, true);
      break;
    case 'boost':
      next.boostedSources = dedupeIds([id, ...next.boostedSources], MAX_CONTROL_LIST, true);
      break;
    case 'mute':
      next.mutedSources = dedupeIds([id, ...next.mutedSources], MAX_CONTROL_LIST, true);
      break;
    case 'pause': {
      const duration =
        typeof pauseDurationMs === 'number' && Number.isFinite(pauseDurationMs) && pauseDurationMs > 0
          ? Math.min(Math.floor(pauseDurationMs), MAX_PAUSE_DURATION_MS)
          : DEFAULT_PAUSE_DURATION_MS;
      next.pausedSources[id] = safeNow + duration;
      break;
    }
    case 'clear':
      break;
  }

  next.updatedAt = Math.max(next.updatedAt, safeNow);
  return enforceProfileBudget(next);
}

function getBlendedWeight(windowShort: Record<string, number>, windowLong: Record<string, number>, key: string | null): number {
  if (!key) return 0;
  return SHORT_TERM_BLEND * ownNumber(windowShort, key) + LONG_TERM_BLEND * ownNumber(windowLong, key);
}

function getLatestOfficialPublishedMs(story: Story): number {
  let latest = Number.NEGATIVE_INFINITY;
  for (const article of story.articles) {
    const srcMeta = SOURCE_BY_ID.get(article.sourceId.toLowerCase());
    const hasReg = Boolean(article.regulator || srcMeta?.regulator);
    if (!hasReg) continue;
    const ms = Date.parse(article.publishedAt);
    if (Number.isFinite(ms) && ms > latest) latest = ms;
  }
  return latest;
}

function findMutedRegulatorInStory(
  story: Story,
  mutedOrPaused: ReadonlySet<string>,
): { sourceId: string; regulator: Regulator; sourceName: string } | null {
  for (const article of story.articles) {
    const sid = normalizeSourceId(article.sourceId) ?? article.sourceId.toLowerCase();
    if (!mutedOrPaused.has(sid)) continue;
    const meta = SOURCE_BY_ID.get(sid);
    const reg = article.regulator ?? meta?.regulator;
    if (reg && VALID_REGULATORS.has(reg)) {
      return { sourceId: sid, regulator: reg, sourceName: article.sourceName || meta?.name || sid };
    }
  }
  return null;
}

function collectStoryRegulators(story: Story): Regulator[] {
  const seen = new Set<Regulator>();
  if (story.regulators?.length) {
    for (const reg of story.regulators) {
      if (VALID_REGULATORS.has(reg)) seen.add(reg);
    }
  }
  for (const article of story.articles) {
    if (article.regulator && VALID_REGULATORS.has(article.regulator)) {
      seen.add(article.regulator);
    }
    const meta = SOURCE_BY_ID.get(article.sourceId.toLowerCase());
    if (meta?.regulator) {
      seen.add(meta.regulator);
    }
  }
  return [...seen];
}

function getLatestPublishedMs(story: Story): number {
  let latest = -Infinity;
  for (const article of story.articles) {
    const ms = Date.parse(article.publishedAt);
    if (Number.isFinite(ms) && ms > latest) {
      latest = ms;
    }
  }
  return latest;
}

function getOutletCount(story: Story): number {
  const seen = new Set<string>();
  for (const article of story.articles) {
    seen.add(getPublisherGroup(article.sourceId.toLowerCase()));
  }
  if (seen.size > 0) return seen.size;
  const reported = story.scoreBreakdown?.outletCount ?? 0;
  return Math.max(0, Number.isFinite(reported) ? reported : 0);
}

function getPrimaryEntities(story: Story): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const article of story.articles) {
    if (!article.entities?.length) continue;
    for (const raw of article.entities) {
      const key = normalizeFacetKey('entities', raw);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(key);
      if (out.length >= 10) return out;
    }
  }
  return out;
}

function hashUnit(text: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return (hash >>> 0) / 4294967295;
}

function buildRegulatorWarning(sourceId: string, regulator: Regulator, sourceName?: string): RegulatorWarning {
  const name = sourceName ?? SOURCE_BY_ID.get(sourceId)?.name ?? regulator;
  const regAm = REGULATOR_LABELS[regulator].am;
  return {
    sourceId,
    regulator,
    messageEn: `${name} is muted or paused. Routine items are downgraded, but urgent ${regulator} directives (<24h) remain visible.`,
    messageAm: `የ${regAm} ምንጭ ተዘግቷል ወይም ለጊዜው ታግዷል። መደበኛ ዜናዎች ዝቅ ተደርገዋል፤ አስቸኳይ የ${regAm} መመሪያዎች (<24 ሰዓት) ግን እንደተጠበቁ ይታያሉ።`,
  };
}

function formatTopicLabel(topic: string): { en: string; am: string } {
  const known = TOPIC_LABELS[topic];
  if (known) return known;
  return {
    en: topic.charAt(0).toUpperCase() + topic.slice(1),
    am: topic,
  };
}

function formatStoryReason(drivers: readonly ReasonDriver[]): StoryReason {
  if (drivers.length === 0) {
    return {
      en: 'Top breaking story',
      am: 'ዋና ሰበር ዜና',
      codes: ['editorial_fresh'],
    };
  }
  const deduped: ReasonDriver[] = [];
  const seen = new Set<string>();
  const sorted = [...drivers].sort((a, b) => b.weight - a.weight);
  for (const driver of sorted) {
    if (seen.has(driver.code)) continue;
    seen.add(driver.code);
    deduped.push(driver);
    if (deduped.length >= 2) break;
  }
  return {
    en: deduped.map((d) => d.en).join(' · '),
    am: deduped.map((d) => d.am).join(' · '),
    codes: deduped.map((d) => d.code),
  };
}

function collectMutedOrPausedSources(profile: TasteProfile, nowMs: number): Set<string> {
  const out = new Set<string>();
  for (const id of profile.mutedSources) {
    const norm = normalizeSourceId(id);
    if (norm) out.add(norm);
  }
  for (const [id, expiry] of Object.entries(profile.pausedSources)) {
    const norm = normalizeSourceId(id);
    if (norm && Number.isFinite(expiry) && expiry > nowMs) {
      out.add(norm);
    }
  }
  return out;
}

function computeStoryDrivers(
  story: Story,
  decayed: TasteProfile,
  opts: {
    leadSourceId: string;
    leadSourceName: string;
    regulators: Regulator[];
    outletCount: number;
    isUrgentDirective: boolean;
    isHighConsensus: boolean;
    mutedRegulator: Regulator | null;
    mutedNonOfficial: boolean;
    regulatorDowngraded: boolean;
    readCooldownApplied: boolean;
    followedSources: ReadonlySet<string>;
    boostedSources: ReadonlySet<string>;
    followedTopics: ReadonlySet<string>;
    followedRegulators: ReadonlySet<string>;
    bucket?: RankBucket;
    sourceAffinity: number;
    topicAffinity: number;
    regulatorAffinity: number;
    bestRegulator: Regulator | null;
    entityAffinity: number;
    bestEntity: string | null;
    langAffinity: number;
  },
): ReasonDriver[] {
  const drivers: ReasonDriver[] = [];

  if (opts.mutedRegulator && opts.isUrgentDirective) {
    const reg = opts.mutedRegulator;
    const regAm = REGULATOR_LABELS[reg].am;
    drivers.push({
      code: `regulator_muted_urgent:${reg}`,
      weight: 100,
      en: `Urgent ${reg} directive (source muted)`,
      am: `አስቸኳይ የ${regAm} መመሪያ (ምንጭ ተዘግቷል)`,
    });
  } else if (opts.mutedRegulator && opts.regulatorDowngraded) {
    const reg = opts.mutedRegulator;
    const regAm = REGULATOR_LABELS[reg].am;
    drivers.push({
      code: `regulator_downgraded:${reg}`,
      weight: 95,
      en: `Downgraded (${reg} muted)`,
      am: `ዝቅ ተደርጓል (${regAm} ተዘግቷል)`,
    });
  } else if (opts.mutedNonOfficial) {
    drivers.push({
      code: `muted_source:${opts.leadSourceId}`,
      weight: 95,
      en: `Muted source: ${opts.leadSourceName}`,
      am: `የተዘጋ ምንጭ (${opts.leadSourceName})`,
    });
  }

  if (opts.isUrgentDirective && opts.regulators.length > 0 && !opts.mutedRegulator) {
    const reg = opts.regulators[0];
    const regAm = REGULATOR_LABELS[reg].am;
    drivers.push({
      code: `urgent_regulator:${reg}`,
      weight: 90,
      en: `Breaking ${reg} directive`,
      am: `አስቸኳይ የ${regAm} መመሪያ`,
    });
  }

  if (opts.isHighConsensus || opts.outletCount >= 2) {
    drivers.push({
      code: `consensus:${opts.outletCount}`,
      weight: opts.isHighConsensus ? 75 : 42,
      en: `Covered by ${opts.outletCount} outlets`,
      am: `በ${opts.outletCount} ምንጮች የተዘገበ`,
    });
  }

  if (opts.boostedSources.has(opts.leadSourceId)) {
    drivers.push({
      code: `boosted_source:${opts.leadSourceId}`,
      weight: 68,
      en: `Boosted outlet: ${opts.leadSourceName}`,
      am: `ቅድሚያ የሰጡት ምንጭ (${opts.leadSourceName})`,
    });
  } else if (opts.followedSources.has(opts.leadSourceId)) {
    drivers.push({
      code: `followed_source:${opts.leadSourceId}`,
      weight: 60,
      en: `You follow ${opts.leadSourceName}`,
      am: `የሚከተሉት ምንጭ (${opts.leadSourceName})`,
    });
  }

  if (story.topic && opts.followedTopics.has(story.topic.toLowerCase())) {
    const label = formatTopicLabel(story.topic.toLowerCase());
    drivers.push({
      code: `followed_topic:${story.topic.toLowerCase()}`,
      weight: 56,
      en: `You follow ${label.en}`,
      am: `የሚከተሉት ርዕስ (${label.am})`,
    });
  }

  if (opts.regulators.some((reg) => opts.followedRegulators.has(reg))) {
    const reg = opts.regulators.find((r) => opts.followedRegulators.has(r))!;
    drivers.push({
      code: `followed_regulator:${reg}`,
      weight: 54,
      en: `You follow ${reg}`,
      am: `የሚከተሉት ተቆጣጣሪ (${REGULATOR_LABELS[reg].am})`,
    });
  }

  if (decayed.enabled) {
    if (opts.sourceAffinity >= 0.45) {
      drivers.push({
        code: `affinity_source:${opts.leadSourceId}`,
        weight: 30 + opts.sourceAffinity * 4,
        en: `Because you read ${opts.leadSourceName}`,
        am: `ሰሞኑን ስላነበቡት (${opts.leadSourceName})`,
      });
    }
    if (story.topic && opts.topicAffinity >= 0.45) {
      const label = formatTopicLabel(story.topic.toLowerCase());
      drivers.push({
        code: `affinity_topic:${story.topic.toLowerCase()}`,
        weight: 28 + opts.topicAffinity * 4,
        en: `Matches your ${label.en} reading`,
        am: `ከ${label.am} ፍላጎትዎ ጋር ይዛመዳል`,
      });
    }
    if (opts.bestRegulator && opts.regulatorAffinity >= 0.45) {
      drivers.push({
        code: `affinity_regulator:${opts.bestRegulator}`,
        weight: 26 + opts.regulatorAffinity * 4,
        en: `Matches your ${opts.bestRegulator} interest`,
        am: `ከ${REGULATOR_LABELS[opts.bestRegulator].am} ፍላጎትዎ ጋር ይዛመዳል`,
      });
    }
    if (opts.bestEntity && opts.entityAffinity >= 0.45) {
      drivers.push({
        code: `affinity_entity:${opts.bestEntity}`,
        weight: 24 + opts.entityAffinity * 3.5,
        en: `Because you follow ${opts.bestEntity}`,
        am: `ስለ ${opts.bestEntity} ስላነበቡ`,
      });
    }
    if (opts.langAffinity >= 0.5) {
      const lang = story.articles[0]?.lang ?? 'en';
      drivers.push({
        code: `affinity_lang:${lang}`,
        weight: 16 + opts.langAffinity * 2,
        en: 'In your preferred language',
        am: 'በመረጡት ቋንቋ',
      });
    }
  }

  if (opts.readCooldownApplied) {
    drivers.push({
      code: 'read_cooldown',
      weight: 12,
      en: 'Already opened recently',
      am: 'በቅርቡ ያነበቡት',
    });
  }

  if (opts.bucket === 'explore') {
    drivers.push({
      code: 'explore',
      weight: 20,
      en: 'Fresh topic to broaden your brief',
      am: 'አዲስ እይታ ለማግኘት',
    });
  } else if (opts.bucket === 'serendipity') {
    drivers.push({
      code: 'serendipity',
      weight: 18,
      en: 'Discovery pick for you',
      am: 'ለእርስዎ ልዩ ምርጫ',
    });
  }

  if (drivers.length === 0) {
    drivers.push({
      code: 'editorial_fresh',
      weight: 10,
      en: 'Top breaking story',
      am: 'ዋና ሰበር ዜና',
    });
  }

  return drivers;
}

function measureAffinity(
  story: Story,
  leadSourceId: string,
  regulators: readonly Regulator[],
  decayed: TasteProfile,
): {
  total: number;
  sourceAffinity: number;
  topicAffinity: number;
  regulatorAffinity: number;
  bestRegulator: Regulator | null;
  entityAffinity: number;
  bestEntity: string | null;
  langAffinity: number;
} {
  if (!decayed.enabled) {
    return {
      total: 0,
      sourceAffinity: 0,
      topicAffinity: 0,
      regulatorAffinity: 0,
      bestRegulator: null,
      entityAffinity: 0,
      bestEntity: null,
      langAffinity: 0,
    };
  }

  const sW = decayed.shortTerm;
  const lW = decayed.longTerm;

  const sourceAffinity = getBlendedWeight(sW.sources, lW.sources, leadSourceId);
  const topicKey = normalizeFacetKey('topics', story.topic ?? '');
  const topicAffinity = getBlendedWeight(sW.topics, lW.topics, topicKey);

  let regulatorAffinity = 0;
  let bestRegulator: Regulator | null = null;
  for (const reg of regulators) {
    const val = getBlendedWeight(sW.regulators, lW.regulators, reg);
    if (bestRegulator === null || Math.abs(val) > Math.abs(regulatorAffinity)) {
      regulatorAffinity = val;
      bestRegulator = reg;
    }
  }

  const entities = getPrimaryEntities(story);
  let entitySum = 0;
  let entityCount = 0;
  let bestEntity: string | null = null;
  let bestEntityVal = 0;
  for (const entity of entities) {
    const val = getBlendedWeight(sW.entities, lW.entities, entity);
    if (val === 0) continue;
    entitySum += val;
    entityCount += 1;
    if (bestEntity === null || Math.abs(val) > Math.abs(bestEntityVal)) {
      bestEntity = entity;
      bestEntityVal = val;
    }
  }
  const entityAffinity = entityCount > 0 ? entitySum / Math.min(entityCount, 2) : 0;

  const leadLang = story.articles[0]?.lang ?? 'en';
  const langAffinity = getBlendedWeight(sW.langs, lW.langs, leadLang);

  const total =
    sourceAffinity +
    topicAffinity +
    regulatorAffinity * 0.8 +
    entityAffinity * 0.7 +
    langAffinity * 0.35;

  return {
    total,
    sourceAffinity,
    topicAffinity,
    regulatorAffinity,
    bestRegulator,
    entityAffinity,
    bestEntity,
    langAffinity,
  };
}

/**
 * Produces deterministic bilingual ("Why am I seeing this?") explanations for any story.
 */
export function explainStoryReason(
  story: Story,
  profile?: TasteProfile | null,
  options?: Pick<
    RankOptions,
    | 'nowMs'
    | 'followedTopics'
    | 'followedSources'
    | 'followedRegulators'
    | 'recentReadIds'
    | 'pinWindowHours'
    | 'consensusPinWindowHours'
  > & {
    bucket?: RankBucket;
    regulatorDowngraded?: boolean;
  },
): StoryReason {
  const lead = story.articles[0];
  if (!lead) {
    return {
      en: 'Top breaking story',
      am: 'ዋና ሰበር ዜና',
      codes: ['editorial_fresh'],
    };
  }
  const safeNow = nowOrFallback(options?.nowMs);
  const decayed = profile
    ? decayTasteProfile(profile, safeNow)
    : createEmptyTasteProfile(safeNow);
  const leadSourceId = normalizeSourceId(lead.sourceId) ?? lead.sourceId.toLowerCase();
  const leadSourceName = lead.sourceName || SOURCE_BY_ID.get(leadSourceId)?.name || leadSourceId;
  const regulators = collectStoryRegulators(story);
  const latestMs = getLatestPublishedMs(story);
  const ageHours = Number.isFinite(latestMs) ? Math.max(0, (safeNow - latestMs) / HOUR_MS) : 999;
  const pinWindow = options?.pinWindowHours ?? DEFAULT_PIN_WINDOW_HOURS;
  const consensusWindow = options?.consensusPinWindowHours ?? DEFAULT_CONSENSUS_PIN_HOURS;
  const outletCount = getOutletCount(story);
  const leadMeta = SOURCE_BY_ID.get(leadSourceId);
  const leadRegulator =
    leadMeta?.officialClass === 'primary_regulator'
      ? (lead.regulator ?? leadMeta.regulator ?? null)
      : null;
  const isOfficialLead = Boolean(leadRegulator);
  const hasRegulatorArticle = story.articles.some(
    (a) => SOURCE_BY_ID.get(a.sourceId.toLowerCase())?.officialClass === 'primary_regulator',
  );
  const isUrgentDirective = hasRegulatorArticle && regulators.length > 0 && ageHours < pinWindow;
  const isHighConsensus = outletCount >= 3 && ageHours < consensusWindow;

  const mutedOrPaused = collectMutedOrPausedSources(decayed, safeNow);
  const isLeadMuted = mutedOrPaused.has(leadSourceId);
  const mutedRegulator = isLeadMuted && leadRegulator ? leadRegulator : null;
  const mutedNonOfficial = isLeadMuted && !leadRegulator;

  const followedSources = new Set<string>(
    [...decayed.followedSources, ...(options?.followedSources ?? [])].map((s) => s.toLowerCase()),
  );
  const boostedSources = new Set<string>(decayed.boostedSources.map((s) => s.toLowerCase()));
  const followedTopics = new Set<string>((options?.followedTopics ?? []).map((t) => t.toLowerCase()));
  const followedRegulators = new Set<string>((options?.followedRegulators ?? []).map((r) => r.toUpperCase()));
  const recentReadSet = new Set<string>([
    ...decayed.recentReadIds,
    ...(options?.recentReadIds ?? []),
  ]);

  const affinity = measureAffinity(story, leadSourceId, regulators, decayed);
  const drivers = computeStoryDrivers(story, decayed, {
    leadSourceId,
    leadSourceName,
    regulators,
    outletCount,
    isUrgentDirective,
    isHighConsensus,
    mutedRegulator,
    mutedNonOfficial,
    regulatorDowngraded: options?.regulatorDowngraded ?? Boolean(mutedRegulator),
    readCooldownApplied: recentReadSet.has(story.id),
    followedSources,
    boostedSources,
    followedTopics,
    followedRegulators,
    bucket: options?.bucket,
    ...affinity,
  });

  return formatStoryReason(drivers);
}

function compareCandidates(a: Candidate, b: Candidate): number {
  if (a.suppressed !== b.suppressed) return a.suppressed ? 1 : -1;
  if (b.adaptiveScore !== a.adaptiveScore) return b.adaptiveScore - a.adaptiveScore;
  if (b.baseEditorial !== a.baseEditorial) return b.baseEditorial - a.baseEditorial;
  if (b.publishedMs !== a.publishedMs) return b.publishedMs - a.publishedMs;
  if (a.story.id < b.story.id) return -1;
  if (a.story.id > b.story.id) return 1;
  return 0;
}

function applyDiversityCap(ordered: Candidate[], maxConsecutive: number): Candidate[] {
  const safeMax = Number.isFinite(maxConsecutive) ? maxConsecutive : DEFAULT_MAX_CONSECUTIVE;
  const cap = Math.max(1, Math.floor(safeMax));
  const pool = [...ordered];
  const result: Candidate[] = [];

  while (pool.length > 0) {
    let pickIndex = 0;
    const len = result.length;
    if (len >= cap) {
      const targetSource = pool[0].leadSourceId;
      let runMatches = true;
      for (let k = 1; k <= cap; k += 1) {
        if (result[len - k].leadSourceId !== targetSource) {
          runMatches = false;
          break;
        }
      }
      if (runMatches) {
        const currentSuppressed = pool[0].suppressed;
        for (let i = 1; i < pool.length; i += 1) {
          if (pool[i].suppressed !== currentSuppressed) break;
          if (pool[i].leadSourceId !== targetSource) {
            pickIndex = i;
            break;
          }
        }
      }
    }
    result.push(pool.splice(pickIndex, 1)[0]);
  }

  // Ensure pinned public-interest stories stay inside Top 5 after diversity swaps.
  if (result.length >= 5) {
    const pinnedIndices: number[] = [];
    for (let i = 0; i < result.length; i += 1) {
      if (result[i].bucket === 'pinned') pinnedIndices.push(i);
    }
    let insertSlot = Math.min(4, result.length - 1);
    for (const idx of pinnedIndices) {
      if (idx < 5) continue;
      const [item] = result.splice(idx, 1);
      while (insertSlot > 0 && result[insertSlot].bucket === 'pinned') {
        insertSlot -= 1;
      }
      result.splice(insertSlot, 0, item);
      insertSlot = Math.max(0, insertSlot - 1);
    }
  }

  return result;
}

function currentTimeMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Hybrid 70 / 15 / 10 / 5 adaptive feed ranker with:
 * - cold-start editorial fallback (<3 signals)
 * - hyper-active channel damping (>4 posts/6h => 1 / sqrt(count6h - 3))
 * - mandatory public-interest pin (urgent <24h NBE/ECMA/ESX directive or >=3-outlet consensus <18h)
 * - regulator mute = downgrade + warning (urgent <24h stays visible!)
 * - max-2 consecutive same-source diversity pacing
 * - deterministic bilingual "Why am I seeing this?" reasons
 */
export function rankAdaptiveFeed(
  stories: readonly Story[],
  profile: TasteProfile,
  options: RankOptions = {},
): AdaptiveFeedResult {
  const startedAt = currentTimeMs();
  const safeNow = nowOrFallback(options.nowMs);
  const decayed = decayTasteProfile(profile, safeNow);
  const pinWindowHours = options.pinWindowHours ?? DEFAULT_PIN_WINDOW_HOURS;
  const consensusPinHours = options.consensusPinWindowHours ?? DEFAULT_CONSENSUS_PIN_HOURS;
  const maxConsecutive = options.maxConsecutiveSameSource ?? DEFAULT_MAX_CONSECUTIVE;
  const seed = options.seed ?? Math.floor(safeNow / (6 * HOUR_MS));

  const mutedOrPaused = collectMutedOrPausedSources(decayed, safeNow);
  const warningMap = new Map<string, RegulatorWarning>();

  for (const sourceId of mutedOrPaused) {
    const meta = SOURCE_BY_ID.get(sourceId);
    if (meta && (meta.isOfficial || meta.regulator) && meta.regulator) {
      warningMap.set(sourceId, buildRegulatorWarning(sourceId, meta.regulator, meta.name));
    }
  }

  const followedSources = new Set<string>(
    [...decayed.followedSources, ...(options.followedSources ?? [])].map((s) => s.toLowerCase()),
  );
  const boostedSources = new Set<string>(decayed.boostedSources.map((s) => s.toLowerCase()));
  const followedTopics = new Set<string>((options.followedTopics ?? []).map((t) => t.toLowerCase()));
  const followedRegulators = new Set<string>((options.followedRegulators ?? []).map((r) => r.toUpperCase()));
  const recentReadSet = new Set<string>([
    ...decayed.recentReadIds,
    ...(options.recentReadIds ?? []),
  ]);

  const isColdStart = !decayed.enabled || decayed.signalCount < COLD_START_MIN_SIGNALS;

  // Single linear pass: count 6h channel frequency and find editorial score ceiling.
  const count6hBySource = new Map<string, number>();
  let maxEditorialScore = 12;
  const validStories: Array<{ story: Story; latestMs: number; leadSourceId: string }> = [];

  for (const story of stories) {
    const lead = story.articles[0];
    if (!lead) continue;
    const leadSourceId = normalizeSourceId(lead.sourceId) ?? lead.sourceId.toLowerCase();
    const latestMs = getLatestPublishedMs(story);
    validStories.push({ story, latestMs, leadSourceId });

    if (Number.isFinite(story.score) && story.score > maxEditorialScore) {
      maxEditorialScore = story.score;
    }

    if (Number.isFinite(latestMs)) {
      const clampedMs = Math.min(latestMs, safeNow + MAX_FUTURE_SKEW_MS);
      const ageMs = safeNow - clampedMs;
      if (ageMs <= FLOOD_WINDOW_MS) {
        count6hBySource.set(leadSourceId, (count6hBySource.get(leadSourceId) ?? 0) + 1);
      }
    }
  }

  const candidates: Candidate[] = [];

  for (const entry of validStories) {
    const { story, latestMs, leadSourceId } = entry;
    const lead = story.articles[0];
    const meta = SOURCE_BY_ID.get(leadSourceId);
    const leadSourceName = lead.sourceName || meta?.name || leadSourceId;
    const regulators = collectStoryRegulators(story);
    const outletCount = getOutletCount(story);
    const clampedLatestMs = Number.isFinite(latestMs) ? Math.min(latestMs, safeNow + MAX_FUTURE_SKEW_MS) : Number.NEGATIVE_INFINITY;
    const ageHours = Number.isFinite(clampedLatestMs) ? Math.max(0, (safeNow - clampedLatestMs) / HOUR_MS) : 999;

    const officialMs = getLatestOfficialPublishedMs(story);
    const clampedOfficialMs = Number.isFinite(officialMs) ? Math.min(officialMs, safeNow + MAX_FUTURE_SKEW_MS) : Number.NEGATIVE_INFINITY;
    const officialAgeHours = Number.isFinite(clampedOfficialMs) ? Math.max(0, (safeNow - clampedOfficialMs) / HOUR_MS) : 999;

    const isUrgentDirective = regulators.length > 0 && officialAgeHours < pinWindowHours;
    const isHighConsensus = outletCount >= 3 && ageHours < consensusPinHours;

    const isLeadMuted = mutedOrPaused.has(leadSourceId);
    const mutedRegHit = findMutedRegulatorInStory(story, mutedOrPaused);
    const mutedRegulator = mutedRegHit?.regulator ?? null;
    if (mutedRegHit && !warningMap.has(mutedRegHit.sourceId)) {
      warningMap.set(
        mutedRegHit.sourceId,
        buildRegulatorWarning(mutedRegHit.sourceId, mutedRegHit.regulator, mutedRegHit.sourceName),
      );
    }
    const mutedNonOfficial = isLeadMuted && !mutedRegulator && !isUrgentDirective;
    const regulatorDowngraded = Boolean(mutedRegulator);
    const suppressed = mutedNonOfficial || (regulatorDowngraded && !isUrgentDirective);

    const count6h = count6hBySource.get(leadSourceId) ?? 0;
    const floodDamped = !isUrgentDirective && count6h > FLOOD_THRESHOLD;
    const channelDamp = floodDamped ? 1 / Math.sqrt(count6h - 3) : 1;

    const safeScore = Number.isFinite(story.score) && story.score > 0 ? story.score : 0;
    const baseEditorial = clamp01(safeScore / maxEditorialScore);

    const affinity = measureAffinity(story, leadSourceId, regulators, decayed);
    const tasteNorm = clamp01(0.5 + Math.tanh(affinity.total / 5) * 0.5);

    let explicitBonus = 0;
    if (boostedSources.has(leadSourceId)) explicitBonus += BOOST_SOURCE_BONUS;
    else if (followedSources.has(leadSourceId)) explicitBonus += FOLLOW_SOURCE_BONUS;
    if (story.topic && followedTopics.has(story.topic.toLowerCase())) explicitBonus += FOLLOW_TOPIC_BONUS;
    if (regulators.some((reg) => followedRegulators.has(reg))) explicitBonus += FOLLOW_REGULATOR_BONUS;

    const rawExploit = isColdStart
      ? decayed.enabled
        ? 0.75 * baseEditorial + 0.25 * tasteNorm
        : baseEditorial
      : 0.35 * baseEditorial + 0.65 * tasteNorm;
    const exploitScore = clamp01(rawExploit + explicitBonus) * channelDamp;

    const corroboration = clamp01((outletCount - 1) / 3);
    const freshness = Math.exp(-ageHours / 18) * channelDamp;
    const consensusScore = 0.45 * corroboration + 0.55 * freshness;

    const topicKey = normalizeFacetKey('topics', story.topic ?? '') ?? 'other';
    const topicSeen = ownNumber(options.seenTopics, topicKey);
    const sourceSeen = ownNumber(options.seenSources, leadSourceId);
    const topicFam = Math.max(0, topicSeen) + Math.abs(affinity.topicAffinity);
    const sourceFam = Math.max(0, sourceSeen) + Math.abs(affinity.sourceAffinity);
    const exploreScore =
      0.55 * (1 / Math.sqrt(1 + topicFam)) + 0.45 * (1 / Math.sqrt(1 + sourceFam));

    const freshFactor = ageHours < 36 ? 1 : 0.35;
    const serendipityScore = hashUnit(story.id, seed) * freshFactor;

    let adaptiveScore =
      EXPLOIT_WEIGHT * exploitScore +
      CONSENSUS_WEIGHT * consensusScore +
      EXPLORE_WEIGHT * exploreScore +
      SERENDIPITY_WEIGHT * serendipityScore;
    if (!Number.isFinite(adaptiveScore)) adaptiveScore = 0;

    const readCooldownApplied = recentReadSet.has(story.id);
    if (readCooldownApplied) {
      adaptiveScore -= READ_COOLDOWN_PENALTY;
    }

    if (mutedNonOfficial) {
      adaptiveScore -= MUTED_SOURCE_PENALTY;
    } else if (regulatorDowngraded) {
      adaptiveScore -= isUrgentDirective ? REGULATOR_URGENT_PENALTY : REGULATOR_ROUTINE_PENALTY;
    }

    const drivers = computeStoryDrivers(story, decayed, {
      leadSourceId,
      leadSourceName,
      regulators,
      outletCount,
      isUrgentDirective,
      isHighConsensus,
      mutedRegulator,
      mutedNonOfficial,
      regulatorDowngraded,
      readCooldownApplied,
      followedSources,
      boostedSources,
      followedTopics,
      followedRegulators,
      ...affinity,
    });

    candidates.push({
      story,
      leadSourceId,
      leadSourceName,
      regulators,
      isUrgentDirective,
      isHighConsensus,
      outletCount,
      ageHours,
      publishedMs: Number.isFinite(latestMs) ? latestMs : 0,
      baseEditorial,
      exploitScore,
      consensusScore,
      exploreScore,
      serendipityScore,
      adaptiveScore: roundScore(adaptiveScore),
      tasteAffinity: affinity.total,
      readCooldownApplied,
      regulatorDowngraded,
      mutedNonOfficial,
      mutedRegulator,
      floodDamped,
      bucket: 'exploit',
      drivers,
      suppressed,
    });
  }

  candidates.sort(compareCandidates);

  const active = candidates.filter((c) => !c.suppressed);
  const suppressed = candidates.filter((c) => c.suppressed);

  // Mandatory Public-Interest Pin inside Top 5:
  // prefer urgent <24h official directives (even if muted!), else >=3-outlet consensus <18h.
  const pinIds = new Set<string>();
  const urgentPick = active.find((c) => c.isUrgentDirective);
  const consensusPick = active.find((c) => c.isHighConsensus && !pinIds.has(c.story.id));
  if (urgentPick) {
    pinIds.add(urgentPick.story.id);
    urgentPick.bucket = 'pinned';
  }
  if (!urgentPick && consensusPick) {
    pinIds.add(consensusPick.story.id);
    consensusPick.bucket = 'pinned';
  } else if (urgentPick && consensusPick && active.indexOf(consensusPick) < 5) {
    pinIds.add(consensusPick.story.id);
    consensusPick.bucket = 'pinned';
  }

  // Pull pinned story into Top 5 if user's bubble pushed it past index 4.
  for (const pinId of pinIds) {
    const idx = active.findIndex((c) => c.story.id === pinId);
    if (idx >= 5) {
      const [pinnedItem] = active.splice(idx, 1);
      const targetSlot = pinnedItem.regulatorDowngraded ? 4 : Math.min(3, active.length);
      active.splice(targetSlot, 0, pinnedItem);
    }
  }

  // Portfolio slotting (70 / 15 / 10 / 5) over non-pinned active stories.
  const unpinnedActive = active.filter((c) => !pinIds.has(c.story.id));
  const remaining = unpinnedActive.length;
  const targetConsensus = remaining >= 6 ? Math.max(1, Math.round(remaining * CONSENSUS_WEIGHT)) : 0;
  const targetExplore = remaining >= 5 ? Math.max(1, Math.round(remaining * EXPLORE_WEIGHT)) : 0;
  const targetSerendipity = remaining >= 10 ? Math.max(1, Math.round(remaining * SERENDIPITY_WEIGHT)) : 0;

  let consensusAssigned = 0;
  if (targetConsensus > 0) {
    const consensusPool = [...unpinnedActive]
      .filter((c) => c.outletCount >= 2 || c.consensusScore >= 0.45)
      .sort((a, b) => b.consensusScore - a.consensusScore || compareCandidates(a, b));
    for (const item of consensusPool) {
      if (consensusAssigned >= targetConsensus) break;
      item.bucket = 'consensus';
      consensusAssigned += 1;
    }
  }

  let exploreAssigned = 0;
  if (targetExplore > 0) {
    const explorePool = [...unpinnedActive]
      .filter((c) => c.bucket === 'exploit')
      .sort((a, b) => b.exploreScore - a.exploreScore || compareCandidates(a, b));
    for (const item of explorePool) {
      if (exploreAssigned >= targetExplore) break;
      item.bucket = 'explore';
      item.drivers.push({
        code: 'explore',
        weight: 20,
        en: 'Fresh topic to broaden your brief',
        am: 'አዲስ እይታ ለማግኘት',
      });
      exploreAssigned += 1;
    }
  }

  let serendipityAssigned = 0;
  if (targetSerendipity > 0) {
    const serendipityPool = [...unpinnedActive]
      .filter((c) => c.bucket === 'exploit' && !c.readCooldownApplied)
      .sort((a, b) => b.serendipityScore - a.serendipityScore || compareCandidates(a, b));
    for (const item of serendipityPool) {
      if (serendipityAssigned >= targetSerendipity) break;
      item.bucket = 'serendipity';
      item.drivers.push({
        code: 'serendipity',
        weight: 18,
        en: 'Discovery pick for you',
        am: 'ለእርስዎ ልዩ ምርጫ',
      });
      serendipityAssigned += 1;
    }
  }

  const ordered = applyDiversityCap([...active, ...suppressed], maxConsecutive);

  const stats: RankStats = {
    exploit: 0,
    consensus: 0,
    explore: 0,
    serendipity: 0,
    pinned: 0,
    durationMs: 0,
  };

  const rankedStories: RankedStory[] = ordered.map((item) => {
    stats[item.bucket] += 1;
    const out: RankedStory = {
      story: item.story,
      adaptiveScore: item.adaptiveScore,
      bucket: item.bucket,
      reasons: formatStoryReason(item.drivers),
    };
    if (item.regulatorDowngraded) {
      out.regulatorDowngraded = true;
    }
    return out;
  });

  stats.durationMs = Math.max(0, Math.round((currentTimeMs() - startedAt) * 1000) / 1000);

  return {
    stories: rankedStories,
    warnings: [...warningMap.values()],
    stats,
  };
}

// ---------------------------------------------------------------------------
// LocalStorage-first persistence + optional Telegram CloudStorage sync (<4KB)
// ---------------------------------------------------------------------------

function cloudTasteKey(userId = 'anon'): string {
  const cleaned = (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'anon';
  return `zb_${cleaned}_taste_v1`;
}

export function loadTasteProfile(storageKey: string = TASTE_STORAGE_KEY): TasteProfile {
  if (typeof window === 'undefined') return createEmptyTasteProfile();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw || raw.length > MAX_RAW_TASTE_JSON_CHARS) return createEmptyTasteProfile();
    return normalizeTasteProfile(JSON.parse(raw));
  } catch {
    return createEmptyTasteProfile();
  }
}

export function saveTasteProfile(
  profile: TasteProfile,
  storageKey: string = TASTE_STORAGE_KEY,
): TasteProfile {
  const enforced = enforceProfileBudget(profile);
  if (typeof window === 'undefined') return enforced;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(enforced));
  } catch {
    // Graceful degradation on quota errors or restricted WebViews.
  }
  return enforced;
}

export function recordLocalSignal(
  event: FeedSignalEvent,
  storageKey: string = TASTE_STORAGE_KEY,
  nowMs?: number,
): TasteProfile {
  const current = loadTasteProfile(storageKey);
  const updated = applySignal(current, event, nowMs);
  return saveTasteProfile(updated, storageKey);
}

export function resetLocalTasteProfile(
  storageKey: string = TASTE_STORAGE_KEY,
  nowMs: number = Date.now(),
): TasteProfile {
  const existing = loadTasteProfile(storageKey);
  const reset = resetTasteProfile(nowMs, existing);
  return saveTasteProfile(reset, storageKey);
}

export function serializeTasteForCloud(profile: TasteProfile): string | null {
  const enforced = enforceProfileBudget(profile, TASTE_MAX_BYTES);
  const json = JSON.stringify(enforced);
  const bytes = getUtf8ByteLength(json);
  if (bytes > TASTE_MAX_BYTES || bytes >= CLOUD_TOTAL_SAFE_BYTES) return null;
  return json;
}

export function syncTasteToCloud(profile: TasteProfile, userId = 'anon'): boolean {
  if (typeof window === 'undefined') return false;
  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg) || !supportsTelegramVersion(tg, '6.9') || !tg.CloudStorage) {
    return false;
  }
  const payload = serializeTasteForCloud(profile);
  if (!payload) return false;
  try {
    tg.CloudStorage.setItem(cloudTasteKey(userId), payload, () => {
      // Fire-and-forget; localStorage remains the primary fast store.
    });
    return true;
  } catch {
    return false;
  }
}

export function loadTasteFromCloud(userId = 'anon'): Promise<TasteProfile | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg) || !supportsTelegramVersion(tg, '6.9') || !tg.CloudStorage) {
    return Promise.resolve(null);
  }
  const cloud = tg.CloudStorage;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: TasteProfile | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 3000);
    try {
      cloud.getItem(cloudTasteKey(userId), (error, rawValue) => {
        if (error || !rawValue || rawValue.length > MAX_RAW_TASTE_JSON_CHARS) {
          finish(null);
          return;
        }
        try {
          finish(normalizeTasteProfile(JSON.parse(rawValue)));
        } catch {
          finish(null);
        }
      });
    } catch {
      finish(null);
    }
  });
}
