'use client';

import { useEffect } from 'react';
import { IconX } from '@/components/Icons';
import type { Lang, Story } from '@/lib/sources';
import { useAudioBriefing } from './AudioBriefingProvider';
import {
  IconArrowRight,
  IconChevronDown,
  IconHeadphones,
  IconPause,
  IconPlay,
  IconSkipNext,
  IconSkipPrev,
} from './ModernIcons';

interface AudioBriefingPlayerProps {
  ui: Lang;
  dockVisible: boolean;
  aboveAskBar?: boolean;
  onOpenStory?: (story: Story) => void;
}

/**
 * Accessible floating mini-player + expandable full-screen "Walking Mode" pocket player
 * designed for blind, low-vision, and commuting users in Addis Ababa.
 * Uses chunk-indexed play/pause (safe on Android WebView) and MediaSession controls.
 */
function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AudioBriefingPlayer({
  ui,
  dockVisible,
  aboveAskBar = false,
  onOpenStory,
}: AudioBriefingPlayerProps) {
  const audio = useAudioBriefing();
  const isAm = ui === 'am';

  // Keyboard shortcuts when Walking Mode is open (Space, Arrows, Escape).
  useEffect(() => {
    if (!audio.expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audio.setExpanded(false);
      } else if (e.key === ' ') {
        e.preventDefault();
        audio.togglePlay();
      } else if (e.key === 'ArrowRight') {
        audio.nextTrack();
      } else if (e.key === 'ArrowLeft') {
        audio.prevTrack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [audio]);

  if (audio.status === 'idle' || !audio.currentTrack) return null;

  const track = audio.currentTrack;
  const total = audio.queue.length;
  const hasNext = audio.trackIndex + 1 < total;
  const progressPct =
    audio.engine === 'studio' && audio.duration > 0
      ? Math.min(100, Math.round((audio.currentTime / audio.duration) * 100))
      : audio.chunks.length > 0
        ? Math.min(100, Math.round(((audio.chunkIndex + 1) / audio.chunks.length) * 100))
        : 0;
  const activeSentence = audio.chunks[audio.chunkIndex] || track.headline;
  const isLoading = audio.status === 'loading';

  // Expanded high-contrast Walking Mode player
  if (audio.expanded) {
    return (
      <div
        className="zf-walk-overlay"
        role="dialog"
        aria-modal="true"
        aria-label={isAm ? 'የእግር ጉዞ ድምፅ ማጫወቻ' : 'Walking Mode audio player'}
      >
        <div className="zf-walk-top">
          <button
            type="button"
            className="zf-walk-icon-btn"
            onClick={() => audio.setExpanded(false)}
            aria-label={isAm ? 'ወደ ማጠቃለያ ተመለስ' : 'Minimize audio player'}
          >
            <IconChevronDown size={22} />
          </button>

          <div className="zf-walk-mode-pill">
            <IconHeadphones size={14} />
            <span lang={ui}>
              {total > 1
                ? isAm
                  ? `ዜና ${audio.trackIndex + 1} / ${total}`
                  : `Story ${audio.trackIndex + 1} of ${total}`
                : isAm
                  ? 'የድምፅ ንባብ'
                  : 'Audio Brief'}
            </span>
          </div>

          <button
            type="button"
            className="zf-walk-icon-btn"
            onClick={audio.stop}
            aria-label={isAm ? 'ድምፅ ዝጋ' : 'Stop and close player'}
          >
            <IconX size={18} />
          </button>
        </div>

        {/* High-legibility live sentence spotlight for low-vision readers */}
        <div className="zf-walk-body">
          <span className="zf-walk-source">{track.sourceLabel}</span>
          <h2 className={`zf-walk-headline${track.lang === 'am' ? ' zf-headline-am' : ''}`} lang={track.lang}>
            {track.headline}
          </h2>

          <div className="zf-walk-progress-track" aria-hidden="true">
            <div className="zf-walk-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
          {audio.engine === 'studio' && audio.duration > 0 && (
            <div className="zf-walk-time-row" aria-hidden="true">
              <span>{formatSeconds(audio.currentTime)}</span>
              <span>{track.lang === 'am' ? 'አማርኛ · Studio' : 'English · Studio'}</span>
              <span>{formatSeconds(audio.duration)}</span>
            </div>
          )}

          {isLoading ? (
            <div className="zf-walk-caption" aria-live="polite">
              <span className="zf-audio-spinner" aria-hidden="true" />
              <p className={isAm ? 'zf-ethiopic' : ''} lang={ui}>
                {isAm ? 'የተፈጥሮ ድምፅ በመዘጋጀት ላይ…' : 'Preparing natural studio voice…'}
              </p>
            </div>
          ) : audio.status === 'no-voice' ? (
            <div className="zf-walk-notice" role="alert">
              <p style={{ margin: 0 }} lang={ui}>
                {isAm
                  ? 'በዚህ መሣሪያ ላይ የአማርኛ ድምፅ (am-ET) አልተጫነም።'
                  : 'No Amharic (am-ET) voice pack is installed on this device.'}
              </p>
              {(track.altLang || track.lang === 'am') && (
                <button
                  type="button"
                  className="zf-walk-alt-btn"
                  onClick={audio.switchCurrentLang}
                >
                  {isAm ? 'በእንግሊዝኛ ያዳምጡ' : 'Listen in English instead'}
                </button>
              )}
            </div>
          ) : audio.status === 'unsupported' ? (
            <div className="zf-walk-notice" role="alert">
              {isAm
                ? 'ይህ ማሰሻ የድምፅ ንባብን አይደግፍም።'
                : 'Speech read-aloud is unavailable in this browser.'}
            </div>
          ) : (
            <div className="zf-walk-caption" aria-live="polite">
              <span className={`zf-wave${audio.status === 'playing' ? ' is-live' : ''}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <p
                className={track.lang === 'am' ? 'zf-ethiopic' : ''}
                lang={track.lang}
              >
                {activeSentence}
              </p>
            </div>
          )}
        </div>

        {/* Giant pocket-friendly transport controls */}
        <div className="zf-walk-controls">
          <div className="zf-walk-transport">
            <button
              type="button"
              className="zf-walk-skip"
              onClick={audio.prevTrack}
              aria-label={isAm ? 'ቀዳሚ ዜና' : 'Previous story or restart'}
            >
              <IconSkipPrev size={24} />
            </button>

            <button
              type="button"
              className="zf-walk-play"
              onClick={audio.togglePlay}
              disabled={isLoading}
              aria-label={
                isLoading
                  ? isAm
                    ? 'በመዘጋጀት ላይ'
                    : 'Preparing audio'
                  : audio.status === 'playing'
                    ? isAm
                      ? 'አቁም'
                      : 'Pause audio briefing'
                    : isAm
                      ? 'አጫውት'
                      : 'Play audio briefing'
              }
            >
              {isLoading ? (
                <span className="zf-audio-spinner is-large" aria-hidden="true" />
              ) : audio.status === 'playing' ? (
                <IconPause size={32} />
              ) : (
                <IconPlay size={32} />
              )}
            </button>

            <button
              type="button"
              className="zf-walk-skip"
              onClick={audio.nextTrack}
              disabled={!hasNext}
              aria-label={isAm ? 'ቀጣይ ዜና' : 'Next story'}
            >
              <IconSkipNext size={24} />
            </button>
          </div>

          <div className="zf-walk-utils">
            <button
              type="button"
              className="zf-walk-chip"
              onClick={audio.cycleRate}
              aria-label={isAm ? `ፍጥነት ${audio.rate}x — ለመቀየር ይንኩ` : `Playback speed ${audio.rate}x, tap to cycle`}
            >
              <span>{audio.rate}×</span>
            </button>

            <button
              type="button"
              className="zf-walk-chip"
              onClick={audio.toggleVoice}
              aria-label={
                audio.voice === 'female'
                  ? isAm
                    ? 'የሴት ድምፅ — ወደ ወንድ ቀይር'
                    : 'Female studio voice, tap for male'
                  : isAm
                    ? 'የወንድ ድምፅ — ወደ ሴት ቀይር'
                    : 'Male studio voice, tap for female'
              }
            >
              <span lang={ui}>
                {audio.voice === 'female'
                  ? isAm
                    ? 'ሴት አንባቢ'
                    : 'Female voice'
                  : isAm
                    ? 'ወንድ አንባቢ'
                    : 'Male voice'}
              </span>
            </button>

            {(track.altLang || track.lang === 'am') && (
              <button
                type="button"
                className="zf-walk-chip"
                onClick={audio.switchCurrentLang}
                aria-label={
                  track.altLang?.lang === 'am' ? 'Switch audio to Amharic' : 'Switch audio to English'
                }
              >
                <span>{track.altLang?.lang === 'am' ? 'አማ ድምፅ' : 'EN Audio'}</span>
              </button>
            )}

            {track.story && onOpenStory && (
              <button
                type="button"
                className="zf-walk-chip"
                onClick={() => {
                  audio.setExpanded(false);
                  onOpenStory(track.story!);
                }}
              >
                <span>{isAm ? 'ዘገባውን ክፈት' : 'Open story'}</span>
                <IconArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Persistent compact Mini-Player above BottomDock or FullCoverage sticky Ask bar
  const posClass = dockVisible ? 'above-dock' : aboveAskBar ? 'above-ask' : 'at-bottom';
  return (
    <aside
      className={`zf-mini-player ${posClass}`}
      role="region"
      aria-label={isAm ? 'የድምፅ ማጠቃለያ ማጫወቻ' : 'Audio briefing player'}
    >
      <div className="zf-mini-progress" aria-hidden="true">
        <div className="zf-mini-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="zf-mini-row">
        <button
          type="button"
          className="zf-mini-info"
          onClick={() => audio.setExpanded(true)}
          aria-label={isAm ? 'የእግር ጉዞ ማጫወቻውን አስፋ' : 'Expand Walking Mode audio player'}
        >
          <span className={`zf-wave${audio.status === 'playing' ? ' is-live' : ''}`} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="zf-mini-text">
            <span className="zf-mini-title" lang={track.lang}>
              {track.headline}
            </span>
            <span className="zf-mini-meta" lang={ui}>
              {isLoading
                ? isAm
                  ? 'ድምፅ በመዘጋጀት ላይ…'
                  : 'Preparing studio voice…'
                : audio.status === 'no-voice'
                  ? isAm
                    ? 'የአማርኛ ድምፅ የለም — EN ይንኩ'
                    : 'No Amharic voice on device'
                  : total > 1
                    ? `${audio.trackIndex + 1}/${total} · ${track.sourceLabel} · ${audio.rate}×`
                    : `${track.sourceLabel} · ${audio.rate}×`}
            </span>
          </span>
        </button>

        {audio.status === 'no-voice' && (track.altLang || track.lang === 'am') ? (
          <button
            type="button"
            className="zf-mini-en-btn"
            onClick={audio.switchCurrentLang}
          >
            {isAm ? 'EN' : 'EN Audio'}
          </button>
        ) : (
          <button
            type="button"
            className="zf-mini-play"
            onClick={audio.togglePlay}
            disabled={isLoading}
            aria-label={
              isLoading
                ? isAm
                  ? 'በመዘጋጀት ላይ'
                  : 'Preparing audio'
                : audio.status === 'playing'
                  ? isAm
                    ? 'አቁም'
                    : 'Pause'
                  : isAm
                    ? 'አጫውት'
                    : 'Play'
            }
          >
            {isLoading ? (
              <span className="zf-audio-spinner" aria-hidden="true" />
            ) : audio.status === 'playing' ? (
              <IconPause size={16} />
            ) : (
              <IconPlay size={16} />
            )}
          </button>
        )}

        {hasNext && (
          <button
            type="button"
            className="zf-mini-icon-btn"
            onClick={audio.nextTrack}
            aria-label={isAm ? 'ቀጣይ ዜና' : 'Next story'}
          >
            <IconSkipNext size={16} />
          </button>
        )}

        <button
          type="button"
          className="zf-mini-icon-btn"
          onClick={audio.stop}
          aria-label={isAm ? 'ዝጋ' : 'Close audio player'}
        >
          <IconX size={15} />
        </button>
      </div>
    </aside>
  );
}
