'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Lang, Story } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  canSpeak,
  chunkForSpeech,
  formatStorySpeechScript,
  inspectVoiceList,
  loadVoicesAsync,
  pickVoiceForLang,
  playEarcon,
  SPEECH_RATES,
  stopSpeaking,
  type SpeechRate,
  type SpeechSupport,
} from '@/lib/tts';

export interface AudioTrack {
  id: string;
  sourceLabel: string;
  headline: string;
  body: string;
  lang: Lang;
  altLang?: {
    lang: Lang;
    headline: string;
    body: string;
  };
  story?: Story;
}

export type AudioVoice = 'female' | 'male';
export type AudioEngine = 'studio' | 'device';
export type AudioStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'no-voice'
  | 'unsupported';

interface AudioBriefingContextValue {
  status: AudioStatus;
  engine: AudioEngine;
  voice: AudioVoice;
  queue: AudioTrack[];
  trackIndex: number;
  currentTrack: AudioTrack | null;
  chunks: string[];
  chunkIndex: number;
  currentTime: number;
  duration: number;
  rate: SpeechRate;
  expanded: boolean;
  support: SpeechSupport;
  announcement: string;
  isPlayingTrack: (id: string) => boolean;
  playQueue: (tracks: AudioTrack[], startIndex?: number, openExpanded?: boolean) => void;
  playSingle: (track: AudioTrack, openExpanded?: boolean) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  cycleRate: () => void;
  toggleVoice: () => void;
  switchCurrentLang: () => void;
  stop: () => void;
  setExpanded: (open: boolean) => void;
}

const AudioBriefingContext = createContext<AudioBriefingContextValue | null>(null);

const DEFAULT_SUPPORT: SpeechSupport = {
  supported: false,
  hasAmharic: false,
  hasEnglish: false,
  voiceCount: 0,
};

function buildStudioKey(track: AudioTrack, voice: AudioVoice): string {
  return `${track.id}:${track.lang}:${voice}:${track.headline.slice(0, 60)}`;
}

export function AudioBriefingProvider({
  ui,
  children,
}: {
  ui: Lang;
  children: ReactNode;
}) {
  const [status, setStatus] = useState<AudioStatus>('idle');
  const [engine, setEngine] = useState<AudioEngine>('studio');
  const [voice, setVoice] = useState<AudioVoice>('female');
  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [chunks, setChunks] = useState<string[]>([]);
  const [chunkIndex, setChunkIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<SpeechRate>(1);
  const [expanded, setExpanded] = useState(false);
  const [support, setSupport] = useState<SpeechSupport>(DEFAULT_SUPPORT);
  const [announcement, setAnnouncement] = useState('');

  // Refs avoid stale closures inside async loops, <audio> listeners, and MediaSession handlers.
  const runIdRef = useRef(0);
  const queueRef = useRef<AudioTrack[]>([]);
  const trackIndexRef = useRef(0);
  const chunkIndexRef = useRef(0);
  const rateRef = useRef<SpeechRate>(1);
  const voiceRef = useRef<AudioVoice>('female');
  const engineRef = useRef<AudioEngine>('studio');
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const uiRef = useRef<Lang>(ui);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const inflightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const playTrackRef = useRef<
    (index: number, startChunk: number, playChime: boolean) => Promise<void>
  >(async () => {});

  queueRef.current = queue;
  trackIndexRef.current = trackIndex;
  chunkIndexRef.current = chunkIndex;
  rateRef.current = rate;
  voiceRef.current = voice;
  engineRef.current = engine;
  uiRef.current = ui;

  // Initialize one persistent HTML5 <audio> element for gapless neural playback.
  useEffect(() => {
    const el = new Audio();
    el.preload = 'auto';
    audioElRef.current = el;

    const handleTime = () => {
      const t = el.currentTime || 0;
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      setCurrentTime(t);
      setDuration(d);
      // Sync live sentence spotlight proportionally to real audio progress.
      if (d > 0) {
        setChunks((curr) => {
          if (curr.length > 0) {
            const idx = Math.min(curr.length - 1, Math.floor((t / d) * curr.length));
            setChunkIndex(idx);
            chunkIndexRef.current = idx;
          }
          return curr;
        });
      }
    };

    const handleMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
    };

    const handleEnded = () => {
      if (engineRef.current !== 'studio') return;
      const nextIdx = trackIndexRef.current + 1;
      if (nextIdx < queueRef.current.length) {
        void playTrackRef.current(nextIdx, 0, true);
      } else {
        setStatus('paused');
        setCurrentTime(0);
        setChunkIndex(0);
        chunkIndexRef.current = 0;
        playEarcon('done');
        setAnnouncement(
          uiRef.current === 'am' ? 'የድምፅ ማጠቃለያ ተጠናቅቋል።' : 'Audio briefing complete.',
        );
      }
    };

    el.addEventListener('timeupdate', handleTime);
    el.addEventListener('loadedmetadata', handleMeta);
    el.addEventListener('ended', handleEnded);

    return () => {
      el.removeEventListener('timeupdate', handleTime);
      el.removeEventListener('loadedmetadata', handleMeta);
      el.removeEventListener('ended', handleEnded);
      el.pause();
      el.src = '';
      for (const url of blobCacheRef.current.values()) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke failures.
        }
      }
      blobCacheRef.current.clear();
    };
  }, []);

  // Pre-load Web Speech voices asynchronously as offline fallback.
  useEffect(() => {
    let active = true;
    void loadVoicesAsync(900).then((voices) => {
      if (!active) return;
      voicesRef.current = voices;
      setSupport(inspectVoiceList(voices));
    });

    if (canSpeak()) {
      const handleVoices = () => {
        const list = window.speechSynthesis.getVoices();
        voicesRef.current = list;
        setSupport(inspectVoiceList(list));
      };
      try {
        window.speechSynthesis.addEventListener('voiceschanged', handleVoices);
        return () => {
          active = false;
          window.speechSynthesis.removeEventListener('voiceschanged', handleVoices);
        };
      } catch {
        // Older WebViews without EventTarget methods.
      }
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      stopSpeaking();
      audioElRef.current?.pause();
    };
  }, []);

  const syncMediaSession = useCallback((track: AudioTrack | null, nextStatus: AudioStatus) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (!track || nextStatus === 'idle') {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.metadata = null;
        return;
      }
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.headline,
          artist: track.sourceLabel,
          album: 'Zena Brief Audio',
        });
      }
      navigator.mediaSession.playbackState = nextStatus === 'playing' ? 'playing' : 'paused';
    } catch {
      // Non-fatal in restricted WebViews.
    }
  }, []);

  const fetchStudioAudioUrl = useCallback(
    async (track: AudioTrack, totalCount: number, index: number, chosenVoice: AudioVoice): Promise<string | null> => {
      const key = buildStudioKey(track, chosenVoice);
      const cached = blobCacheRef.current.get(key);
      if (cached) return cached;

      const existing = inflightRef.current.get(key);
      if (existing) return existing;

      const script = formatStorySpeechScript({
        sourceLabel: track.sourceLabel,
        headline: track.headline,
        body: track.body,
        lang: track.lang,
        position: totalCount > 1 ? { index, total: totalCount } : undefined,
      }).slice(0, 880);

      const task = (async () => {
        try {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: script,
              lang: track.lang,
              voice: chosenVoice,
            }),
            signal: AbortSignal.timeout(18000),
          });
          if (!res.ok) return null;
          const blob = await res.blob();
          if (blob.size < 512) return null;
          const url = URL.createObjectURL(blob);
          blobCacheRef.current.set(key, url);
          return url;
        } catch {
          return null;
        } finally {
          inflightRef.current.delete(key);
        }
      })();

      inflightRef.current.set(key, task);
      return task;
    },
    [],
  );

  const speakWithDeviceFallback = useCallback(
    async (
      myRun: number,
      track: AudioTrack,
      builtChunks: string[],
      index: number,
      startChunk: number,
      playChime: boolean,
    ) => {
      engineRef.current = 'device';
      setEngine('device');

      if (!canSpeak()) {
        setStatus('unsupported');
        setAnnouncement(
          uiRef.current === 'am'
            ? 'ይህ መሣሪያ ድምፅ ማንበብን አይደግፍም።'
            : 'Audio read-aloud is not supported in this browser.',
        );
        return;
      }

      let voices = voicesRef.current;
      if (voices.length === 0) {
        voices = await loadVoicesAsync(600);
        if (runIdRef.current !== myRun) return;
        voicesRef.current = voices;
        setSupport(inspectVoiceList(voices));
      }

      const chosenVoice = pickVoiceForLang(voices, track.lang);

      // Honesty Rule #5: never silently read Ethiopic script with a wrong English robot voice.
      if (track.lang === 'am' && !chosenVoice && voices.length > 0) {
        setStatus('no-voice');
        syncMediaSession(track, 'paused');
        setAnnouncement('በዚህ ስልክ ላይ የአማርኛ ድምፅ የለም — በእንግሊዝኛ ለማዳመጥ ይንኩ።');
        return;
      }

      setStatus('playing');
      syncMediaSession(track, 'playing');
      if (playChime) playEarcon(index === 0 && startChunk === 0 ? 'start' : 'next');

      const startedAt = Date.now();
      let errorCount = 0;

      for (let i = startChunk; i < builtChunks.length; i += 1) {
        if (runIdRef.current !== myRun) return;
        setChunkIndex(i);
        chunkIndexRef.current = i;

        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = (errored = false) => {
            if (settled) return;
            settled = true;
            if (errored) errorCount += 1;
            resolve();
          };

          try {
            const utterance = new SpeechSynthesisUtterance(builtChunks[i]);
            utterance.lang = track.lang === 'am' ? 'am-ET' : 'en-US';
            if (chosenVoice) utterance.voice = chosenVoice;
            utterance.rate = rateRef.current;
            utterance.onend = () => finish(false);
            utterance.onerror = () => finish(true);
            window.speechSynthesis.speak(utterance);

            const maxMs = Math.max(4500, builtChunks[i].length * 140);
            window.setTimeout(() => finish(false), maxMs);
          } catch {
            finish(true);
          }
        });
      }

      if (runIdRef.current !== myRun) return;

      const elapsedMs = Date.now() - startedAt;
      if (errorCount >= builtChunks.length - startChunk || elapsedMs < 220) {
        setStatus('paused');
        setChunkIndex(0);
        chunkIndexRef.current = 0;
        syncMediaSession(track, 'paused');
        setAnnouncement(
          uiRef.current === 'am'
            ? 'ድምፅ ማጫወት አልተቻለም — እንደገና ለመሞከር አጫውትን ይንኩ።'
            : 'Audio paused — tap Play to retry on this device.',
        );
        return;
      }

      if (index + 1 < queueRef.current.length) {
        void playTrackRef.current(index + 1, 0, true);
      } else {
        setStatus('paused');
        setChunkIndex(0);
        chunkIndexRef.current = 0;
        syncMediaSession(track, 'paused');
        playEarcon('done');
        setAnnouncement(
          uiRef.current === 'am' ? 'የድምፅ ማጠቃለያ ተጠናቅቋል።' : 'Audio briefing complete.',
        );
      }
    },
    [syncMediaSession],
  );

  const playTrackFromChunk = useCallback(
    async (index: number, startChunk: number, playChime: boolean) => {
      const list = queueRef.current;
      const track = list[index];
      if (!track) return;

      const myRun = runIdRef.current + 1;
      runIdRef.current = myRun;
      stopSpeaking();
      const el = audioElRef.current;
      if (el) el.pause();

      const script = formatStorySpeechScript({
        sourceLabel: track.sourceLabel,
        headline: track.headline,
        body: track.body,
        lang: track.lang,
        position: list.length > 1 ? { index, total: list.length } : undefined,
      });
      const builtChunks = chunkForSpeech(script);

      setTrackIndex(index);
      trackIndexRef.current = index;
      setChunks(builtChunks);
      setChunkIndex(startChunk);
      chunkIndexRef.current = startChunk;
      setCurrentTime(0);
      setDuration(0);

      if (builtChunks.length === 0) {
        setStatus('idle');
        return;
      }

      // Primary path: Natural Ethiopian Amharic & English Studio Voice via /api/tts (Gemini / Azure Neural).
      setStatus('loading');
      setAnnouncement(
        uiRef.current === 'am'
          ? 'የተፈጥሮ ድምፅ በመዘጋጀት ላይ…'
          : 'Preparing studio voice…',
      );

      const url = await fetchStudioAudioUrl(track, list.length, index, voiceRef.current);
      if (runIdRef.current !== myRun) return;

      if (url && el) {
        try {
          engineRef.current = 'studio';
          setEngine('studio');
          el.src = url;
          el.playbackRate = rateRef.current;
          try {
            (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
          } catch {
            // Non-fatal.
          }
          if (playChime) playEarcon(index === 0 ? 'start' : 'next');
          await el.play();
          if (runIdRef.current !== myRun) {
            el.pause();
            return;
          }
          setStatus('playing');
          syncMediaSession(track, 'playing');
          setAnnouncement(
            list.length > 1
              ? uiRef.current === 'am'
                ? `ዜና ${index + 1} ከ${list.length} በመጫወት ላይ፡ ${track.headline}`
                : `Playing story ${index + 1} of ${list.length}: ${track.headline}`
              : uiRef.current === 'am'
                ? `በመጫወት ላይ፡ ${track.headline}`
                : `Playing: ${track.headline}`,
          );

          // Gapless pre-fetch of the NEXT story in the Top 5 briefing while this one plays!
          const next = list[index + 1];
          if (next) {
            void fetchStudioAudioUrl(next, list.length, index + 1, voiceRef.current);
          }
          return;
        } catch {
          // Fall back cleanly if <audio>.play() fails (autoplay restriction or codec).
          setStatus('paused');
          syncMediaSession(track, 'paused');
          return;
        }
      }

      // Automatic offline / no-key fallback: hardened chunked Web Speech API.
      await speakWithDeviceFallback(myRun, track, builtChunks, index, startChunk, playChime);
    },
    [fetchStudioAudioUrl, speakWithDeviceFallback, syncMediaSession],
  );

  playTrackRef.current = playTrackFromChunk;

  const playQueue = useCallback(
    (tracks: AudioTrack[], startIndex = 0, openExpanded = false) => {
      if (tracks.length === 0) return;
      triggerHaptic('medium');
      setQueue(tracks);
      queueRef.current = tracks;
      if (openExpanded) setExpanded(true);
      void playTrackFromChunk(startIndex, 0, true);
    },
    [playTrackFromChunk],
  );

  const playSingle = useCallback(
    (track: AudioTrack, openExpanded = false) => {
      const el = audioElRef.current;
      if (queueRef.current.length === 1 && queueRef.current[0]?.id === track.id) {
        if (status === 'playing') {
          if (engineRef.current === 'studio' && el) {
            el.pause();
          } else {
            runIdRef.current += 1;
            stopSpeaking();
          }
          setStatus('paused');
          syncMediaSession(track, 'paused');
          playEarcon('pause');
          triggerHaptic('light');
          setAnnouncement(uiRef.current === 'am' ? 'ቆሟል።' : 'Paused.');
          return;
        }
        if (status === 'paused') {
          triggerHaptic('light');
          if (engineRef.current === 'studio' && el && el.src) {
            void el.play().then(() => {
              setStatus('playing');
              syncMediaSession(track, 'playing');
            }).catch(() => {});
          } else {
            void playTrackFromChunk(0, chunkIndexRef.current, false);
          }
          return;
        }
      }
      playQueue([track], 0, openExpanded);
    },
    [playQueue, playTrackFromChunk, status, syncMediaSession],
  );

  const togglePlay = useCallback(() => {
    const track = queueRef.current[trackIndexRef.current];
    if (!track) return;
    triggerHaptic('select');
    const el = audioElRef.current;

    if (status === 'playing') {
      if (engineRef.current === 'studio' && el) {
        el.pause();
      } else {
        runIdRef.current += 1;
        stopSpeaking();
      }
      setStatus('paused');
      syncMediaSession(track, 'paused');
      playEarcon('pause');
      setAnnouncement(uiRef.current === 'am' ? 'ቆሟል።' : 'Paused.');
      return;
    }

    if (engineRef.current === 'studio' && el && el.src) {
      void el.play().then(() => {
        setStatus('playing');
        syncMediaSession(track, 'playing');
        setAnnouncement(uiRef.current === 'am' ? 'ቀጥሏል።' : 'Resumed.');
      }).catch(() => {
        void playTrackFromChunk(trackIndexRef.current, chunkIndexRef.current, false);
      });
    } else {
      void playTrackFromChunk(trackIndexRef.current, chunkIndexRef.current, false);
    }
  }, [playTrackFromChunk, status, syncMediaSession]);

  const nextTrack = useCallback(() => {
    if (trackIndexRef.current + 1 >= queueRef.current.length) return;
    triggerHaptic('light');
    void playTrackFromChunk(trackIndexRef.current + 1, 0, true);
  }, [playTrackFromChunk]);

  const prevTrack = useCallback(() => {
    triggerHaptic('light');
    const el = audioElRef.current;
    if (engineRef.current === 'studio' && el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (chunkIndexRef.current > 0 || trackIndexRef.current === 0) {
      void playTrackFromChunk(trackIndexRef.current, 0, false);
    } else {
      void playTrackFromChunk(trackIndexRef.current - 1, 0, true);
    }
  }, [playTrackFromChunk]);

  const cycleRate = useCallback(() => {
    triggerHaptic('select');
    const idx = SPEECH_RATES.indexOf(rateRef.current);
    const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length];
    rateRef.current = next;
    setRate(next);
    setAnnouncement(uiRef.current === 'am' ? `ፍጥነት ${next}x` : `Speed ${next}x`);

    const el = audioElRef.current;
    if (engineRef.current === 'studio' && el) {
      el.playbackRate = next;
    } else if (status === 'playing') {
      void playTrackFromChunk(trackIndexRef.current, chunkIndexRef.current, false);
    }
  }, [playTrackFromChunk, status]);

  const toggleVoice = useCallback(() => {
    triggerHaptic('select');
    const next: AudioVoice = voiceRef.current === 'female' ? 'male' : 'female';
    voiceRef.current = next;
    setVoice(next);
    setAnnouncement(
      uiRef.current === 'am'
        ? next === 'female'
          ? 'የሴት አንባቢ ተመርጧል'
          : 'የወንድ አንባቢ ተመርጧል'
        : next === 'female'
          ? 'Female voice selected'
          : 'Male voice selected',
    );
    if (status === 'playing' || status === 'paused' || status === 'loading') {
      void playTrackFromChunk(trackIndexRef.current, 0, false);
    }
  }, [playTrackFromChunk, status]);

  const switchCurrentLang = useCallback(() => {
    const idx = trackIndexRef.current;
    const track = queueRef.current[idx];
    if (!track) return;
    triggerHaptic('select');

    if (track.altLang) {
      const swapped: AudioTrack = {
        ...track,
        lang: track.altLang.lang,
        headline: track.altLang.headline,
        body: track.altLang.body,
        altLang: {
          lang: track.lang,
          headline: track.headline,
          body: track.body,
        },
      };
      const nextQueue = [...queueRef.current];
      nextQueue[idx] = swapped;
      queueRef.current = nextQueue;
      setQueue(nextQueue);
      void playTrackFromChunk(idx, 0, true);
      return;
    }

    if (track.lang === 'am') {
      const myRun = runIdRef.current + 1;
      runIdRef.current = myRun;
      setAnnouncement('Translating story to English for audio playback…');
      void fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLang: 'en',
          items: [
            {
              id: track.id,
              title: track.headline.slice(0, 240),
              ...(track.body ? { snippet: track.body.slice(0, 520) } : {}),
            },
          ],
        }),
      })
        .then(async (res) => {
          if (!res.ok || runIdRef.current !== myRun) return;
          const data = (await res.json()) as {
            translations?: Record<string, { title?: string; snippet?: string }>;
          };
          const translated = data.translations?.[track.id];
          const enHeadline = translated?.title?.trim();
          const enBody = translated?.snippet?.trim() || enHeadline || '';
          if (!enHeadline) return;
          const swapped: AudioTrack = {
            ...track,
            lang: 'en',
            headline: enHeadline,
            body: enBody,
            altLang: {
              lang: 'am',
              headline: track.headline,
              body: track.body,
            },
          };
          const nextQueue = [...queueRef.current];
          nextQueue[idx] = swapped;
          queueRef.current = nextQueue;
          setQueue(nextQueue);
          void playTrackFromChunk(idx, 0, true);
        })
        .catch(() => {});
    }
  }, [playTrackFromChunk]);

  const stop = useCallback(() => {
    triggerHaptic('light');
    runIdRef.current += 1;
    stopSpeaking();
    const el = audioElRef.current;
    if (el) {
      el.pause();
      el.src = '';
    }
    setStatus('idle');
    setExpanded(false);
    setChunks([]);
    setChunkIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setQueue([]);
    queueRef.current = [];
    syncMediaSession(null, 'idle');
    setAnnouncement(uiRef.current === 'am' ? 'ድምፅ ተዘግቷል።' : 'Audio stopped.');
  }, [syncMediaSession]);

  // Register headphone inline / lock-screen MediaSession controls.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => togglePlay());
      ms.setActionHandler('pause', () => togglePlay());
      ms.setActionHandler('nexttrack', () => nextTrack());
      ms.setActionHandler('previoustrack', () => prevTrack());
      ms.setActionHandler('stop', () => stop());
    } catch {
      // Some WebViews reject specific actions.
    }
    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('nexttrack', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('stop', null);
      } catch {
        // Ignore cleanup failures.
      }
    };
  }, [nextTrack, prevTrack, stop, togglePlay]);

  const isPlayingTrack = useCallback(
    (id: string) =>
      (status === 'playing' || status === 'loading') && queue[trackIndex]?.id === id,
    [queue, status, trackIndex],
  );

  const currentTrack = queue[trackIndex] ?? null;

  const value = useMemo<AudioBriefingContextValue>(
    () => ({
      status,
      engine,
      voice,
      queue,
      trackIndex,
      currentTrack,
      chunks,
      chunkIndex,
      currentTime,
      duration,
      rate,
      expanded,
      support,
      announcement,
      isPlayingTrack,
      playQueue,
      playSingle,
      togglePlay,
      nextTrack,
      prevTrack,
      cycleRate,
      toggleVoice,
      switchCurrentLang,
      stop,
      setExpanded,
    }),
    [
      announcement,
      chunkIndex,
      chunks,
      currentTime,
      currentTrack,
      cycleRate,
      duration,
      engine,
      expanded,
      isPlayingTrack,
      nextTrack,
      playQueue,
      playSingle,
      prevTrack,
      queue,
      rate,
      status,
      stop,
      support,
      switchCurrentLang,
      togglePlay,
      toggleVoice,
      trackIndex,
      voice,
    ],
  );

  return (
    <AudioBriefingContext.Provider value={value}>
      {children}
      <div className="zf-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </AudioBriefingContext.Provider>
  );
}

export function useAudioBriefing(): AudioBriefingContextValue {
  const ctx = useContext(AudioBriefingContext);
  if (!ctx) {
    throw new Error('useAudioBriefing must be used inside AudioBriefingProvider');
  }
  return ctx;
}
