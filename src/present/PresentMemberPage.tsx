import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { CrownStatusResponse, TvBoardData } from '../types.ts';
import { fetchCrownStatus, fetchEvangelismSlots } from '../lib/api.ts';
import { isSoundMuted, playArcadeTone } from '../lib/sound.ts';

const RESERVE_PUBLIC_URL = 'https://christmas.thisiscccbilingual.com/reserve';
const EVENT_TARGET_ISO = '2026-12-24T19:30:00+08:00';
const SLIDE_ROTATE_MS = 11000;
const PROMPT_ROTATE_MS = 6500;
const FAMILY_PAGE_SIZE = 24;

const BILINGUAL_PROMPTS: ReadonlyArray<{ en: string; ta: string }> = [
  {
    en: 'Who’s sitting beside you this Thursday? One warm invite can brighten someone’s Christmas forever.',
    ta: 'இந்த வியாழன் உங்கள் அருகில் யார் அமரப்போகிறார்கள்? உங்கள் அன்பான அழைப்பு ஒருவரின் கிறிஸ்துமஸை மாற்றும்!',
  },
  {
    en: 'Have you messaged your invited guest today? Check in with them & come celebrate together at 7:15 PM!',
    ta: 'நீங்கள் அழைத்த விருந்தினருக்கு இன்று செய்தி அனுப்பினீர்களா? ஒன்றாக வந்து கொண்டாடுவோம்!',
  },
  {
    en: 'One friend. One neighbour. One colleague. Every seat you reserve is a warm welcome into God’s love.',
    ta: 'ஒரு நண்பர். ஒரு அண்டை வீட்டார். ஒரு சக ஊழியர். இயேசுவின் அன்பை அனைவருக்கும் பகிர்வோம்!',
  },
  {
    en: 'Christmas joy multiplies when shared — scan the QR and add one more loved one in 10 seconds!',
    ta: 'கிறிஸ்துமஸ் மகிழ்ச்சி பகிரும்போது பெருகும் — QR ஸ்கேன் செய்து 10 வினாடிகளில் விருந்தினரைச் சேர்க்கவும்!',
  },
];

const PM_SNOW = [
  { left: 4, size: 11, dur: 17, delay: -2 },
  { left: 14, size: 8, dur: 21, delay: -9 },
  { left: 26, size: 12, dur: 16, delay: -5 },
  { left: 41, size: 9, dur: 20, delay: -12 },
  { left: 55, size: 12, dur: 18, delay: -4 },
  { left: 69, size: 8, dur: 22, delay: -10 },
  { left: 82, size: 13, dur: 17, delay: -6 },
  { left: 94, size: 9, dur: 19, delay: -8 },
] as const;

const PM_FAIRY = [
  { left: 4, drop: 22, delay: 0.2 },
  { left: 13, drop: 34, delay: 1.0 },
  { left: 23, drop: 20, delay: 0.5 },
  { left: 34, drop: 38, delay: 1.5 },
  { left: 45, drop: 26, delay: 0.3 },
  { left: 56, drop: 36, delay: 1.3 },
  { left: 67, drop: 22, delay: 0.8 },
  { left: 78, drop: 34, delay: 1.8 },
  { left: 89, drop: 24, delay: 0.6 },
  { left: 96, drop: 30, delay: 1.1 },
] as const;

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

function computeCountdown(nowMs: number): CountdownParts {
  const targetMs = Date.parse(EVENT_TARGET_ISO);
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSecs = Math.floor(diff / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  return { days, hours, minutes, seconds, started: false };
}

type UnifiedFamilyPill = {
  key: string;
  name: string;
  familySeats: number;
  invitedGuestSeats: number;
  hasGuests: boolean;
};

export function PresentMemberPage() {
  const [status, setStatus] = useState<CrownStatusResponse | null>(null);
  const [outreachGuests, setOutreachGuests] = useState<number>(0);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [promptIdx, setPromptIdx] = useState<number>(0);
  const [familyPage, setFamilyPage] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [celebrationMsg, setCelebrationMsg] = useState<string>('');

  const prevTotalRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [crownRes, evangRes] = await Promise.all([
        fetchCrownStatus(),
        fetchEvangelismSlots().catch(() => null),
      ]);
      setStatus(crownRes);
      if (evangRes?.slots) {
        const totalOutreach = evangRes.slots.reduce(
          (sum, s) => sum + (s.guestSeatsCount || 0),
          0
        );
        setOutreachGuests(totalOutreach);
      }

      const nextSeats = crownRes.tvBoard?.totalSeatsReserved ?? crownRes.totalProgressSouls ?? 0;
      if (prevTotalRef.current !== null && nextSeats > prevTotalRef.current) {
        const diff = nextSeats - prevTotalRef.current;
        setCelebrationMsg(
          diff === 1
            ? '🎉 Praise God! Another seat was just added for Christmas Celebration!'
            : `🎉 Praise God! +${diff} new seats were just added for Christmas Celebration!`
        );
        if (!isSoundMuted()) {
          playArcadeTone('fanfare');
        }
        window.setTimeout(() => setCelebrationMsg(''), 6000);
      }
      prevTotalRef.current = nextSeats;
    } catch {
      // Keep last known live numbers on brief network hiccup
    }
  }, []);

  useEffect(() => {
    void loadData();
    const poll = window.setInterval(() => void loadData(), 10000);
    return () => window.clearInterval(poll);
  }, [loadData]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    QRCode.toDataURL(RESERVE_PUBLIC_URL, {
      width: 440,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#4a070a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (paused) return;
    const t = window.setInterval(() => {
      setActiveSlide((s) => (s === 0 ? 1 : 0));
    }, SLIDE_ROTATE_MS);
    return () => window.clearInterval(t);
  }, [paused]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setPromptIdx((i) => (i + 1) % BILINGUAL_PROMPTS.length);
    }, PROMPT_ROTATE_MS);
    return () => window.clearInterval(t);
  }, []);

  const tvBoard: TvBoardData | undefined = status?.tvBoard;

  const familyPills = useMemo<UnifiedFamilyPill[]>(() => {
    if (!tvBoard) return [];
    const gold: UnifiedFamilyPill[] = (tvBoard.goldMembers ?? []).map((m, idx) => ({
      key: `g-${idx}-${m.key}`,
      name: m.memberName,
      familySeats: m.familySeats,
      invitedGuestSeats: m.invitedGuestSeats,
      hasGuests: m.invitedGuestSeats > 0,
    }));
    const red: UnifiedFamilyPill[] = (tvBoard.redMembers ?? []).map((m, idx) => ({
      key: `r-${idx}-${m.key}`,
      name: m.memberName,
      familySeats: m.familySeats,
      invitedGuestSeats: 0,
      hasGuests: false,
    }));
    return [...gold, ...red];
  }, [tvBoard]);

  const totalFamilyPages = Math.max(1, Math.ceil(familyPills.length / FAMILY_PAGE_SIZE));

  useEffect(() => {
    if (activeSlide !== 1 || totalFamilyPages <= 1 || paused) return;
    const t = window.setInterval(() => {
      setFamilyPage((p) => (p + 1) % totalFamilyPages);
    }, 5500);
    return () => window.clearInterval(t);
  }, [activeSlide, totalFamilyPages, paused]);

  const visibleFamilies = useMemo(() => {
    const safePage = familyPage % totalFamilyPages;
    const start = safePage * FAMILY_PAGE_SIZE;
    return familyPills.slice(start, start + FAMILY_PAGE_SIZE);
  }, [familyPills, familyPage, totalFamilyPages]);

  const countdown = useMemo(() => computeCountdown(nowMs), [nowMs]);
  const prompt = BILINGUAL_PROMPTS[promptIdx];

  const totalSeats = tvBoard?.totalSeatsReserved ?? status?.totalProgressSouls ?? 0;
  const familyInvitedGuests = tvBoard?.invitedGuestSeats ?? 0;
  const outreachGuestsCount = Math.max(
    outreachGuests,
    (tvBoard?.directGuestSeats ?? 0) + (tvBoard?.arcadeGuestCount ?? 0)
  );
  const totalFamilies = tvBoard?.churchMemberCount ?? familyPills.length;

  return (
    <div className="pm-screen">
      {/* Ambient Christmas snowfall & champagne-gold fairy light canopy */}
      <div className="pm-atmosphere" aria-hidden="true">
        <div className="evang-fairy-canopy">
          {PM_FAIRY.map((f, idx) => (
            <span
              key={idx}
              className="evang-fairy-strand"
              style={{ left: `${f.left}%`, height: `${f.drop}px` }}
            >
              <i style={{ animationDelay: `${f.delay}s` }} />
            </span>
          ))}
        </div>
        {PM_SNOW.map((s, idx) => (
          <span
            key={idx}
            className="evang-snow"
            style={{
              left: `${s.left}%`,
              fontSize: `${s.size}px`,
              animationDuration: `${s.dur}s`,
              animationDelay: `${s.delay}s`,
            }}
          >
            {idx % 2 === 0 ? '✦' : '❄'}
          </span>
        ))}
      </div>

      {/* Live Fellowship Celebration Toast when a new guest is added */}
      {celebrationMsg && (
        <div className="pm-toast" role="status" aria-live="polite">
          {celebrationMsg}
        </div>
      )}

      <div className="pm-shell">
        {/* Top TV Header Strip: Brand + Event Info + Sleek Countdown & Total Seats */}
        <header className="pm-topbar">
          <div className="pm-brand">
            <span className="pm-logo-ring" aria-hidden="true">
              <img src="/favicon.svg" alt="" width="44" height="44" />
            </span>
            <div>
              <span className="pm-eyebrow">CCCJB BILINGUAL · FELLOWSHIP REMINDER</span>
              <h1 className="pm-title">
                Jesus, the King of Glory ·{' '}
                <span className="pm-title-sub">Thu, 24 Dec · 7:30 PM · Menara Zurich Lvl 8</span>
              </h1>
            </div>
          </div>

          <div className="pm-hud">
            <div className="pm-countdown" aria-label="Countdown to Christmas Celebration">
              {countdown.started ? (
                <strong className="pm-countdown__live">🎄 CELEBRATING TONIGHT!</strong>
              ) : (
                <>
                  <div className="pm-cd-unit">
                    <strong>{countdown.days}</strong>
                    <span>{countdown.days === 1 ? 'DAY' : 'DAYS'}</span>
                  </div>
                  <span className="pm-cd-sep">:</span>
                  <div className="pm-cd-unit">
                    <strong>{String(countdown.hours).padStart(2, '0')}</strong>
                    <span>HRS</span>
                  </div>
                  <span className="pm-cd-sep">:</span>
                  <div className="pm-cd-unit">
                    <strong>{String(countdown.minutes).padStart(2, '0')}</strong>
                    <span>MIN</span>
                  </div>
                  <span className="pm-cd-sep">:</span>
                  <div className="pm-cd-unit">
                    <strong>{String(countdown.seconds).padStart(2, '0')}</strong>
                    <span>SEC</span>
                  </div>
                </>
              )}
            </div>

            <div className="pm-total-pill">
              <strong>{totalSeats.toLocaleString()}</strong>
              <span>SEATS RESERVED</span>
            </div>
          </div>
        </header>

        {/* Main 2-Column TV Layout: Rotating Encouragement/Wall + Big /reserve QR */}
        <main className="pm-grid">
          <section className="pm-stage" aria-live="polite">
            <div className="pm-stage__controls">
              <div className="pm-slide-tabs" role="tablist" aria-label="Fellowship TV slides">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSlide === 0}
                  className={`pm-slide-tab${activeSlide === 0 ? ' is-active' : ''}`}
                  onClick={() => setActiveSlide(0)}
                >
                  ✨ Bring Your Guest
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSlide === 1}
                  className={`pm-slide-tab${activeSlide === 1 ? ' is-active' : ''}`}
                  onClick={() => setActiveSlide(1)}
                >
                  ⛪ Church Families ({totalFamilies})
                </button>
              </div>
              <button
                type="button"
                className="pm-pause-btn"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? '▶ Auto' : '⏸ Pause'}
              </button>
            </div>

            {activeSlide === 0 ? (
              <div className="pm-slide pm-slide--inspire" key="slide-inspire">
                <div className="pm-inspire-hero">
                  <span className="pm-script">Bring Someone Home This Thursday!</span>
                  <h2 className="pm-prompt-en" key={`en-${promptIdx}`}>
                    {prompt.en}
                  </h2>
                  <p className="pm-prompt-ta" key={`ta-${promptIdx}`}>
                    {prompt.ta}
                  </p>
                </div>

                {/* 3 Celebratory Live Impact Counters */}
                <div className="pm-impact-cards">
                  <div className="pm-impact-card pm-impact-card--seats">
                    <strong>{totalSeats.toLocaleString()}</strong>
                    <span>Total Seats Reserved</span>
                    <small>{totalFamilies} church families celebrating</small>
                  </div>
                  <div className="pm-impact-card pm-impact-card--gold">
                    <strong>+{familyInvitedGuests.toLocaleString()}</strong>
                    <span>Guests Invited by Families</span>
                    <small>Let’s welcome even more loved ones!</small>
                  </div>
                  <div className="pm-impact-card pm-impact-card--emerald">
                    <strong>+{outreachGuestsCount.toLocaleString()}</strong>
                    <span>Outreach Guests Coming</span>
                    <small>God is moving across Johor Bahru!</small>
                  </div>
                </div>

                {/* 3 Simple Steps for Members After Service */}
                <div className="pm-steps">
                  <div className="pm-step">
                    <span className="pm-step__num">1</span>
                    <div>
                      <strong>Message Your Guest Today</strong>
                      <span>Confirm they’re coming Thu 7:30 PM &amp; come together!</span>
                    </div>
                  </div>
                  <div className="pm-step">
                    <span className="pm-step__num">2</span>
                    <div>
                      <strong>Scan QR to Add 1 More</strong>
                      <span>Takes 10 seconds — your details auto-fill!</span>
                    </div>
                  </div>
                  <div className="pm-step">
                    <span className="pm-step__num">3</span>
                    <div>
                      <strong>Arrive Together · 7:15 PM</strong>
                      <span>Menara Zurich · Park Lvl 4+ → Lift to Level 8</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pm-slide pm-slide--families" key="slide-families">
                <div className="pm-families-head">
                  <div>
                    <span className="pm-script">Celebrating Together · Thu 24 Dec</span>
                    <h2>Church Families &amp; Guests Reserved</h2>
                  </div>
                  {totalFamilyPages > 1 && (
                    <span className="pm-page-pill">
                      {(familyPage % totalFamilyPages) + 1} / {totalFamilyPages}
                    </span>
                  )}
                </div>

                {visibleFamilies.length === 0 ? (
                  <div className="pm-empty">
                    Scan the QR code on the right to be the first family on the board!
                  </div>
                ) : (
                  <div className="pm-family-grid">
                    {visibleFamilies.map((fam) => (
                      <div
                        key={fam.key}
                        className={`pm-fam-pill${fam.hasGuests ? ' pm-fam-pill--gold' : ''}`}
                      >
                        <span className="pm-fam-dot" aria-hidden="true" />
                        <strong className="pm-fam-name">{fam.name}</strong>
                        <span className="pm-fam-badges">
                          <span className="pm-fam-count">{fam.familySeats}</span>
                          {fam.hasGuests && (
                            <span className="pm-fam-guest">Guest +{fam.invitedGuestSeats}</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Column: Big High-Contrast /reserve QR Panel */}
          <aside className="pm-qr-panel" aria-label="Scan to add your guest">
            <span className="pm-qr-eyebrow">✨ 10-SECOND RESERVATION</span>
            <h2 className="pm-qr-heading">Add Your Guest Now</h2>
            <p className="pm-qr-heading-ta">உங்கள் விருந்தினரைச் சேர்க்கவும்</p>

            <div className="pm-qr-frame">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code to reserve Christmas seats and add guests at /reserve"
                  className="pm-qr-img"
                />
              ) : (
                <div className="pm-qr-placeholder">Generating QR…</div>
              )}
            </div>

            <div className="pm-qr-tip">
              <strong>✨ Enter your phone number — your family seats auto-fill!</strong>
              <span>Update seats or add a friend in seconds · English &amp; தமிழ்</span>
            </div>

            <div className="pm-qr-venue">
              <span>📅 Thu, 24 Dec 2026 · 7:30 PM (Doors 7:15 PM)</span>
              <span>📍 Menara Zurich, Level 8 · Auditorium 3</span>
              <span>🅿️ Park Level 4 &amp; above → Car Park Lift to Level 8</span>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
