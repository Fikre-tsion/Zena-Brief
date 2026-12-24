import { todayKey } from './format';
import { REGULATORS, TOPICS, type Lang, type Regulator, type Topic } from './sources';
import type { LangFilter, TopicFilter } from './story-helpers';
import { getTelegram, isTelegramContext, supportsTelegramVersion } from './telegram';

export type ProProvider = 'telebirr' | 'chapa';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface StoredPrefs {
  ui: Lang;
  langFilter: LangFilter;
  topic: TopicFilter;
  savedIds: string[];
  askDate: string;
  askCount: number;
  proPreview: boolean;
  proProvider?: ProProvider;
  followedRegulators?: Regulator[];
  followedTopics?: Topic[];
  theme?: ThemePreference;
}

const MAX_SAVED_IDS = 120;
const CLOUD_MAX_BYTES = 4096;
const CLOUD_TIMEOUT_MS = 3000;
const THEME_CACHE_KEY = 'zb:theme';

const VALID_LANGS = new Set<string>(['en', 'am']);
const VALID_LANG_FILTERS = new Set<string>(['all', 'en', 'am']);
const VALID_TOPICS = new Set<string>(['all', 'official', ...TOPICS]);
const VALID_TOPIC_VALUES = new Set<string>(TOPICS);
const VALID_REGULATORS = new Set<string>(REGULATORS);
const VALID_THEMES = new Set<string>(['system', 'light', 'dark']);

function sanitizeUserId(userId: string): string {
  const cleaned = (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, 64) || 'anon';
}

export function prefsKey(userId: string): string {
  return `zb:${sanitizeUserId(userId)}:prefs`;
}

// Telegram CloudStorage keys allow only [A-Za-z0-9_-]{1,128} (no colons).
function cloudPrefsKey(userId: string): string {
  return `zb_${sanitizeUserId(userId)}_prefs`;
}

export function defaultPrefs(): StoredPrefs {
  return {
    ui: 'en',
    langFilter: 'all',
    topic: 'all',
    savedIds: [],
    askDate: todayKey(),
    askCount: 0,
    proPreview: false,
    followedRegulators: [],
    followedTopics: [],
    theme: 'system',
  };
}

function dedupeStrings(items: unknown, limit: number): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 120 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= limit) break;
  }
  return out;
}

function normalizeRegulators(items: unknown): Regulator[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<Regulator>();
  for (const item of items) {
    if (typeof item === 'string' && VALID_REGULATORS.has(item)) {
      seen.add(item as Regulator);
    }
  }
  return [...seen];
}

function normalizeTopics(items: unknown): Topic[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<Topic>();
  for (const item of items) {
    if (typeof item === 'string' && VALID_TOPIC_VALUES.has(item)) {
      seen.add(item as Topic);
    }
  }
  return [...seen];
}

function normalizeTheme(value: unknown): ThemePreference {
  return typeof value === 'string' && VALID_THEMES.has(value)
    ? (value as ThemePreference)
    : 'system';
}

function normalizePrefs(raw: unknown): StoredPrefs {
  const fallback = defaultPrefs();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const ui: Lang = typeof obj.ui === 'string' && VALID_LANGS.has(obj.ui) ? (obj.ui as Lang) : 'en';
  const langFilter: LangFilter =
    typeof obj.langFilter === 'string' && VALID_LANG_FILTERS.has(obj.langFilter)
      ? (obj.langFilter as LangFilter)
      : 'all';
  const topic: TopicFilter =
    typeof obj.topic === 'string' && VALID_TOPICS.has(obj.topic)
      ? (obj.topic as TopicFilter)
      : 'all';
  const savedIds = dedupeStrings(obj.savedIds, MAX_SAVED_IDS);
  const askDate =
    typeof obj.askDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.askDate)
      ? obj.askDate
      : fallback.askDate;
  const askCount =
    typeof obj.askCount === 'number' && Number.isFinite(obj.askCount) && obj.askCount >= 0
      ? Math.floor(obj.askCount)
      : 0;
  const proPreview = obj.proPreview === true;
  const proProvider: ProProvider | undefined =
    obj.proProvider === 'telebirr' || obj.proProvider === 'chapa' ? obj.proProvider : undefined;
  const followedRegulators = normalizeRegulators(obj.followedRegulators);
  const followedTopics = normalizeTopics(obj.followedTopics);
  const theme = normalizeTheme(obj.theme);

  return {
    ui,
    langFilter,
    topic,
    savedIds,
    askDate,
    askCount,
    proPreview,
    ...(proProvider ? { proProvider } : {}),
    followedRegulators,
    followedTopics,
    theme,
  };
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length;
}

function serializeForCloud(prefs: StoredPrefs): string | null {
  let savedIds = prefs.savedIds.slice(0, MAX_SAVED_IDS);
  while (savedIds.length >= 0) {
    const candidate: StoredPrefs = { ...prefs, savedIds };
    const json = JSON.stringify(candidate);
    if (utf8ByteLength(json) <= CLOUD_MAX_BYTES) return json;
    if (savedIds.length === 0) return null;
    savedIds = savedIds.slice(0, Math.floor(savedIds.length * 0.75));
  }
  return null;
}

function getCloudStorage() {
  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg) || !supportsTelegramVersion(tg, '6.9')) return null;
  return tg.CloudStorage ?? null;
}

export function loadPrefs(userId: string): StoredPrefs {
  if (typeof window === 'undefined') return defaultPrefs();
  try {
    const raw = window.localStorage.getItem(prefsKey(userId));
    if (!raw) return defaultPrefs();
    return normalizePrefs(JSON.parse(raw));
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(userId: string, prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizePrefs(prefs);
  const localJson = JSON.stringify(normalized);

  try {
    window.localStorage.setItem(prefsKey(userId), localJson);
    // Keep a lightweight mirror for the synchronous anti-FOUC inline script.
    window.localStorage.setItem(THEME_CACHE_KEY, normalized.theme ?? 'system');
  } catch {
    // Ignore quota or restricted WebView storage errors.
  }

  const cloud = getCloudStorage();
  if (!cloud) return;

  const cloudJson = serializeForCloud(normalized);
  if (!cloudJson) return;

  try {
    cloud.setItem(cloudPrefsKey(userId), cloudJson, () => {
      // Fire-and-forget sync; localStorage remains the primary fast store.
    });
  } catch {
    // Ignore CloudStorage failures silently on older/offline clients.
  }
}

/**
 * Optionally merges preferences stored in Telegram CloudStorage (Bot API 6.9+)
 * so saved stories, followed topics/regulators, and theme follow a user across devices.
 */
export function hydratePrefsFromCloud(userId: string): Promise<StoredPrefs | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const cloud = getCloudStorage();
  if (!cloud) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: StoredPrefs | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };

    const timer = window.setTimeout(() => finish(null), CLOUD_TIMEOUT_MS);

    try {
      cloud.getItem(cloudPrefsKey(userId), (error, rawValue) => {
        if (error || !rawValue) {
          finish(null);
          return;
        }
        try {
          const remote = normalizePrefs(JSON.parse(rawValue));
          const local = loadPrefs(userId);
          const today = todayKey();

          const mergedSaved = dedupeStrings(
            [...local.savedIds, ...remote.savedIds],
            MAX_SAVED_IDS,
          );
          const mergedRegulators = normalizeRegulators([
            ...(local.followedRegulators ?? []),
            ...(remote.followedRegulators ?? []),
          ]);
          const mergedTopics = normalizeTopics([
            ...(local.followedTopics ?? []),
            ...(remote.followedTopics ?? []),
          ]);

          const askCount =
            local.askDate === today && remote.askDate === today
              ? Math.max(local.askCount, remote.askCount)
              : remote.askDate === today
                ? remote.askCount
                : local.askDate === today
                  ? local.askCount
                  : 0;

          const merged: StoredPrefs = {
            ...remote,
            savedIds: mergedSaved,
            followedRegulators: mergedRegulators,
            followedTopics: mergedTopics,
            theme: remote.theme ?? local.theme ?? 'system',
            askDate: today,
            askCount,
            proPreview: local.proPreview || remote.proPreview,
            ...(remote.proProvider ?? local.proProvider
              ? { proProvider: remote.proProvider ?? local.proProvider }
              : {}),
          };

          try {
            window.localStorage.setItem(prefsKey(userId), JSON.stringify(merged));
            window.localStorage.setItem(THEME_CACHE_KEY, merged.theme ?? 'system');
          } catch {
            // Non-fatal.
          }
          finish(merged);
        } catch {
          finish(null);
        }
      });
    } catch {
      finish(null);
    }
  });
}
