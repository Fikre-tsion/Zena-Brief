'use client';

import { useEffect, useState } from 'react';
import {
  extractRealFigure,
  formatShortDate,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryImageUrl,
  getStoryOutletCount,
  getTopicLabel,
  getTopicTone,
  splitHeadlineHighlight,
} from '@/lib/figma-helpers';
import { canStoreFullText } from '@/lib/source-catalog';
import { cleanExcerptTail, relativeTime } from '@/lib/format';
import type { Lang, Story } from '@/lib/sources';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { extractStoryBody } from '@/lib/tts';
import { useAudioBriefing } from './AudioBriefingProvider';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBarChart,
  IconBookmark,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconLayers,
  IconShare,
  IconSparkle,
  IconVolume,
} from './ModernIcons';
import { OutletMark, OutletStack } from './OutletMark';
import { StoryImage } from './StoryImage';

type Chapter = 'brief' | 'compare' | 'sources';

interface FullCoverageViewProps {
  ui: Lang;
  story: Story;
  topFive: readonly Story[];
  saved: boolean;
  translating?: boolean;
  translatingFull?: boolean;
  resolveHeadline?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  resolveSummary?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  resolveFullText?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  onChangeUi?: (next: Lang) => void;
  onFeedback?: (rating: 'helpful' | 'needs_work', contextId: string) => void;
  onBack: () => void;
  onToggleSave: () => void;
  onOpenShare: () => void;
  onSelectStory: (next: Story) => void;
  onGoHeadlines: () => void;
  onAskAbout: (question: string) => void;
}

function formatUniqueSources(
  articles: Story['articles'],
  ui: Lang,
): string {
  const counts = new Map<string, { label: string; count: number }>();
  for (const a of articles) {
    const label = getDisplaySourceName(a, ui);
    const prev = counts.get(a.sourceId);
    if (prev) prev.count += 1;
    else counts.set(a.sourceId, { label, count: 1 });
  }
  return [...counts.values()]
    .map((entry) => (entry.count > 1 ? `${entry.label} ×${entry.count}` : entry.label))
    .join(' · ');
}

/**
 * 02 · Full coverage matching Figma v2:
 * Headline first, clean uncovered rounded photo below, Brief/Compare/Sources tabs,
 * soft peach AI brief, crisp white 3-metric card, collapsible ranking breakdown,
 * and sticky bottom Ask-about-this-story pill.
 */
export function FullCoverageView({
  ui,
  story,
  topFive,
  saved,
  translating = false,
  translatingFull = false,
  resolveHeadline,
  resolveSummary,
  resolveFullText,
  onChangeUi,
  onFeedback,
  onBack,
  onToggleSave,
  onOpenShare,
  onSelectStory,
  onGoHeadlines,
  onAskAbout,
}: FullCoverageViewProps) {
  const [chapter, setChapter] = useState<Chapter>('brief');
  const [rankOpen, setRankOpen] = useState(false);
  const [briefVote, setBriefVote] = useState<'helpful' | 'needs_work' | null>(null);
  const [briefCopied, setBriefCopied] = useState(false);
  const audio = useAudioBriefing();

  useEffect(() => {
    setChapter('brief');
    setRankOpen(false);
    setBriefVote(null);
    setBriefCopied(false);
  }, [story.id]);

  const copyExecutiveBrief = async () => {
    const regTag = story.regulators?.length ? ` [${story.regulators.join(' · ')}]` : '';
    const sum = (ui === 'am' ? story.summary?.am || story.summary?.en : story.summary?.en || story.summary?.am) || cleanExcerptTail(lead.snippet || '') || '';
    const links = story.articles.slice(0, 4).map((a) => `- ${getDisplaySourceName(a, ui)}: ${a.url}`);
    const payload = [
      `${hl.text}${regTag}`,
      sum ? `\n${sum}` : '',
      links.length > 0 ? `\nSources:\n${links.join('\n')}` : '',
      '\nVia Zena Brief (@ZenaBriefBot)',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(payload);
      triggerHaptic('success');
      setBriefCopied(true);
      window.setTimeout(() => setBriefCopied(false), 2000);
    } catch {
      // Ignore clipboard denial in restricted WebViews.
    }
  };

  const lead = story.articles[0];
  const hl = resolveHeadline
    ? resolveHeadline(story)
    : { ...getStoryHeadline(story, ui), translated: false };
  const parts = hl.lang === 'en' ? splitHeadlineHighlight(hl.text) : null;
  const outletCount = getStoryOutletCount(story);
  const isOfficial = story.articles.some((a) => a.isOfficial);
  const tone = getTopicTone(story.topic, isOfficial);
  const fig = extractRealFigure(story);
  const heroImg = getStoryImageUrl(story);

  const enArticles = story.articles.filter((a) => a.lang === 'en');
  const amArticles = story.articles.filter((a) => a.lang === 'am');
  const hasBothLangs = enArticles.length > 0 && amArticles.length > 0;
  const freshText = relativeTime(lead.publishedAt, ui);
  const officialBadge =
    story.articles.find((a) => a.badge)?.badge ||
    (story.regulators?.length ? `${story.regulators.join(' / ')} Official` : 'Official source');
  const topFiveSentence = isOfficial
    ? outletCount >= 2
      ? ui === 'am'
        ? `ይፋዊ የ${story.regulators?.join(' / ') || 'ተቆጣጣሪ'} መረጃ፣ በ${outletCount - 1} ተጨማሪ ${outletCount - 1 === 1 ? 'ምንጭ' : 'ምንጮች'} ተረጋግጧል።`
        : `Official ${story.regulators?.join(' / ') || 'regulator'} update, corroborated by ${outletCount - 1} other ${outletCount - 1 === 1 ? 'outlet' : 'outlets'}.`
      : ui === 'am'
        ? `ከ${officialBadge} የተላለፈ ቀጥታ መረጃ።`
        : `Direct update from ${officialBadge}.`
    : outletCount >= 2
      ? ui === 'am'
        ? `በ${outletCount} የተለያዩ ምንጮች${hasBothLangs ? ' በእንግሊዝኛ እና በአማርኛ' : ''} ተዘግቧል።`
        : `Reported independently by ${outletCount} outlets${hasBothLangs ? ' in English and Amharic' : ''}.`
      : ui === 'am'
        ? 'ከአንድ ምንጭ የወጣ አዲስ ዘገባ። ከመጠቀምዎ በፊት ዋናውን ምንጭ ይመልከቱ።'
        : 'Fresh report from 1 outlet. Check the linked original before acting.';

  const resolvedSum = resolveSummary ? resolveSummary(story) : null;
  const hasLicensedFullBody =
    canStoreFullText(lead.sourceId) &&
    Boolean(lead.fullText && lead.fullText.trim().length > (lead.snippet?.trim().length ?? 0) + 15);
  const resolvedFull = resolveFullText
    ? resolveFullText(story)
    : {
        text: (canStoreFullText(lead.sourceId) ? lead.fullText : undefined) || lead.snippet || '',
        lang: lead.lang,
        translated: false,
      };
  const displayExcerpt = hasLicensedFullBody
    ? resolvedFull.text
    : cleanExcerptTail(resolvedFull.text);
  const hasRealGeminiBrief = story.summarySource === 'gemini' && Boolean(story.summary?.en || story.summary?.am);
  const showExcerptCard = Boolean(displayExcerpt) && (hasLicensedFullBody || !hasRealGeminiBrief);
  const summaryEn =
    ui === 'en' && resolvedSum?.text
      ? resolvedSum.text
      : story.summary?.en || '';
  const summaryAm =
    ui === 'am' && resolvedSum?.text
      ? resolvedSum.text
      : story.summary?.am || '';

  const topIdx = topFive.findIndex((s) => s.id === story.id);
  const nextStory = topIdx >= 0 && topIdx + 1 < topFive.length ? topFive[topIdx + 1] : null;
  const st = getOutletStyle(lead.sourceId, lead.sourceName);

  const whyItMatters =
    story.regulators && story.regulators.length > 0
      ? ui === 'am'
        ? `ይህ ዘገባ ${story.regulators.join(' / ')} ይፋዊ መመሪያ ወይም ተቆጣጣሪ እንቅስቃሴን ይነካል።`
        : `Involves ${story.regulators.join(' / ')} regulatory policy or official market updates.`
      : outletCount >= 2
        ? ui === 'am'
          ? `ይህ ጉዳይ በ${outletCount} የተለያዩ የዜና ምንጮች ተረጋግጧል።`
          : `Corroborated across ${outletCount} independent news outlets in this cycle.`
        : ui === 'am'
          ? 'እስካሁን በአንድ ምንጭ ብቻ ተዘግቧል፤ ዋናውን ምንጭ ይመልከቱ።'
          : 'Currently reported by a single outlet — verify via the linked original.';

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Sticky Minimal Top Bar */}
      <header className="zf-detail-bar">
        <button
          type="button"
          className="zf-tap-44"
          aria-label={ui === 'am' ? 'ተመለስ' : 'Back'}
          onClick={() => {
            triggerHaptic('light');
            onBack();
          }}
        >
          <IconArrowLeft size={19} />
        </button>

        <h1
          style={{
            flex: '1 1 auto',
            margin: 0,
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: '-0.3px',
            color: 'var(--ink)',
          }}
          lang={ui}
        >
          {ui === 'am' ? 'ሙሉ ዘገባ' : 'Full coverage'}
        </h1>

        {onChangeUi && (
          <div className="zf-lang-pill" role="group" aria-label="Language" style={{ marginRight: 2 }}>
            <button
              type="button"
              className={`zf-lang-seg${ui === 'en' ? ' is-active' : ''}`}
              aria-pressed={ui === 'en'}
              style={{ minWidth: 34, height: 26, fontSize: 11, padding: '0 7px' }}
              onClick={() => {
                triggerHaptic('select');
                onChangeUi('en');
              }}
            >
              EN
            </button>
            <button
              type="button"
              className={`zf-lang-seg${ui === 'am' ? ' is-active' : ''}`}
              aria-pressed={ui === 'am'}
              style={{ minWidth: 34, height: 26, fontSize: 12, padding: '0 7px', fontFamily: 'var(--font-ethiopic), sans-serif' }}
              onClick={() => {
                triggerHaptic('select');
                onChangeUi('am');
              }}
            >
              አማ
            </button>
          </div>
        )}

        <button
          type="button"
          className={`zf-tap-44${audio.isPlayingTrack(`story:${story.id}`) ? ' is-audio-active' : ''}`}
          aria-label={
            audio.isPlayingTrack(`story:${story.id}`)
              ? ui === 'am'
                ? 'ንባቡን አቁም'
                : 'Pause full story audio'
              : ui === 'am'
                ? 'ሙሉውን ዘገባ ያዳምጡ'
                : 'Listen to full story'
          }
          aria-pressed={audio.isPlayingTrack(`story:${story.id}`)}
          style={{
            minWidth: 38,
            color: audio.isPlayingTrack(`story:${story.id}`) ? 'var(--signal)' : 'var(--ink)',
          }}
          onClick={() => {
            const otherLang: Lang = ui === 'am' ? 'en' : 'am';
            const altArt = story.articles.find((a) => a.lang === otherLang);
            const altSummary = otherLang === 'en' ? story.summary?.en : story.summary?.am;
            const altHeadline = altArt?.title?.trim() || (otherLang === 'en' ? altSummary?.slice(0, 120) : '');
            const altBody =
              (altArt && canStoreFullText(altArt.sourceId) ? altArt.fullText?.trim() : '') ||
              altSummary?.trim() ||
              altArt?.snippet?.trim() ||
              '';
            const fullSpeechBody = [
              resolvedSum?.text || '',
              resolvedFull?.text || extractStoryBody(story, ui, true),
            ]
              .filter(Boolean)
              .join(' ');
            audio.playSingle(
              {
                id: `story:${story.id}`,
                sourceLabel: getDisplaySourceName(lead, ui),
                headline: hl.text,
                body: fullSpeechBody,
                lang: hl.lang,
                ...(altHeadline && altHeadline !== hl.text
                  ? {
                      altLang: {
                        lang: otherLang,
                        headline: altHeadline,
                        body: altBody || altHeadline,
                      },
                    }
                  : {}),
                story,
              },
              false,
            );
          }}
        >
          {audio.isPlayingTrack(`story:${story.id}`) ? (
            <span className="zf-wave is-live is-compact" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <IconVolume size={17.5} />
          )}
        </button>

        <button
          type="button"
          className={`zf-tap-44${saved ? ' zf-pop' : ''}`}
          key={`det-bm-${saved}`}
          aria-label={saved ? 'Remove bookmark' : 'Bookmark story'}
          aria-pressed={saved}
          style={{ color: saved ? 'var(--signal)' : 'var(--ink)', minWidth: 38 }}
          onClick={() => {
            triggerHaptic('medium');
            onToggleSave();
          }}
        >
          <IconBookmark size={17.5} filled={saved} />
        </button>

        <button
          type="button"
          className="zf-tap-44"
          aria-label="Share on Telegram"
          style={{ minWidth: 38 }}
          onClick={() => {
            triggerHaptic('light');
            onOpenShare();
          }}
        >
          <IconShare size={16.5} />
        </button>
      </header>

      {/* Main Content */}
      <div style={{ padding: '6px 18px 38px', display: 'flex', flexDirection: 'column' }}>
        {/* Meta & Source Stack Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.7px', color: 'var(--link)' }}>
              {getTopicLabel(story.topic, ui)}
            </span>
            <span style={{ fontSize: 12, color: 'var(--mute)' }} suppressHydrationWarning>
              · {relativeTime(lead.publishedAt, ui)}
            </span>
            {hl.translated && (
              <span className="zf-translated-pill">
                {ui === 'am' ? 'ተተርጉሟል' : 'Translated'}
              </span>
            )}
            {translating && !hl.translated && (
              <span className="zf-translate-status">
                {ui === 'am' ? 'በመተርጎም ላይ…' : 'Translating…'}
              </span>
            )}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <OutletStack articles={story.articles} size={21} borderColor="var(--paper)" />
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--body)' }}>
              {ui === 'am'
                ? `${outletCount} ${outletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                : `${outletCount} ${outletCount === 1 ? 'source' : 'sources'}`}
            </span>
          </div>
        </div>

        {/* Headline FIRST (Editorial v2) */}
        <h2
          className={hl.lang === 'am' ? 'zf-headline-am' : 'zf-serif'}
          lang={hl.lang}
          style={{
            margin: 0,
            fontSize: hl.lang === 'am' ? 22 : 29,
            fontWeight: 600,
            lineHeight: hl.lang === 'am' ? '33px' : '32px',
            letterSpacing: hl.lang === 'am' ? 0 : '-0.65px',
            color: 'var(--ink)',
          }}
        >
          {parts && parts.highlight ? (
            <>
              {parts.before}
              <em style={{ fontStyle: 'italic', color: 'var(--link)' }}>{parts.highlight}</em>
              {parts.after}
            </>
          ) : (
            hl.text
          )}
        </h2>

        {/* Clean Uncovered Hero Photo */}
        <div className="zf-detail-v2-hero" style={{ background: tone.bg }}>
          <StoryImage
            src={heroImg}
            alt=""
            priority
            style={{ position: 'absolute', inset: 0, objectPosition: 'center 25%' }}
            fallback={
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  padding: 18,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  color: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <OutletMark sourceId={lead.sourceId} sourceName={lead.sourceName} size={32} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{getDisplaySourceName(lead, ui)}</div>
                    <div style={{ fontSize: 12, opacity: 0.78 }}>{getTopicLabel(story.topic, ui)}</div>
                  </div>
                </div>
                <span className="zf-serif" style={{ fontSize: 38, fontWeight: 700, opacity: 0.85 }}>
                  {st.letter}
                </span>
              </div>
            }
          />
        </div>

        {/* 3 Chapter Underline Tabs */}
        <div className="zf-chapter-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={chapter === 'brief'}
            className={`zf-chapter-tab${chapter === 'brief' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setChapter('brief');
            }}
          >
            {ui === 'am' ? 'ማጠቃለያ' : 'Brief'}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={chapter === 'compare'}
            className={`zf-chapter-tab${chapter === 'compare' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setChapter('compare');
            }}
          >
            {ui === 'am' ? 'ንጽጽር' : 'Compare'}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={chapter === 'sources'}
            className={`zf-chapter-tab${chapter === 'sources' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setChapter('sources');
            }}
          >
            <span>{ui === 'am' ? 'ምንጮች' : 'Sources'}</span>
            <span className="zf-count-pill">{story.articles.length}</span>
          </button>
        </div>

        {/* TAB 1: BRIEF */}
        {chapter === 'brief' && (
          <div className="zf-view-enter" key="tab-brief">
            {/* Licensed uncut full report OR cleanly trimmed excerpt (never mislabel a preview as FULL REPORT) */}
            {showExcerptCard && (
              <div
                style={{
                  marginTop: 14,
                  padding: '16px 16px',
                  borderRadius: 16,
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 11,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, letterSpacing: '0.6px', color: 'var(--mute)' }}>
                    <span>
                      {hasLicensedFullBody
                        ? ui === 'am'
                          ? 'ሙሉ የዜና ዝርዝር'
                          : 'FULL REPORT'
                        : ui === 'am'
                          ? 'አጭር መግለጫ'
                          : 'KEY EXCERPT'}
                    </span>
                    {resolvedFull.translated && (
                      <span className="zf-translated-pill">
                        {ui === 'am' ? 'ተተርጉሟል' : 'Translated'}
                      </span>
                    )}
                    {translatingFull && !resolvedFull.translated && (
                      <span className="zf-translate-status">
                        {ui === 'am' ? 'በመተርጎም ላይ…' : 'Translating…'}
                      </span>
                    )}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--body)' }}>
                    {getDisplaySourceName(lead, ui)}
                  </span>
                </div>
                {displayExcerpt.split(/\n{2,}/).map((para, pIdx) => (
                  <p
                    key={`p-${pIdx}`}
                    className={resolvedFull.lang === 'am' ? 'zf-ethiopic' : undefined}
                    lang={resolvedFull.lang}
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: resolvedFull.lang === 'am' ? '26px' : '24px',
                      color: 'var(--ink)',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {para}
                  </p>
                ))}
                {!hasLicensedFullBody && (
                  <p
                    style={{ margin: 0, fontSize: 12, lineHeight: '17px', color: 'var(--mute)' }}
                    lang={ui}
                  >
                    {ui === 'am'
                      ? `ይህ ከ${getDisplaySourceName(lead, ui)} የተወሰደ አጭር መግለጫ ነው፤ ሙሉውን ዘገባ ከታች ይመልከቱ።`
                      : `Publisher preview only — open the full report on ${getDisplaySourceName(lead, ui)} below.`}
                  </p>
                )}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
                  <button
                    type="button"
                    className="zf-btn-reset"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: 'var(--link)',
                      minHeight: 34,
                    }}
                    onClick={() => {
                      triggerHaptic('light');
                      openExternal(lead.url);
                    }}
                  >
                    <span>
                      {ui === 'am'
                        ? `ዋናውን ዘገባ በ${getDisplaySourceName(lead, ui)} ይመልከቱ`
                        : `Read original on ${getDisplaySourceName(lead, ui)}`}
                    </span>
                    <IconArrowRight size={14} />
                  </button>

                  <button
                    type="button"
                    className="zf-copy-brief-btn"
                    onClick={() => void copyExecutiveBrief()}
                  >
                    {briefCopied
                      ? ui === 'am'
                        ? 'ተቀድቷል ✓'
                        : 'Copied ✓'
                      : ui === 'am'
                        ? 'ማጠቃለያ ቅዳ'
                        : 'Copy brief'}
                  </button>
                </div>
              </div>
            )}

            {/* Soft Peach AI Brief / Context Card (no truncated 180-char snippet duplication!) */}
            <div className="zf-brief-card-v2">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: 'var(--link)' }}>
                  <IconSparkle size={14.5} />
                  <span>{hasRealGeminiBrief ? (ui === 'am' ? 'አጭር ማጠቃለያ' : 'AI brief') : (ui === 'am' ? 'ለምን አስፈለገ' : 'Why it matters')}</span>
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                  {hasRealGeminiBrief
                    ? resolvedSum?.translated
                      ? ui === 'am'
                        ? 'በራስ-ሰር የተተረጎመ'
                        : 'Auto-translated'
                      : ui === 'am'
                        ? 'ከይፋዊ ዘገባዎች'
                        : 'From public excerpts'
                    : ui === 'am'
                      ? 'የአርታኢ ማስታወሻ'
                      : 'Context note'}
                </span>
              </div>

              {hasRealGeminiBrief && (
                ui === 'am' ? (
                  <>
                    {summaryAm && (
                      <p className="zf-ethiopic" style={{ margin: 0, fontSize: 15, lineHeight: '25px', color: 'var(--ink)' }} lang="am">
                        {summaryAm}
                      </p>
                    )}
                    {summaryEn && (
                      <p style={{ margin: 0, fontSize: 13.5, lineHeight: '20px', color: 'var(--body)' }} lang="en">
                        {summaryEn}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {summaryEn && (
                      <p style={{ margin: 0, fontSize: 15, lineHeight: '23px', color: 'var(--ink)' }} lang="en">
                        {summaryEn}
                      </p>
                    )}
                    {summaryAm && (
                      <p className="zf-ethiopic" style={{ margin: 0, fontSize: 14, lineHeight: '23px', color: 'var(--body)' }} lang="am">
                        {summaryAm}
                      </p>
                    )}
                  </>
                )
              )}

              <div style={{ paddingTop: hasRealGeminiBrief ? 4 : 0 }}>
                {hasRealGeminiBrief && (
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--link)', marginBottom: 3 }}>
                    {ui === 'am' ? 'ለምን አስፈለገ' : 'Why it matters'}
                  </div>
                )}
                <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--body)' }} lang={ui}>
                  {whyItMatters}
                </p>
              </div>

              {onFeedback && (
                <div style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--selected)' }}>
                  {briefVote ? (
                    <div className="zf-appreciation-box" role="status">
                      <span style={{ flex: '1 1 auto', lineHeight: '18px' }}>
                        {briefVote === 'helpful'
                          ? ui === 'am'
                            ? 'ተመዝግቧል — እንደጠቀመዎት ደስ ብሎናል።'
                            : 'Noted — glad that hit the mark.'
                          : ui === 'am'
                            ? 'አመሰግናለሁ — ዜና ብሪፍን ለማሻሻል ይረዳናል።'
                            : 'Fair call — thank you for helping us sharpen this brief.'}
                      </span>
                      <button
                        type="button"
                        className="zf-btn-reset"
                        style={{ fontSize: 11.5, fontWeight: 700, textDecoration: 'underline', flexShrink: 0 }}
                        onClick={() => setBriefVote(null)}
                      >
                        {ui === 'am' ? 'ቀይር' : 'Change'}
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, color: 'var(--mute)', marginRight: 'auto' }}>
                        {ui === 'am' ? 'ጠቃሚ ነበር?' : 'Was this brief helpful?'}
                      </span>
                      <button
                        type="button"
                        className="zf-feedback-chip"
                        style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }}
                        onClick={() => {
                          triggerHaptic('select');
                          setBriefVote('helpful');
                          onFeedback('helpful', story.id);
                        }}
                      >
                        {ui === 'am' ? 'ጠቃሚ' : 'Helpful'}
                      </button>
                      <button
                        type="button"
                        className="zf-feedback-chip"
                        style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }}
                        onClick={() => {
                          triggerHaptic('select');
                          setBriefVote('needs_work');
                          onFeedback('needs_work', story.id);
                        }}
                      >
                        {ui === 'am' ? 'ማሻሻል ያስፈልጋል' : 'Needs work'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Complete Uncut Report Body (already rendered cleanly above — omit duplicate!) */}
            {false && (lead.fullText || (lead.snippet && lead.snippet !== lead.title)) && (
              <div
                style={{
                  marginTop: 14,
                  padding: '15px 16px',
                  borderRadius: 16,
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.6px', color: 'var(--mute)' }}>
                    {ui === 'am' ? 'ሙሉ የዜና ዝርዝር' : 'FULL REPORT'}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--body)' }}>
                    {getDisplaySourceName(lead, ui)}
                  </span>
                </div>
                {(lead.fullText || lead.snippet).split(/\n{2,}/).map((para, pIdx) => (
                  <p
                    key={`p-${pIdx}`}
                    className={lead.lang === 'am' ? 'zf-ethiopic' : undefined}
                    lang={lead.lang}
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: lead.lang === 'am' ? '26px' : '24px',
                      color: 'var(--ink)',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {para}
                  </p>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
                  <button
                    type="button"
                    className="zf-btn-reset"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: 'var(--link)',
                      minHeight: 34,
                    }}
                    onClick={() => {
                      triggerHaptic('light');
                      openExternal(lead.url);
                    }}
                  >
                    <span>
                      {ui === 'am'
                        ? `ዋናውን ዘገባ በ${getDisplaySourceName(lead, ui)} ይመልከቱ`
                        : `Read original on ${getDisplaySourceName(lead, ui)}`}
                    </span>
                    <IconArrowRight size={14} />
                  </button>

                  <button
                    type="button"
                    className="zf-copy-brief-btn"
                    onClick={() => void copyExecutiveBrief()}
                  >
                    {briefCopied
                      ? ui === 'am'
                        ? 'ተቀድቷል ✓'
                        : 'Copied ✓'
                      : ui === 'am'
                        ? 'ማጠቃለያ ቅዳ'
                        : 'Copy brief'}
                  </button>
                </div>
              </div>
            )}

            {/* White 3-Metric Card (strictly real numbers!) */}
            <div className="zf-metrics-card-v2">
              <div style={{ flex: 1, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="zf-mono" style={{ fontSize: 19, fontWeight: 700, color: 'var(--ink)' }}>
                  {outletCount}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                  {ui === 'am' ? 'ምንጮች' : 'Outlets'}
                </span>
              </div>
              <span className="zf-metric-rule" aria-hidden="true" />
              <div style={{ flex: 1, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="zf-mono" style={{ fontSize: fig ? 18 : 15, fontWeight: 700, color: 'var(--ink)' }}>
                  {fig ? fig.value : freshText}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                  {fig ? fig.label : ui === 'am' ? 'የወጣበት' : 'Published'}
                </span>
              </div>
              <span className="zf-metric-rule" aria-hidden="true" />
              <div style={{ flex: 1, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="zf-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                  {story.regulators?.[0] ||
                    (story.confidence === 'high'
                      ? 'High'
                      : story.confidence === 'medium'
                        ? 'Check'
                        : '1 src')}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                  {story.regulators?.length
                    ? ui === 'am'
                      ? 'ተቆጣጣሪ'
                      : 'Regulator'
                    : ui === 'am'
                      ? 'እምነት'
                      : 'Confidence'}
                </span>
              </div>
            </div>

            {/* Collapsible "Why this made the top 5" */}
            <div style={{ marginTop: 12, borderRadius: 16, border: '1px solid var(--line)', backgroundColor: 'var(--card)', overflow: 'hidden' }}>
              <button
                type="button"
                className="zf-btn-reset"
                aria-expanded={rankOpen}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '14px 15px',
                  fontSize: 14,
                  fontWeight: 700,
                  color: 'var(--ink)',
                }}
                onClick={() => {
                  triggerHaptic('select');
                  setRankOpen((v) => !v);
                }}
              >
                <IconBarChart size={15.5} style={{ color: 'var(--link)' }} />
                <span style={{ flex: '1 1 auto', textAlign: 'left' }}>
                  {ui === 'am' ? 'ዋና 5 ውስጥ ለምን ገባ' : 'Why you’re seeing this'}
                </span>
                <IconChevronDown
                  size={16}
                  style={{
                    color: 'var(--mute)',
                    transform: rankOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {rankOpen && (
                <div style={{ padding: '0 15px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                    <span className="zf-signal-chip">
                      {ui === 'am'
                        ? `${outletCount} ${outletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                        : `${outletCount} ${outletCount === 1 ? 'outlet' : 'outlets'}`}
                    </span>
                    {hasBothLangs && (
                      <span className="zf-signal-chip">EN + አማ</span>
                    )}
                    {isOfficial && (
                      <span className="zf-signal-chip is-official">
                        ✓ {officialBadge}
                      </span>
                    )}
                    <span className="zf-signal-chip">{freshText}</span>
                  </div>

                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: '20px', color: 'var(--body)' }} lang={ui}>
                    {topFiveSentence}
                  </p>

                  <span style={{ fontSize: 11, color: 'var(--mute)' }}>
                    {ui === 'am'
                      ? 'ደረጃ የሚሰጠው በምንጮች ብዛት፣ ይፋዊ ተቆጣጣሪ ምንጭ እና ቅርብነት ነው።'
                      : 'Ranked by number of outlets, official regulatory sources, and recency.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: COMPARE — Cross-language balance, deduplicated outlets & live translation gap filler */}
        {chapter === 'compare' && (() => {
          const enOutletCount = new Set(enArticles.map((a) => a.sourceId)).size;
          const amOutletCount = new Set(amArticles.map((a) => a.sourceId)).size;
          const totalLangOutlets = Math.max(1, enOutletCount + amOutletCount);
          const enPct = Math.round((enOutletCount / totalLangOutlets) * 100);
          const amPct = 100 - enPct;
          const hasGeminiEn = Boolean(hasRealGeminiBrief && story.summary?.en);
          const hasGeminiAm = Boolean(hasRealGeminiBrief && story.summary?.am);
          const autoEnText =
            ui === 'en' && enArticles.length === 0 && hl.translated && hl.lang === 'en' ? hl.text : '';
          const autoAmText =
            ui === 'am' && amArticles.length === 0 && hl.translated && hl.lang === 'am' ? hl.text : '';

          const statusLabel = hasBothLangs
            ? ui === 'am'
              ? 'በእንግሊዝኛና አማርኛ ተረጋግጧል'
              : 'EN + አማ · Cross-checked'
            : amArticles.length > 0
              ? ui === 'am'
                ? 'በአማርኛ ብቻ የተዘገበ'
                : 'Amharic-only coverage so far'
              : ui === 'am'
                ? 'በእንግሊዝኛ ብቻ የተዘገበ'
                : 'English-only coverage so far';

          return (
            <div className="zf-view-enter" key="tab-compare" style={{ paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <IconLayers size={15} style={{ color: 'var(--link)' }} />
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                      {ui === 'am' ? 'የቋንቋ ንጽጽር' : 'EN vs አማ framing'}
                    </h3>
                  </div>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: 99,
                      backgroundColor: hasBothLangs ? 'var(--mint)' : 'var(--soft)',
                      color: hasBothLangs ? 'var(--green-ink)' : 'var(--mute)',
                      fontSize: 11,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {statusLabel}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: 12.5, lineHeight: ui === 'am' ? '19px' : '17.5px', color: 'var(--mute)' }} lang={ui}>
                  {ui === 'am'
                    ? 'የእንግሊዝኛና የአማርኛ ምንጮች ተመሳሳይ ዜናን እንዴት እንደዘገቡ ያነጻጽሩ፣ የሽፋን ክፍተትም ይለዩ።'
                    : 'Compare how English and Amharic newsrooms frame this event — and spot coverage gaps.'}
                </p>

                {/* Outlet Language Balance Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 2 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600, color: 'var(--mute)' }}>
                    <span>
                      {ui === 'am'
                        ? `እንግሊዝኛ (EN): ${enOutletCount} ${enOutletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                        : `English: ${enOutletCount} ${enOutletCount === 1 ? 'outlet' : 'outlets'}`}
                    </span>
                    <span>
                      {ui === 'am'
                        ? `አማርኛ (አማ): ${amOutletCount} ${amOutletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                        : `Amharic: ${amOutletCount} ${amOutletCount === 1 ? 'outlet' : 'outlets'}`}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    style={{
                      display: 'flex',
                      height: 6,
                      width: '100%',
                      borderRadius: 99,
                      overflow: 'hidden',
                      backgroundColor: 'var(--soft)',
                    }}
                  >
                    {enOutletCount > 0 && (
                      <div style={{ width: `${enPct}%`, backgroundColor: 'var(--green)' }} />
                    )}
                    {amOutletCount > 0 && (
                      <div style={{ width: `${amPct}%`, backgroundColor: 'var(--signal)' }} />
                    )}
                  </div>
                </div>
              </div>

              {/* English Card */}
              <div style={{ padding: 14, borderRadius: 16, border: '1px solid var(--line)', backgroundColor: 'var(--card)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ padding: '3px 7px', borderRadius: 8, backgroundColor: 'var(--soft)', color: 'var(--ink)', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    EN
                  </span>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {enArticles.length > 0
                      ? formatUniqueSources(enArticles, ui)
                      : ui === 'am'
                        ? 'የእንግሊዝኛ ሽፋን'
                        : 'English coverage'}
                  </div>
                  {autoEnText && (
                    <span style={{ marginLeft: 'auto', fontSize: 10.5, fontWeight: 600, color: 'var(--link)', whiteSpace: 'nowrap' }}>
                      {ui === 'am' ? 'በራስ የተተረጎመ' : 'Auto-translated'}
                    </span>
                  )}
                </div>

                {enArticles.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {hasGeminiEn && (
                      <p style={{ margin: 0, fontSize: 13.8, lineHeight: '21px', color: 'var(--body)' }}>
                        {summaryEn}
                      </p>
                    )}
                    {enArticles.slice(0, 3).map((art) => (
                      <div
                        key={art.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          paddingTop: hasGeminiEn ? 9 : 0,
                          borderTop: hasGeminiEn ? '1px solid var(--line)' : 'none',
                        }}
                      >
                        <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={24} />
                        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: '19px', color: 'var(--ink)' }}>
                            {art.title}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, fontSize: 11.5, color: 'var(--mute)' }}>
                            <span>{getDisplaySourceName(art, ui)} · {relativeTime(art.publishedAt, ui)}</span>
                            <button
                              type="button"
                              className="zf-btn-reset"
                              style={{ color: 'var(--link)', fontSize: 11.5, fontWeight: 700 }}
                              onClick={() => openExternal(art.url)}
                            >
                              {ui === 'am' ? 'ምንጩን ክፈት ↗' : 'Read ↗'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : autoEnText ? (
                  <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--body)' }}>
                    {autoEnText}
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: '20px', color: 'var(--mute)' }} lang={ui}>
                      {ui === 'am'
                        ? 'ቀጥተኛ የእንግሊዝኛ ምንጭ ገና የለም — የአማርኛ ምንጮች ብቻ ዘግበውታል።'
                        : 'No English newsroom has reported this yet — Amharic sources only so far.'}
                    </p>
                    {onChangeUi && (
                      <button
                        type="button"
                        className="zf-btn-reset"
                        style={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 12px',
                          borderRadius: 99,
                          backgroundColor: 'var(--soft)',
                          color: 'var(--ink)',
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                        onClick={() => {
                          triggerHaptic('select');
                          onChangeUi('en');
                        }}
                      >
                        <span>{ui === 'am' ? 'በእንግሊዝኛ ተርጉም →' : 'View English translation →'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Amharic Card */}
              <div style={{ padding: 14, borderRadius: 16, border: '1px solid var(--selected)', backgroundColor: 'var(--wash)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ padding: '3px 7px', borderRadius: 8, backgroundColor: 'var(--selected)', color: 'var(--link)', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    አማ
                  </span>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {amArticles.length > 0
                      ? formatUniqueSources(amArticles, ui)
                      : ui === 'am'
                        ? 'የአማርኛ ሽፋን'
                        : 'Amharic coverage'}
                  </div>
                  {autoAmText && (
                    <span style={{ marginLeft: 'auto', fontSize: 10.5, fontWeight: 600, color: 'var(--link)', whiteSpace: 'nowrap' }}>
                      {ui === 'am' ? 'በራስ የተተረጎመ' : 'Auto-translated'}
                    </span>
                  )}
                </div>

                {amArticles.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {hasGeminiAm && (
                      <p className="zf-ethiopic" style={{ margin: 0, fontSize: 14, lineHeight: '24px', color: 'var(--body)' }} lang="am">
                        {summaryAm}
                      </p>
                    )}
                    {amArticles.slice(0, 3).map((art) => (
                      <div
                        key={art.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9,
                          paddingTop: hasGeminiAm ? 9 : 0,
                          borderTop: hasGeminiAm ? '1px solid var(--selected)' : 'none',
                        }}
                      >
                        <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={24} />
                        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                          <div className="zf-ethiopic" style={{ fontSize: 14, fontWeight: 600, lineHeight: '22px', color: 'var(--ink)' }} lang="am">
                            {art.title}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, fontSize: 11.5, color: 'var(--mute)' }}>
                            <span>{getDisplaySourceName(art, ui)} · {relativeTime(art.publishedAt, ui)}</span>
                            <button
                              type="button"
                              className="zf-btn-reset"
                              style={{ color: 'var(--link)', fontSize: 11.5, fontWeight: 700 }}
                              onClick={() => openExternal(art.url)}
                            >
                              {ui === 'am' ? 'ምንጩን ክፈት ↗' : 'Read ↗'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : autoAmText ? (
                  <p className="zf-ethiopic" style={{ margin: 0, fontSize: 14.5, lineHeight: '24px', color: 'var(--body)' }} lang="am">
                    {autoAmText}
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p className={ui === 'am' ? 'zf-ethiopic' : undefined} style={{ margin: 0, fontSize: 13.5, lineHeight: '21px', color: 'var(--mute)' }} lang={ui}>
                      {ui === 'am'
                        ? 'ቀጥተኛ የአማርኛ ምንጭ ገና የለም — የእንግሊዝኛ ምንጮች ብቻ ዘግበውታል።'
                        : 'No Amharic newsroom has reported this yet — English sources only so far.'}
                    </p>
                    {onChangeUi && (
                      <button
                        type="button"
                        className="zf-btn-reset"
                        style={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 12px',
                          borderRadius: 99,
                          backgroundColor: 'var(--card)',
                          border: '1px solid var(--selected)',
                          color: 'var(--link)',
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                        onClick={() => {
                          triggerHaptic('select');
                          onChangeUi('am');
                        }}
                      >
                        <span>{ui === 'am' ? 'ወደ አማርኛ ተርጉም →' : 'ወደ አማርኛ ተርጉም →'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 3: SOURCES */}
        {chapter === 'sources' && (
          <div className="zf-view-enter" key="tab-sources" style={{ paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <IconClock size={16} style={{ color: 'var(--link)' }} />
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                {ui === 'am' ? 'የሽፋን ጊዜ ሰሌዳ' : 'Coverage timeline'}
              </h3>
            </div>

            {story.articles.map((art) => (
              <div
                key={art.id}
                style={{
                  padding: 14,
                  borderRadius: 16,
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={24} />
                  <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                    {getDisplaySourceName(art, ui)}
                  </span>
                  <span
                    style={{
                      padding: '2px 7px',
                      borderRadius: 7,
                      backgroundColor: art.lang === 'am' ? 'var(--wash)' : 'var(--soft)',
                      color: art.lang === 'am' ? 'var(--link)' : 'var(--body)',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    {art.lang === 'am' ? 'አማ' : 'EN'}
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--mute)' }} suppressHydrationWarning>
                    {formatShortDate(art.publishedAt, ui)}
                  </span>
                </div>

                <p
                  className={art.lang === 'am' ? 'zf-headline-am' : 'zf-serif'}
                  style={{
                    margin: 0,
                    fontSize: art.lang === 'am' ? 15.5 : 19,
                    fontWeight: 600,
                    lineHeight: art.lang === 'am' ? '25px' : '22px',
                    color: 'var(--ink)',
                  }}
                  lang={art.lang}
                >
                  {art.title}
                </p>

                {(() => {
                  const sourceBody = (canStoreFullText(art.sourceId) ? art.fullText : undefined) || art.snippet;
                  return sourceBody && sourceBody !== art.title ? (
                    <p
                      className={art.lang === 'am' ? 'zf-ethiopic' : undefined}
                      lang={art.lang}
                      style={{
                        margin: 0,
                        fontSize: 13.5,
                        lineHeight: art.lang === 'am' ? '23px' : '20px',
                        color: 'var(--body)',
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {sourceBody}
                    </p>
                  ) : null;
                })()}

                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--link)',
                    minHeight: 34,
                    width: 'fit-content',
                  }}
                  onClick={() => {
                    triggerHaptic('light');
                    openExternal(art.url);
                  }}
                >
                  <span>{ui === 'am' ? 'ዋናውን ጽሑፍ አንብብ' : 'Read original'}</span>
                  <IconArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Up Next Card */}
        <button
          type="button"
          className="zf-btn-reset zf-pressable"
          style={{
            marginTop: 18,
            padding: 12,
            borderRadius: 16,
            border: '1px solid var(--line)',
            backgroundColor: 'var(--card)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            textAlign: 'left',
          }}
          onClick={() => {
            triggerHaptic('light');
            if (nextStory) {
              setChapter('brief');
              setRankOpen(false);
              onSelectStory(nextStory);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
              onGoHeadlines();
            }
          }}
        >
          {nextStory ? (
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 11,
                overflow: 'hidden',
                background: getTopicTone(
                  nextStory.topic,
                  nextStory.articles.some((a) => a.isOfficial),
                ).bg,
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-newsreader), Georgia, serif',
                fontSize: 20,
                fontWeight: 700,
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              <StoryImage
                src={getStoryImageUrl(nextStory)}
                alt=""
                fallback={<span>{getOutletStyle(nextStory.articles[0].sourceId).letter}</span>}
              />
            </div>
          ) : (
            <img
              src="/figma/zena-z-logo.png"
              alt=""
              width={40}
              height={40}
              style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
            />
          )}

          <div style={{ flex: '1 1 auto', minWidth: 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.7px', color: 'var(--link)', marginBottom: 2 }}>
              {nextStory
                ? ui === 'am'
                  ? `ቀጣይ · 0${topIdx + 2} / 0${topFive.length}`
                  : `UP NEXT · 0${topIdx + 2} / 0${topFive.length}`
                : ui === 'am'
                  ? 'የዋና 5 መጨረሻ'
                  : 'END OF TOP 5'}
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {nextStory
                ? getStoryHeadline(nextStory, ui).text
                : ui === 'am'
                  ? 'ሁሉንም ዋና ዜናዎች እይ'
                  : 'Browse all headlines'}
            </div>
          </div>

          <IconChevronRight size={18} style={{ color: 'var(--mute)', flexShrink: 0 }} />
        </button>
      </div>

      {/* Sticky Bottom "Ask about this story" Pill (Figma v2) */}
      <div className="zf-sticky-ask-bar">
        <button
          type="button"
          className="zf-ask-story-pill"
          onClick={() => {
            triggerHaptic('medium');
            onAskAbout(
              ui === 'am'
                ? `ስለ «${hl.text.slice(0, 80)}» ምን ተዘግቧል?`
                : `What are the key details on: ${hl.text.slice(0, 90)}?`,
            );
          }}
        >
          <IconSparkle size={16} style={{ color: 'var(--link)', flexShrink: 0 }} />
          <span style={{ flex: '1 1 auto', textAlign: 'left' }} lang={ui}>
            {ui === 'am' ? 'ስለዚህ ዜና ይጠይቁ' : 'Ask about this story'}
          </span>
          <span className="zf-round-action" aria-hidden="true">
            <IconArrowRight size={17} />
          </span>
        </button>
      </div>
    </div>
  );
}
