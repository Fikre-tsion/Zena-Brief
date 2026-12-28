'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { canStoreFullText } from './source-catalog';
import type { Lang, Story } from './sources';

export interface StoryTranslation {
  title: string;
  snippet?: string;
  lang: Lang;
  provider: string;
}

export type TranslationMap = Record<string, StoryTranslation>;

const STORAGE_KEY = 'zb:translations:v1';
const ETHIOPIC_RE = /[\u1200-\u139F]/;
const MAX_STORED = 220;

export function makeTranslationKey(targetLang: Lang, storyId: string): string {
  return `${targetLang}:${storyId}`;
}

export function detectTextScript(text: string): Lang {
  return ETHIOPIC_RE.test(text) ? 'am' : 'en';
}

function loadStoredTranslations(): TranslationMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as TranslationMap) : {};
  } catch {
    return {};
  }
}

function persistTranslations(map: TranslationMap): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(map);
    const trimmed: TranslationMap =
      keys.length > MAX_STORED
        ? Object.fromEntries(keys.slice(keys.length - MAX_STORED).map((k) => [k, map[k]]))
        : map;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors.
  }
}

/**
 * Fetches and caches live bilingual EN <-> AM translations for stories whose
 * native headline/summary does not match the active UI language.
 */
export function useStoryTranslations(
  stories: readonly Story[],
  targetLang: Lang,
  priorityStory: Story | null = null,
): {
  translations: TranslationMap;
  translating: boolean;
  translatingFull: boolean;
  getHeadline: (story: Story) => { text: string; lang: Lang; translated: boolean };
  getSummary: (story: Story) => { text: string; lang: Lang; translated: boolean };
  getFullText: (story: Story) => { text: string; lang: Lang; translated: boolean };
} {
  const [translations, setTranslations] = useState<TranslationMap>({});
  const [fullTranslations, setFullTranslations] = useState<TranslationMap>({});
  const [translating, setTranslating] = useState(false);
  const [translatingFull, setTranslatingFull] = useState(false);
  const inFlightKeys = useRef<Set<string>>(new Set());
  const failedKeys = useRef<Set<string>>(new Set());
  const fullInFlight = useRef<Set<string>>(new Set());
  const fullFailed = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const loaded = loadStoredTranslations();
    if (Object.keys(loaded).length > 0) {
      setTranslations(loaded);
    }
  }, []);

  const requestBatch = useCallback(
    async (candidates: Story[]) => {
      const payloadItems = candidates.slice(0, 14).map((story) => {
        const art = story.articles.find((a) => a.lang !== targetLang) ?? story.articles[0];
        const summarySrc =
          targetLang === 'am'
            ? story.summary?.en || art.snippet || ''
            : story.summary?.am || art.snippet || '';
        return {
          id: story.id,
          title: art.title,
          ...(summarySrc && summarySrc !== art.title ? { snippet: summarySrc } : {}),
        };
      });

      if (payloadItems.length === 0) return;

      const keys = payloadItems.map((it) => makeTranslationKey(targetLang, it.id));
      keys.forEach((k) => inFlightKeys.current.add(k));
      setTranslating(true);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetLang, items: payloadItems }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          translations?: Record<string, { title: string; snippet?: string; provider?: string }>;
        };
        const returned = data.translations ?? {};

        setTranslations((prev) => {
          const next: TranslationMap = { ...prev };
          let changed = false;
          for (const item of payloadItems) {
            const tr = returned[item.id];
            const key = makeTranslationKey(targetLang, item.id);
            if (tr && tr.title) {
              next[key] = {
                title: tr.title,
                ...(tr.snippet ? { snippet: tr.snippet } : {}),
                lang: targetLang,
                provider: tr.provider ?? 'auto',
              };
              changed = true;
            } else {
              failedKeys.current.add(key);
            }
          }
          if (changed) {
            persistTranslations(next);
            return next;
          }
          return prev;
        });
      } catch {
        keys.forEach((k) => failedKeys.current.add(k));
      } finally {
        keys.forEach((k) => inFlightKeys.current.delete(k));
        if (inFlightKeys.current.size === 0) setTranslating(false);
      }
    },
    [targetLang],
  );

  useEffect(() => {
    const queue: Story[] = [];
    const seenIds = new Set<string>();

    const checkStory = (story: Story | null | undefined) => {
      if (!story || seenIds.has(story.id)) return;
      const nativeMatch = story.articles.find(
        (a) => a.lang === targetLang && detectTextScript(a.title) === targetLang,
      );
      if (nativeMatch) return;

      const key = makeTranslationKey(targetLang, story.id);
      if (translations[key] || inFlightKeys.current.has(key) || failedKeys.current.has(key)) return;

      seenIds.add(story.id);
      queue.push(story);
    };

    checkStory(priorityStory);
    for (const s of stories.slice(0, 18)) {
      checkStory(s);
    }

    if (queue.length > 0) {
      void requestBatch(queue);
    }
  }, [priorityStory, requestBatch, stories, targetLang, translations]);

  // Translate the COMPLETE fullText when a reader opens a story in Full Coverage.
  useEffect(() => {
    if (!priorityStory) return;
    const lead = priorityStory.articles[0];
    if (!lead || !canStoreFullText(lead.sourceId)) return;
    const sourceFull = lead.fullText || lead.snippet || '';
    if (!sourceFull || detectTextScript(sourceFull) === targetLang) return;

    const key = makeTranslationKey(targetLang, priorityStory.id);
    if (fullTranslations[key] || fullInFlight.current.has(key) || fullFailed.current.has(key)) return;

    fullInFlight.current.add(key);
    setTranslatingFull(true);

    void (async () => {
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLang,
            fullMode: true,
            items: [{ id: priorityStory.id, sourceId: lead.sourceId, title: lead.title, snippet: sourceFull }],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          translations?: Record<string, { title: string; snippet?: string; provider?: string }>;
        };
        const tr = data.translations?.[priorityStory.id];
        if (tr?.snippet) {
          setFullTranslations((prev) => ({
            ...prev,
            [key]: {
              title: tr.title || lead.title,
              snippet: tr.snippet,
              lang: targetLang,
              provider: tr.provider ?? 'auto',
            },
          }));
        } else {
          fullFailed.current.add(key);
        }
      } catch {
        fullFailed.current.add(key);
      } finally {
        fullInFlight.current.delete(key);
        if (fullInFlight.current.size === 0) setTranslatingFull(false);
      }
    })();
  }, [fullTranslations, priorityStory, targetLang]);

  const getHeadline = useCallback(
    (story: Story): { text: string; lang: Lang; translated: boolean } => {
      const nativeMatch = story.articles.find(
        (a) => a.lang === targetLang && detectTextScript(a.title) === targetLang,
      );
      if (nativeMatch) {
        return { text: nativeMatch.title.trim(), lang: targetLang, translated: false };
      }

      const cached = translations[makeTranslationKey(targetLang, story.id)];
      if (cached?.title) {
        return { text: cached.title, lang: targetLang, translated: cached.provider !== 'native' };
      }

      const fallback = story.articles[0];
      const text = fallback?.title?.trim() || '';
      return { text, lang: detectTextScript(text), translated: false };
    },
    [targetLang, translations],
  );

  const getSummary = useCallback(
    (story: Story): { text: string; lang: Lang; translated: boolean } => {
      const nativeSummary = targetLang === 'am' ? story.summary?.am : story.summary?.en;
      if (nativeSummary && detectTextScript(nativeSummary) === targetLang) {
        return { text: nativeSummary.trim(), lang: targetLang, translated: false };
      }

      const nativeArticle = story.articles.find(
        (a) => a.lang === targetLang && a.snippet && detectTextScript(a.snippet) === targetLang,
      );
      if (nativeArticle?.snippet) {
        return { text: nativeArticle.snippet.trim(), lang: targetLang, translated: false };
      }

      const cached = translations[makeTranslationKey(targetLang, story.id)];
      if (cached?.snippet) {
        return { text: cached.snippet, lang: targetLang, translated: cached.provider !== 'native' };
      }

      const fallback = story.articles[0];
      const text = fallback?.snippet?.trim() || '';
      return { text, lang: detectTextScript(text), translated: false };
    },
    [targetLang, translations],
  );

  const getFullText = useCallback(
    (story: Story): { text: string; lang: Lang; translated: boolean } => {
      const nativeMatch = story.articles.find((a) => {
        const candidate = (canStoreFullText(a.sourceId) ? a.fullText : undefined) || a.snippet;
        return a.lang === targetLang && candidate && detectTextScript(candidate) === targetLang;
      });
      if (nativeMatch) {
        const txt = ((canStoreFullText(nativeMatch.sourceId) ? nativeMatch.fullText : undefined) || nativeMatch.snippet || '').trim();
        return { text: txt, lang: targetLang, translated: false };
      }

      const lead = story.articles[0];
      const leadAllowedFull = Boolean(lead && canStoreFullText(lead.sourceId));
      const fullCached = fullTranslations[makeTranslationKey(targetLang, story.id)];
      if (leadAllowedFull && fullCached?.snippet) {
        return { text: fullCached.snippet, lang: targetLang, translated: fullCached.provider !== 'native' };
      }

      const text = ((leadAllowedFull ? lead?.fullText : undefined) || lead?.snippet || '').trim();
      return { text, lang: detectTextScript(text), translated: false };
    },
    [fullTranslations, targetLang],
  );

  return { translations, translating, translatingFull, getHeadline, getSummary, getFullText };
}
