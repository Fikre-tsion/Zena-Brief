'use client';

import { useState } from 'react';
import {
  extractRealFigure,
  formatShortDate,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryOutletCount,
  getTopicLabel,
  getTopicTone,
  splitHeadlineHighlight,
} from '@/lib/figma-helpers';
import { relativeTime } from '@/lib/format';
import type { Lang, Story } from '@/lib/sources';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { OutletMark } from './OutletMark';

type Chapter = 'brief' | 'compare' | 'sources';

interface FullCoverageViewProps {
  ui: Lang;
  story: Story;
  topFive: readonly Story[];
  saved: boolean;
  onBack: () => void;
  onToggleSave: () => void;
  onOpenShare: () => void;
  onSelectStory: (next: Story) => void;
  onGoHeadlines: () => void;
  onAskAbout: (question: string) => void;
}

export function FullCoverageView({
  ui,
  story,
  topFive,
  saved,
  onBack,
  onToggleSave,
  onOpenShare,
  onSelectStory,
  onGoHeadlines,
  onAskAbout,
}: FullCoverageViewProps) {
  const [chapter, setChapter] = useState<Chapter>('brief');

  const lead = story.articles[0];
  const hl = getStoryHeadline(story, ui);
  const parts = hl.lang === 'en' ? splitHeadlineHighlight(hl.text) : null;
  const outletCount = getStoryOutletCount(story);
  const isOfficial = story.articles.some((a) => a.isOfficial);
  const tone = getTopicTone(story.topic, isOfficial);
  const fig = extractRealFigure(story);

  const bd = story.scoreBreakdown ?? {
    outletCount,
    sourceBonus: outletCount * 3,
    officialBonus: isOfficial ? 4 : 0,
    recencyScore: 0,
    total: story.score,
  };
  const sumParts = Math.max(1, bd.sourceBonus + bd.officialBonus + bd.recencyScore);

  const enArticles = story.articles.filter((a) => a.lang === 'en');
  const amArticles = story.articles.filter((a) => a.lang === 'am');

  const summaryEn = story.summary?.en || enArticles[0]?.snippet || '';
  const summaryAm = story.summary?.am || amArticles[0]?.snippet || '';

  const topIdx = topFive.findIndex((s) => s.id === story.id);
  const nextStory = topIdx >= 0 && topIdx + 1 < topFive.length ? topFive[topIdx + 1] : null;
  const st = getOutletStyle(lead.sourceId, lead.sourceName);

  const verifyLabel =
    outletCount >= 2
      ? ui === 'am'
        ? `በ${outletCount} ምንጮች የተረጋገጠ`
        : `Verified by ${outletCount} sources`
      : isOfficial
        ? ui === 'am'
          ? 'ይፋዊ ምንጭ'
          : 'Official source'
        : ui === 'am'
          ? 'ነጠላ ምንጭ'
          : 'Single source';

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
      {/* Sticky Detail App Bar */}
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
          <img
            src="/figma/arrow-back.svg"
            alt=""
            width={23}
            height={23}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
        </button>

        <h1 className="zf-detail-bar-title" lang={ui}>
          {ui === 'am' ? 'ሙሉ ዘገባ' : 'Full Coverage'}
        </h1>

        <button
          type="button"
          className="zf-tap-44"
          aria-label={saved ? 'Remove bookmark' : 'Bookmark story'}
          aria-pressed={saved}
          onClick={() => {
            triggerHaptic('medium');
            onToggleSave();
          }}
        >
          <img
            src={saved ? '/figma/bookmark-saved-light.svg' : '/figma/bookmark-unsaved.svg'}
            alt=""
            width={22}
            height={22}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
        </button>

        <button
          type="button"
          className="zf-tap-44"
          aria-label="Share on Telegram"
          onClick={() => {
            triggerHaptic('light');
            onOpenShare();
          }}
        >
          <img
            src="/figma/telegram-dark.svg"
            alt=""
            width={22}
            height={22}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
        </button>
      </header>

      {/* Atmospheric Editorial Banner */}
      <div className="zf-detail-hero" style={{ background: tone.bg }}>
        <div className="zf-lead-glow" style={{ backgroundColor: tone.accent, opacity: 0.35 }} />
        <div className="zf-lead-pattern" />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <OutletMark sourceId={lead.sourceId} sourceName={lead.sourceName} size={32} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#ffffff' }}>
              {getDisplaySourceName(lead, ui)}
            </div>
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.78)' }}>
              {lead.badge || getTopicLabel(story.topic, ui)}
            </div>
          </div>
        </div>
      </div>

      {/* Overlapping Paper Reading Sheet */}
      <div className="zf-detail-sheet">
        <div className="zf-detail-meta-row">
          <span className="zf-detail-kicker">{getTopicLabel(story.topic, ui)}</span>
          <span style={{ fontSize: 12, color: 'var(--mute)' }} suppressHydrationWarning>
            · {relativeTime(lead.publishedAt, ui)}
          </span>
          <span className="zf-detail-verify">
            <img
              src="/figma/check-circle-green.svg"
              alt=""
              width={16}
              height={16}
              style={{ display: 'block' }}
            />
            <span>{verifyLabel}</span>
          </span>
        </div>

        <h2
          className={`zf-detail-headline${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
          lang={hl.lang}
        >
          {parts && parts.highlight ? (
            <>
              {parts.before}
              <em>{parts.highlight}</em>
              {parts.after}
            </>
          ) : (
            hl.text
          )}
        </h2>

        {/* 3-Chapter Underline Tabs */}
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
            {ui === 'am' ? 'ማጠቃለያ' : 'The brief'}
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

        {/* CHAPTER 1: THE BRIEF */}
        {chapter === 'brief' && (
          <div>
            {/* 3-Metric Real Summary Box */}
            <div className="zf-metrics-card">
              <div className="zf-metric-cell">
                <span className="zf-metric-val">{outletCount}</span>
                <span className="zf-metric-lbl">{ui === 'am' ? 'ምንጮች' : 'Outlets'}</span>
              </div>
              <span className="zf-metric-rule" aria-hidden="true" />
              <div className="zf-metric-cell">
                <span className="zf-metric-val is-accent">
                  {fig ? fig.value : bd.total.toFixed(1)}
                </span>
                <span className="zf-metric-lbl">
                  {fig ? fig.label : ui === 'am' ? 'የደረጃ ነጥብ' : 'Rank score'}
                </span>
              </div>
              <span className="zf-metric-rule" aria-hidden="true" />
              <div className="zf-metric-cell">
                <span className="zf-metric-val" style={{ fontSize: 15 }}>
                  {story.regulators?.[0] ||
                    (story.confidence === 'high'
                      ? 'High'
                      : story.confidence === 'medium'
                        ? 'Check'
                        : '1 src')}
                </span>
                <span className="zf-metric-lbl">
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

            {/* Bilingual AI Brief */}
            <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <img
                  src="/figma/sparkle-link.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block' }}
                />
                <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                  {ui === 'am' ? 'አጭር ማጠቃለያ' : 'AI Brief'}
                </span>
              </div>

              {summaryEn && (
                <p
                  className="zf-ai-text-en"
                  style={{ fontSize: 15.5, lineHeight: '23px', margin: 0 }}
                  lang="en"
                >
                  {summaryEn}
                </p>
              )}
              {summaryAm && (
                <p
                  className="zf-ai-text-am"
                  style={{ fontSize: 15, lineHeight: '25px', margin: 0 }}
                  lang="am"
                >
                  {summaryAm}
                </p>
              )}
              {!summaryEn && !summaryAm && (
                <p className="zf-ai-text-en" style={{ margin: 0 }}>
                  {lead.snippet || lead.title}
                </p>
              )}

              <div className="zf-why-box">
                <p className="zf-why-title" lang={ui}>
                  {ui === 'am' ? 'ለምን አስፈለገ?' : 'Why it matters'}
                </p>
                <p className="zf-why-text" lang={ui}>
                  {whyItMatters}
                </p>
              </div>

              <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--mute)' }} lang={ui}>
                {story.summarySource === 'gemini'
                  ? ui === 'am'
                    ? 'ከይፋዊ ዘገባዎች በAI የተጠናቀረ · ከታች ካሉት ዋና ምንጮች ያረጋግጡ'
                    : 'AI synthesis from public snippets · Verify via linked originals'
                  : ui === 'am'
                    ? 'ከዋናው ይፋዊ ዘገባ የተወሰደ · ከታች ካሉት ምንጮች ያረጋግጡ'
                    : 'Excerpt from public publisher snippet · Verify via linked originals'}
              </p>
            </div>

            {/* Top 5 Ranking Breakdown Card */}
            <div className="zf-rank-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <img
                  src="/figma/rank.svg"
                  alt=""
                  width={18}
                  height={18}
                  className="zf-icon-adapt"
                  style={{ display: 'block' }}
                />
                <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }} lang={ui}>
                  {ui === 'am' ? 'የደረጃ ስሌት ዝርዝር' : 'Top 5 ranking breakdown'}
                </span>
              </div>

              <div className="zf-contrib-bar" aria-hidden="true">
                <span
                  className="zf-contrib-seg"
                  style={{
                    flexGrow: Math.max(0.5, bd.sourceBonus / sumParts),
                    backgroundColor: 'var(--signal)',
                  }}
                />
                {bd.officialBonus > 0 && (
                  <span
                    className="zf-contrib-seg"
                    style={{
                      flexGrow: Math.max(0.3, bd.officialBonus / sumParts),
                      backgroundColor: 'var(--green)',
                    }}
                  />
                )}
                <span
                  className="zf-contrib-seg"
                  style={{
                    flexGrow: Math.max(0.4, bd.recencyScore / sumParts),
                    backgroundColor: 'var(--ink)',
                  }}
                />
              </div>

              <div className="zf-score-grid">
                <div className="zf-score-cell">
                  <span className="zf-metric-lbl">{ui === 'am' ? 'ምንጮች' : 'Sources'}</span>
                  <span className="zf-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                    +{bd.sourceBonus.toFixed(1)}
                  </span>
                </div>
                <div className="zf-score-cell">
                  <span className="zf-metric-lbl">{ui === 'am' ? 'ይፋዊ' : 'Official'}</span>
                  <span className="zf-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                    +{bd.officialBonus.toFixed(1)}
                  </span>
                </div>
                <div className="zf-score-cell">
                  <span className="zf-metric-lbl">{ui === 'am' ? 'ቅርብነት' : 'Recency'}</span>
                  <span className="zf-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                    +{bd.recencyScore.toFixed(1)}
                  </span>
                </div>
                <div className="zf-score-cell">
                  <span className="zf-metric-lbl">{ui === 'am' ? 'ጠቅላላ' : 'Total'}</span>
                  <span className="zf-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--link)' }}>
                    {bd.total.toFixed(1)}
                  </span>
                </div>
              </div>

              <span className="zf-mono" style={{ fontSize: 11, color: 'var(--mute)' }}>
                {bd.outletCount} {bd.outletCount === 1 ? 'source' : 'sources'} × 3 = +{bd.sourceBonus.toFixed(1)}
                {bd.officialBonus > 0 ? ` · Official +${bd.officialBonus.toFixed(1)}` : ''}
              </span>
            </div>

            {/* Ask handoff */}
            <button
              type="button"
              className="zf-inline-cta"
              style={{ marginTop: 12 }}
              onClick={() => {
                triggerHaptic('light');
                onAskAbout(
                  ui === 'am'
                    ? `ስለ «${hl.text.slice(0, 80)}» ምን ተዘግቧል?`
                    : `What are the key details on: ${hl.text.slice(0, 90)}?`,
                );
              }}
            >
              <img src="/figma/sparkle-link.svg" alt="" width={16} height={16} style={{ display: 'block' }} />
              <span>{ui === 'am' ? 'ስለዚህ ዜና ይጠይቁ' : 'Ask the News about this story'}</span>
              <img src="/figma/arrow-right-link.svg" alt="" width={16} height={16} style={{ display: 'block' }} />
            </button>
          </div>
        )}

        {/* CHAPTER 2: COMPARE */}
        {chapter === 'compare' && (
          <div style={{ paddingTop: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <img
                src="/figma/language-lg.svg"
                alt=""
                width={18}
                height={18}
                className="zf-icon-adapt"
                style={{ display: 'block' }}
              />
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                {ui === 'am' ? 'የቋንቋ ንጽጽር' : 'Cross-language framing'}
              </h3>
            </div>

            <div className="zf-compare-card is-en">
              <span className="zf-lang-badge">EN</span>
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                  {enArticles.length > 0
                    ? enArticles.map((a) => getDisplaySourceName(a, 'en')).join(' · ')
                    : ui === 'am'
                      ? 'የእንግሊዝኛ ዘገባ አልተገኘም'
                      : 'English synthesis'}
                </div>
                <p style={{ margin: 0, fontSize: 14.5, lineHeight: '22px', color: 'var(--body)' }}>
                  {summaryEn || enArticles[0]?.title || 'No direct English source report collected in this cluster yet.'}
                </p>
              </div>
            </div>

            <div className="zf-compare-card is-am">
              <span className="zf-lang-badge is-am">አማ</span>
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                  {amArticles.length > 0
                    ? amArticles.map((a) => getDisplaySourceName(a, 'am')).join(' · ')
                    : ui === 'am'
                      ? 'የአማርኛ ማጠቃለያ'
                      : 'Amharic framing'}
                </div>
                <p
                  className="zf-ethiopic"
                  style={{ margin: 0, fontSize: 14.5, lineHeight: '25px', color: 'var(--body)' }}
                  lang="am"
                >
                  {summaryAm || amArticles[0]?.title || 'በዚህ ዜና ላይ ቀጥተኛ የአማርኛ ምንጭ ገና አልተገኘም።'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CHAPTER 3: SOURCES TIMELINE */}
        {chapter === 'sources' && (
          <div style={{ paddingTop: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <img
                src="/figma/clock-heading.svg"
                alt=""
                width={18}
                height={18}
                className="zf-icon-adapt"
                style={{ display: 'block' }}
              />
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                {ui === 'am' ? 'የሽፋን ጊዜ ሰሌዳ' : 'Coverage timeline'}
              </h3>
            </div>

            {story.articles.map((art) => (
              <div key={art.id} className="zf-source-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={25} />
                  <span
                    style={{
                      flex: '1 1 auto',
                      minWidth: 0,
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--ink)',
                    }}
                  >
                    {getDisplaySourceName(art, ui)}
                  </span>
                  <span
                    className={`zf-lang-badge${art.lang === 'am' ? ' is-am' : ''}`}
                    style={{ fontSize: 11 }}
                  >
                    {art.lang === 'am' ? 'አማ' : 'EN'}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--mute)' }} suppressHydrationWarning>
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

                {art.snippet && art.snippet !== art.title && (
                  <p style={{ margin: 0, fontSize: 13, lineHeight: '19px', color: 'var(--body)' }}>
                    {art.snippet}
                  </p>
                )}

                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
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
                  <span>{ui === 'am' ? 'ዋናውን ጽሑፍ አንብብ' : 'Read article'}</span>
                  <img
                    src="/figma/external-link.svg"
                    alt=""
                    width={13}
                    height={13}
                    style={{ display: 'block' }}
                  />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* UP NEXT Card */}
        {nextStory ? (
          <button
            type="button"
            className="zf-upnext-card"
            onClick={() => {
              triggerHaptic('light');
              setChapter('brief');
              onSelectStory(nextStory);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 9,
                background: getTopicTone(
                  nextStory.topic,
                  nextStory.articles.some((a) => a.isOfficial),
                ).bg,
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-newsreader), Georgia, serif',
                fontSize: 22,
                fontWeight: 700,
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              {getOutletStyle(nextStory.articles[0].sourceId).letter}
            </div>
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: 0.75,
                  color: 'var(--link)',
                  marginBottom: 2,
                }}
              >
                {`UP NEXT  0${topIdx + 2} / 0${topFive.length}`}
              </div>
              <div
                style={{
                  fontSize: 15.5,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  lineHeight: '20px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {getStoryHeadline(nextStory, ui).text}
              </div>
            </div>
            <img
              src="/figma/chevron-right-mute.svg"
              alt=""
              width={19}
              height={19}
              className="zf-icon-adapt"
              style={{ display: 'block', flexShrink: 0 }}
            />
          </button>
        ) : (
          <button
            type="button"
            className="zf-upnext-card"
            onClick={() => {
              triggerHaptic('light');
              onGoHeadlines();
            }}
          >
            <img
              src="/figma/solar-disc.svg"
              alt=""
              width={42}
              height={42}
              style={{ display: 'block', flexShrink: 0 }}
            />
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: 0.75,
                  color: 'var(--link)',
                  marginBottom: 2,
                }}
              >
                {ui === 'am' ? 'የዋና 5 መጨረሻ' : 'END OF THE TOP 5'}
              </div>
              <div style={{ fontSize: 15.5, fontWeight: 600, color: 'var(--ink)' }}>
                {ui === 'am' ? 'ሁሉንም ዋና ዜናዎች እይ' : 'Browse all headlines'}
              </div>
            </div>
            <img
              src="/figma/chevron-right-mute.svg"
              alt=""
              width={19}
              height={19}
              className="zf-icon-adapt"
              style={{ display: 'block', flexShrink: 0 }}
            />
          </button>
        )}
      </div>

      {/* Unused guard */}
      {false && st.letter}
    </div>
  );
}
