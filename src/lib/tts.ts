import { canStoreFullText } from './source-catalog';
import type { Lang, Story } from './sources';

export interface SpeechSupport {
  supported: boolean;
  hasAmharic: boolean;
  hasEnglish: boolean;
  voiceCount: number;
}

export const SPEECH_MAX_CHUNK = 175;
export const SPEECH_RATES = [0.85, 1, 1.25, 1.5] as const;
export type SpeechRate = (typeof SPEECH_RATES)[number];

/**
 * Cleans article / AI answer text so screen listeners hear smooth spoken prose
 * instead of raw URLs, citation brackets like `[1]`, or `#Video_News` tags.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[\d+\]/g, '')
    .replace(/#([A-Za-z0-9_\u1200-\u137F]+)/g, (_m, tag: string) =>
      tag.replace(/_/g, ' '),
    )
    .replace(/[*_`~>]+/g, ' ')
    .replace(/\s+([.,!?;:።፧])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes written Ethiopian news/regulatory prose into smooth broadcast-radio
 * phrasing before neural TTS synthesis (expands NBE/ECMA/ESX/FX/ETB/directive codes).
 */
export function normalizeForBroadcastSpeech(raw: string, lang: Lang): string {
  let out = cleanTextForSpeech(raw);
  if (!out) return '';

  if (lang === 'am') {
    out = out
      .replace(/\b(FXD|SBB)\/(\d{1,3})\/(\d{4})\b/gi, (_m, prefix: string, num: string, year: string) =>
        `መመሪያ ${prefix.toUpperCase()} ${num} ${year}`,
      )
      .replace(/(\d[\d,]*(?:\.\d+)?)\s*ETB\b/gi, '$1 ብር')
      .replace(/\bETB\s*(\d[\d,]*(?:\.\d+)?)/gi, '$1 ብር')
      .replace(/\$\s*(\d+(?:\.\d+)?)\s*B\b/gi, '$1 ቢሊዮን ዶላር')
      .replace(/\bUSD\s*(\d[\d,]*(?:\.\d+)?)/gi, '$1 ዶላር')
      .replace(/\bNBE\b/g, 'የኢትዮጵያ ብሔራዊ ባንክ')
      .replace(/\bECMA\b/g, 'የኢትዮጵያ ካፒታል ገበያ ባለስልጣን')
      .replace(/\bESX\b/g, 'የኢትዮጵያ ሰነደ ሙዓለ ንዋዮች ገበያ')
      .replace(/\bCBE\b/g, 'የኢትዮጵያ ንግድ ባንክ')
      .replace(/\bIMF\b/g, 'ዓለም አቀፍ የገንዘብ ፈንድ')
      .replace(/\bFX\b/g, 'የውጭ ምንዛሬ')
      .replace(/\bUSD\b/g, 'ዶላር')
      .replace(/\bETB\b/g, 'ብር');
    return out.replace(/\s+/g, ' ').trim();
  }

  out = out
    .replace(/\b(FXD|SBB)\/(\d{1,3})\/(\d{4})\b/gi, (_m, prefix: string, num: string, year: string) => {
      const spaced = prefix.toUpperCase().split('').join(' ');
      return `${spaced} ${num} of ${year}`;
    })
    .replace(/\bFY\s*(\d{2})\/(\d{2})\b/gi, 'fiscal year 20$1 to $2')
    .replace(/\$\s*(\d+(?:\.\d+)?)\s*B\b/gi, '$1 billion US dollars')
    .replace(/\$\s*(\d+(?:\.\d+)?)\s*M\b/gi, '$1 million US dollars')
    .replace(/\b(\d+(?:\.\d+)?)\s*B\s+ETB\b/gi, '$1 billion birr')
    .replace(/\bETB\s*(\d[\d,]*)\.(\d{2})\b/gi, '$1 birr $2')
    .replace(/\b(\d[\d,]*)\.(\d{2})\s*ETB\b/gi, '$1 birr $2')
    .replace(/\bETB\s*(\d[\d,]*)\b/gi, '$1 birr')
    .replace(/\b(\d[\d,]*)\s*ETB\b/gi, '$1 birr')
    .replace(/\bUSD\s*(\d[\d,]*(?:\.\d+)?)\b/gi, '$1 US dollars')
    .replace(/\bNBE\b/g, 'National Bank of Ethiopia')
    .replace(/\bECMA\b/g, 'Ethiopian Capital Market Authority')
    .replace(/\bESX\b/g, 'Ethiopian Securities Exchange')
    .replace(/\bUNECA\b/g, 'U N Economic Commission for Africa')
    .replace(/\bOCHA\b/g, 'U N Humanitarian Affairs')
    .replace(/\bCBE\b/g, 'Commercial Bank of Ethiopia')
    .replace(/\bBoA\b/g, 'Bank of Abyssinia')
    .replace(/\bIMF\b/g, 'I M F')
    .replace(/\bFX\b/g, 'foreign exchange')
    .replace(/\bUSD\b/g, 'US dollars')
    .replace(/\bETB\b/g, 'Ethiopian birr')
    .replace(/\bEAT\b/g, 'East Africa Time');

  return out.replace(/\s+/g, ' ').trim();
}

function escapeSsmlXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds valid Azure Neural Speech SSML with natural 280ms radio pauses
 * after Latin and Ethiopic sentence terminators.
 */
export function buildAzureSsml(text: string, lang: Lang, voiceName: string): string {
  const xmlLang = lang === 'am' ? 'am-ET' : 'en-US';
  const safeText = escapeSsmlXml(text).replace(
    /([.!?።፧])(\s+)(?=\S)/g,
    '$1<break time="280ms"/>$2',
  );
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}"><voice name="${escapeSsmlXml(voiceName)}">${safeText}</voice></speak>`;
}

/**
 * Splits prose into sentence-aligned chunks <= `maxLen` characters.
 * Bypasses the notorious Chrome / Android WebView ~15-second utterance cutoff bug
 * and respects both Latin (`. ! ?`) and Ethiopic (`። ፧`) full stops.
 */
export function chunkForSpeech(raw: string, maxLen = SPEECH_MAX_CHUNK): string[] {
  const cleaned = cleanTextForSpeech(raw);
  if (!cleaned) return [];

  // Split after Latin or Ethiopic sentence terminators while keeping them attached.
  const sentences = cleaned
    .split(/(?<=[.!?።፧])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
      continue;
    }

    // Sub-split overly long sentences on commas/semicolons (including Ethiopic ፣ / ፤).
    const clauses = sentence
      .split(/(?<=[,;:\u1363\u1364])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    let buffer = '';
    for (const clause of clauses) {
      const candidate = buffer ? `${buffer} ${clause}` : clause;
      if (candidate.length <= maxLen) {
        buffer = candidate;
        continue;
      }

      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }

      if (clause.length <= maxLen) {
        buffer = clause;
        continue;
      }

      // Final word-boundary fallback if a single clause exceeds maxLen.
      let rest = clause;
      while (rest.length > maxLen) {
        const slice = rest.slice(0, maxLen + 1);
        const cut = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('\u1361'));
        const safeCut = cut > 24 ? cut : maxLen;
        chunks.push(rest.slice(0, safeCut).trim());
        rest = rest.slice(safeCut).trim();
      }
      if (rest) buffer = rest;
    }

    if (buffer) chunks.push(buffer);
  }

  return chunks;
}

/**
 * Formats a concise, radio-style spoken briefing script for one story.
 */
export function formatStorySpeechScript(args: {
  sourceLabel: string;
  headline: string;
  body: string;
  lang: Lang;
  position?: { index: number; total: number };
}): string {
  const { sourceLabel, headline, body, lang, position } = args;
  const cleanTitle = cleanTextForSpeech(headline);
  const cleanBody = cleanTextForSpeech(body);
  const sep = lang === 'am' ? '።' : '.';
  const parts: string[] = [];

  if (position && position.total > 1) {
    parts.push(
      lang === 'am'
        ? `ዜና ${position.index + 1} ከ${position.total}፣ ከ${sourceLabel}${sep}`
        : `Story ${position.index + 1} of ${position.total}, from ${sourceLabel}.`,
    );
  } else if (sourceLabel) {
    parts.push(lang === 'am' ? `ከ${sourceLabel}${sep}` : `From ${sourceLabel}.`);
  }

  if (cleanTitle) {
    parts.push(cleanTitle.endsWith('.') || cleanTitle.endsWith('።') ? cleanTitle : `${cleanTitle}${sep}`);
  }
  if (cleanBody && cleanBody !== cleanTitle) {
    parts.push(cleanBody);
  }

  return parts.join(' ').trim();
}

export function extractStoryBody(story: Story, lang: Lang, includeFull = false): string {
  const preferred = story.articles.find((a) => a.lang === lang) ?? story.articles[0];
  if (
    includeFull &&
    preferred &&
    canStoreFullText(preferred.sourceId) &&
    preferred.fullText &&
    preferred.fullText.trim().length > 40
  ) {
    return preferred.fullText.trim();
  }
  const summary = lang === 'am' ? story.summary?.am : story.summary?.en;
  if (summary && summary.trim()) return summary.trim();
  return preferred?.snippet?.trim() || '';
}

export function canSpeak(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Loads system voices cleanly, waiting briefly for Chrome / Android WebView's
 * asynchronous `voiceschanged` event when `getVoices()` initially returns [].
 */
export function loadVoicesAsync(timeoutMs = 700): Promise<SpeechSynthesisVoice[]> {
  if (!canSpeak()) return Promise.resolve([]);

  const synth = window.speechSynthesis;
  const current = synth.getVoices();
  if (current.length > 0) return Promise.resolve(current);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        synth.removeEventListener('voiceschanged', finish);
      } catch {
        // Ignore older engines lacking removeEventListener on SpeechSynthesis.
      }
      resolve(synth.getVoices());
    };

    try {
      synth.addEventListener('voiceschanged', finish);
    } catch {
      resolve(synth.getVoices());
      return;
    }

    window.setTimeout(finish, timeoutMs);
  });
}

export function pickVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: Lang,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (lang === 'am') {
    const exact = voices.find((v) => v.lang.toLowerCase() === 'am-et');
    if (exact) return exact;
    const loose = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('am') ||
        v.name.toLowerCase().includes('amharic'),
    );
    return loose ?? null;
  }

  const enExact = voices.find(
    (v) => v.lang.toLowerCase() === 'en-us' || v.lang.toLowerCase() === 'en-gb',
  );
  if (enExact) return enExact;
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? voices[0] ?? null;
}

export function inspectVoiceList(voices: SpeechSynthesisVoice[]): SpeechSupport {
  return {
    supported: canSpeak(),
    hasAmharic: Boolean(pickVoiceForLang(voices, 'am')),
    hasEnglish: voices.some((v) => v.lang.toLowerCase().startsWith('en')),
    voiceCount: voices.length,
  };
}

export function stopSpeaking(): void {
  if (!canSpeak()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Non-fatal in restricted WebViews.
  }
}

/**
 * Gentle Web Audio API earcons so blind / walking users immediately hear
 * playback state changes without downloading external MP3 files.
 */
export function playEarcon(kind: 'start' | 'next' | 'pause' | 'done'): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes =
      kind === 'start'
        ? [523.25, 659.25] // C5 -> E5 soft warm lift
        : kind === 'next'
          ? [587.33] // D5 subtle chime
          : kind === 'pause'
            ? [493.88, 392.0] // B4 -> G4 gentle step down
            : [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 completion triad

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.16);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Autoplay or hardware audio restrictions are non-fatal.
  }
}
