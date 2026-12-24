'use client';

import { getOutletStyle, getStoryHeadline, getTopicTone } from '@/lib/figma-helpers';
import type { ProProvider } from '@/lib/prefs';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';

interface FollowingViewProps {
  ui: Lang;
  firstName: string | null;
  darkTheme: boolean;
  feed: FeedResponse | null;
  savedIds: readonly string[];
  followedTopics: readonly string[];
  followedOutlets: readonly string[];
  proPreview: boolean;
  proProvider?: ProProvider;
  onToggleTheme: () => void;
  onOpenSaved: () => void;
  onToggleTopic: (topicId: string) => void;
  onToggleOutlet: (outletId: string) => void;
  onOpenCheckout: (provider: ProProvider) => void;
  onDeactivatePro: () => void;
  onOpenStory: (story: Story) => void;
  onOpenGuide: () => void;
}

const FEATURED_TOPICS = [
  { id: 'markets', en: 'Markets & FX', am: 'ገበያ እና ምንዛሬ', icon: '/figma/topic-markets.svg' },
  { id: 'business', en: 'Banking', am: 'ባንክና ቢዝነስ', icon: '/figma/topic-banking.svg' },
] as const;

const FEATURED_OUTLETS = [
  { id: 'nbe', label: 'NBE\nOfficial', am: 'NBE\nይፋዊ' },
  { id: 'shega', label: 'Shega', am: 'ሸጋ' },
  { id: 'capital', label: 'Capital\nEthiopia', am: 'ካፒታል\nኢትዮጵያ' },
  { id: 'addis-standard', label: 'Addis\nStandard', am: 'አዲስ\nስታንዳርድ' },
  { id: 'tikvah', label: 'Tikvah\nEthiopia', am: 'ቲክቫህ\nኢትዮጵያ' },
] as const;

export function FollowingView({
  ui,
  firstName,
  darkTheme,
  feed,
  savedIds,
  followedTopics,
  followedOutlets,
  proPreview,
  proProvider,
  onToggleTheme,
  onOpenSaved,
  onToggleTopic,
  onToggleOutlet,
  onOpenCheckout,
  onDeactivatePro,
  onOpenStory,
  onOpenGuide,
}: FollowingViewProps) {
  const stories = feed?.stories ?? [];
  const savedSet = new Set(savedIds);
  const savedStories = stories.filter((s) => savedSet.has(s.id));
  const officialStories = stories
    .filter((s) => s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0)
    .slice(0, 3);

  const fanItems = (savedStories.length > 0 ? savedStories : stories).slice(0, 4);
  const fanTransforms = [
    'translate(-22px, 3px) rotate(-8deg)',
    'translate(-8px, 1px) rotate(-3deg)',
    'translate(8px, 4px) rotate(4deg)',
    'translate(22px, 1px) rotate(11deg)',
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* App Bar */}
      <header className="zf-appbar" style={{ minHeight: 71 }}>
        <h1 className="zf-page-title" lang={ui}>
          {ui === 'am' ? 'እከተላለሁ' : 'Following'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>
        <span
          className="zf-ethiopic"
          style={{ fontSize: 15, color: 'var(--mute)', whiteSpace: 'nowrap' }}
        >
          ዜና ብሪፍ
        </span>
        <button
          type="button"
          className="zf-tap-44"
          aria-label={darkTheme ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={() => {
            triggerHaptic('select');
            onToggleTheme();
          }}
        >
          <img
            src="/figma/moon.svg"
            alt=""
            width={22}
            height={22}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
        </button>
      </header>

      <div style={{ padding: '0 18px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)' }} lang={ui}>
          {firstName
            ? ui === 'am'
              ? `ለ${firstName} የቴሌግራም መታወቂያ ተቀምጧል · መግባት አያስፈልግም`
              : `Saved to ${firstName}’s Telegram ID · No sign-in needed`
            : ui === 'am'
              ? 'በቴሌግራም መታወቂያዎ ተቀምጧል · መግባት አያስፈልግም'
              : 'Saved to your Telegram ID · No sign-in needed'}
        </p>

        {/* Saved Stories Library Card */}
        <button
          type="button"
          className="zf-saved-card"
          onClick={() => {
            triggerHaptic('light');
            onOpenSaved();
          }}
        >
          <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <img
                src="/figma/bookmark-sm-link.svg"
                alt=""
                width={16}
                height={16}
                style={{ display: 'block' }}
              />
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: 0.9,
                  color: 'var(--link)',
                }}
              >
                {ui === 'am' ? 'ማህደር' : 'LIBRARY'}
              </span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span
                style={{
                  fontSize: 21,
                  fontWeight: 700,
                  letterSpacing: '-0.8px',
                  color: 'var(--ink)',
                }}
              >
                {ui === 'am' ? 'የተቀመጡ ዜናዎች' : 'Saved Stories'}
              </span>
              <span
                style={{
                  minWidth: 25,
                  height: 24,
                  padding: '0 7px',
                  borderRadius: 30,
                  backgroundColor: 'var(--ink)',
                  color: 'var(--paper)',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {savedIds.length}
              </span>
            </div>
          </div>

          <div className="zf-fan-stack" aria-hidden="true">
            {fanItems.map((s, idx) => {
              const tone = getTopicTone(s.topic, s.articles.some((a) => a.isOfficial));
              const st = getOutletStyle(s.articles[0].sourceId);
              return (
                <span
                  key={s.id}
                  className="zf-fan-cover"
                  style={{
                    background: tone.bg,
                    transform: fanTransforms[idx] || fanTransforms[3],
                    zIndex: idx + 1,
                  }}
                >
                  {st.letter}
                </span>
              );
            })}
          </div>

          <img
            src="/figma/chevron-right-next.svg"
            alt=""
            width={19}
            height={19}
            className="zf-icon-adapt"
            style={{ display: 'block', flexShrink: 0 }}
          />
        </button>

        {/* Topics */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.6px', color: 'var(--ink)' }}>
            {ui === 'am' ? 'ርዕሶች' : 'Topics'}
          </h2>
          <div className="zf-topic-grid">
            {FEATURED_TOPICS.map((topic) => {
              const active = followedTopics.includes(topic.id);
              return (
                <button
                  key={topic.id}
                  type="button"
                  aria-pressed={active}
                  className={`zf-topic-pill${active ? ' is-followed' : ''}`}
                  onClick={() => {
                    triggerHaptic('select');
                    onToggleTopic(topic.id);
                  }}
                >
                  <img
                    src={topic.icon}
                    alt=""
                    width={19}
                    height={19}
                    style={{ display: 'block', flexShrink: 0 }}
                  />
                  <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                    {ui === 'am' ? topic.am : topic.en}
                  </span>
                  <img
                    src={active ? '/figma/check-link.svg' : '/figma/plus-dark.svg'}
                    alt=""
                    width={16}
                    height={16}
                    className={active ? undefined : 'zf-icon-adapt'}
                    style={{ display: 'block', flexShrink: 0 }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Outlets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.6px', color: 'var(--ink)' }}>
            {ui === 'am' ? 'የዜና ምንጮች' : 'Outlets'}
          </h2>
          <div className="zf-outlet-row">
            {FEATURED_OUTLETS.map((outlet) => {
              const st = getOutletStyle(outlet.id);
              const active = followedOutlets.includes(outlet.id);
              return (
                <button
                  key={outlet.id}
                  type="button"
                  aria-pressed={active}
                  className="zf-outlet-follow-btn"
                  onClick={() => {
                    triggerHaptic('select');
                    onToggleOutlet(outlet.id);
                  }}
                >
                  <span
                    className="zf-outlet-circle"
                    style={{
                      backgroundColor: st.bg,
                      fontSize: st.letter.length >= 2 ? 15 : 22,
                    }}
                  >
                    {outlet.id === 'nbe' ? 'NBE' : st.letter}
                    <span className={`zf-follow-badge${active ? ' is-followed' : ''}`}>
                      <img
                        src={active ? '/figma/check-dark.svg' : '/figma/plus-dark.svg'}
                        alt=""
                        width={13}
                        height={13}
                        className={active ? undefined : 'zf-icon-adapt'}
                        style={{ display: 'block' }}
                      />
                    </span>
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      lineHeight: '14px',
                      textAlign: 'center',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {ui === 'am' ? outlet.am : outlet.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Demo Preview Disclaimer + Pro Briefing Dark Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <img
              src="/figma/info-gold.svg"
              alt=""
              width={17}
              height={17}
              style={{ display: 'block', flexShrink: 0 }}
            />
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--gold)' }}>
              {ui === 'am'
                ? 'የማሳያ ቅድመ-እይታ — እውነተኛ ክፍያ የለም (0 ብር)'
                : 'DEMO PREVIEW — Simulated Checkout · No real charge'}
            </span>
          </div>

          <div className="zf-pro-card">
            <div className="zf-pro-art" aria-hidden="true">
              <img src="/figma/pro-folded-newsprint.png" alt="" />
              <div className="zf-pro-art-mask" />
            </div>

            <div className="zf-pro-content">
              <div>
                <h3
                  className="zf-serif"
                  style={{ margin: 0, fontSize: 27, fontWeight: 600, lineHeight: '31px', color: '#ffffff' }}
                >
                  {proPreview
                    ? ui === 'am'
                      ? `ፕሮ ማሳያ ንቁ (${proProvider === 'chapa' ? 'Chapa' : 'Telebirr'})`
                      : `Pro Briefing · Active (${proProvider === 'chapa' ? 'Chapa' : 'Telebirr'})`
                    : ui === 'am'
                      ? 'ፕሮ ማጠቃለያ'
                      : 'Pro Briefing'}
                </h3>
                <div
                  className="zf-mono"
                  style={{ fontSize: 15, fontWeight: 700, color: 'var(--ember)', marginTop: 2 }}
                >
                  200 ETB/mo
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, fontWeight: 500 }}>
                <img src="/figma/pro-question.svg" alt="" width={17} height={17} style={{ display: 'block' }} />
                <span>{ui === 'am' ? 'ያልተገደበ የሁለት ቋንቋ ጥያቄ' : 'Unlimited bilingual Ask News'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, fontWeight: 500 }}>
                <img src="/figma/pro-alert.svg" alt="" width={17} height={17} style={{ display: 'block' }} />
                <span>{ui === 'am' ? 'የNBE እና የምንዛሬ ማሳወቂያዎች' : 'Custom NBE and FX alerts'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, fontWeight: 500 }}>
                <img src="/figma/pro-clock.svg" alt="" width={17} height={17} style={{ display: 'block' }} />
                <span>{ui === 'am' ? 'የጠዋት ቴሌግራም ማጠቃለያ' : 'Morning Telegram digest'}</span>
              </div>

              {proPreview ? (
                <button
                  type="button"
                  className="zf-pro-cta-outline"
                  style={{ marginTop: 6 }}
                  onClick={() => {
                    triggerHaptic('light');
                    onDeactivatePro();
                  }}
                >
                  {ui === 'am' ? 'ወደ ነጻ እቅድ ተመለስ' : 'Deactivate preview'}
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <button
                    type="button"
                    className="zf-pro-cta-primary"
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenCheckout('telebirr');
                    }}
                  >
                    {ui === 'am' ? 'ቴሌብር ሞክር' : 'Preview Telebirr'}
                  </button>
                  <button
                    type="button"
                    className="zf-pro-cta-outline"
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenCheckout('chapa');
                    }}
                  >
                    {ui === 'am' ? 'ቻፓ ሞክር' : 'Preview Chapa'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Enterprise Monitor + Real Regulatory Watch */}
        <div className="zf-enterprise-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img
              src="/figma/building.svg"
              alt=""
              width={21}
              height={21}
              className="zf-icon-adapt"
              style={{ display: 'block' }}
            />
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.5px', color: 'var(--ink)' }}>
              {ui === 'am' ? 'ኢንተርፕራይዝ ሞኒተር' : 'Enterprise Monitor'}
            </h3>
          </div>
          <div className="zf-mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--link)' }}>
            8,000–15,000 ETB/mo
          </div>
          <div style={{ height: 1, backgroundColor: 'var(--line)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ flex: '1 1 auto', fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>
              {ui === 'am' ? 'የተቆጣጣሪ ክትትል' : 'Regulatory Watch'}
            </span>
            <span
              style={{
                padding: '3px 8px',
                borderRadius: 30,
                backgroundColor: 'var(--mint)',
                color: 'var(--green)',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {ui === 'am' ? 'ቀጥታ' : 'Live'}
            </span>
          </div>

          {officialStories.length > 0 ? (
            officialStories.map((s) => (
              <button
                key={s.id}
                type="button"
                className="zf-watch-row"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(s);
                }}
              >
                <span
                  style={{
                    flex: '1 1 auto',
                    minWidth: 0,
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--ink)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {s.regulators?.[0] || 'GOV'} · {getStoryHeadline(s, ui).text}
                </span>
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: 30,
                    backgroundColor: 'var(--cream)',
                    color: 'var(--gold)',
                    fontSize: 11,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {ui === 'am' ? 'ይፋዊ' : 'Official'}
                </span>
                <img
                  src="/figma/chevron-right-gold.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block', flexShrink: 0 }}
                />
              </button>
            ))
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)' }}>
              {ui === 'am'
                ? 'አዳዲስ የNBE / ECMA / ESX መግለጫዎች ሲወጡ እዚህ ይታያሉ።'
                : 'Live NBE, ECMA, and ESX notices appear here as feeds update.'}
            </p>
          )}
        </div>

        {/* How to use Zena Brief */}
        <button
          type="button"
          className="zf-btn-reset"
          style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}
          onClick={() => {
            triggerHaptic('light');
            onOpenGuide();
          }}
        >
          <img src="/figma/help.svg" alt="" width={19} height={19} style={{ display: 'block' }} />
          <span style={{ flex: '1 1 auto', textAlign: 'left', fontSize: 14, fontWeight: 600, color: 'var(--link)' }}>
            {ui === 'am' ? 'ዜና ብሪፍን እንዴት እንጠቀም?' : 'How to use Zena Brief'}
          </span>
          <img src="/figma/arrow-right-link.svg" alt="" width={18} height={18} style={{ display: 'block' }} />
        </button>
      </div>
    </div>
  );
}
