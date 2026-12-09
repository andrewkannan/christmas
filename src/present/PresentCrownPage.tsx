import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type {
  CrownFeedItem,
  CrownStatusResponse,
  EventSettings,
  TvBoardData,
} from '../types.ts';
import { fetchCrownStatus } from '../lib/api.ts';
import { isSoundMuted, playArcadeTone, toggleSoundMuted } from '../lib/sound.ts';
import {
  CrownIcon,
  SparkleIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../components/Icons.tsx';

const RESERVE_PUBLIC_URL = 'https://christmas.thisiscccbilingual.com/reserve';
const RESERVE_DISPLAY_URL = 'christmas.thisiscccbilingual.com/reserve';
const EVENT_TARGET_ISO = '2026-12-24T19:30:00+08:00';

const GOLD_PAGE_SIZE = 12;
const RED_PAGE_SIZE = 15;
const PAGE_ROTATE_MS = 9000;
const PROMPT_ROTATE_MS = 7500;

const MARKETING_PROMPTS = [
  'On the Red Wall? Scan QR & add 1 guest to jump UP to GOLD live!',
  'Joined Revival Conference? Type your phone — auto-fills in 10s!',
  'Who is 1 neighbor or colleague who would love a joyful Christmas night?',
  'Free Entry · Live Worship & Drama · Thu, 24 Dec · 7:30 PM · Level 8',
  'Reserve in English or தமிழ் — every invited friend shines in GOLD!',
] as const;

interface PresentCrownPageProps {
  settings: EventSettings;
  onOpenReserve?: () => void;
  onOpenRegister: () => void;
  onOpenAdmin: () => void;
}

interface CelebrationToast {
  id: string;
  tier: 'gold' | 'red' | 'guest';
  headline: string;
  subline: string;
}

/** Razor-sharp vector QR matrix (Error Correction H) with Manger & Crown center mark for 15ft TV scanning. */
function TvReserveQrSvg({ url }: { url: string }) {
  const qrData = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const isDark = (r: number, c: number) => Boolean(data[r * size + c]);
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

    const center = (size - 1) / 2;
    const clearRadius = size * 0.165;
    const inMedallion = (r: number, c: number) =>
      Math.hypot(r - center, c - center) <= clearRadius;

    const dots: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDark(r, c) || inFinder(r, c) || inMedallion(r, c)) continue;
        dots.push({ x: c, y: r });
      }
    }
    return { size, dots };
  }, [url]);

  const quiet = 2.2;
  const total = qrData.size + quiet * 2;
  const finders: Array<[number, number]> = [
    [0, 0],
    [qrData.size - 7, 0],
    [0, qrData.size - 7],
  ];
  const mid = total / 2;
  const medallionR = qrData.size * 0.175;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="tv-qr-svg"
      role="img"
      aria-label={`QR code linking to ${url}`}
    >
      <rect x={0} y={0} width={total} height={total} rx={1.6} fill="#ffffff" />

      {finders.map(([fx, fy], idx) => (
        <g key={idx} transform={`translate(${fx + quiet}, ${fy + quiet})`}>
          <rect x={0} y={0} width={7} height={7} rx={1.5} fill="#7c1622" />
          <rect x={1} y={1} width={5} height={5} rx={0.95} fill="#ffffff" />
          <rect x={2} y={2} width={3} height={3} rx={0.65} fill="#7c1622" />
        </g>
      ))}

      {qrData.dots.map((d, i) => (
        <rect
          key={i}
          x={d.x + quiet + 0.08}
          y={d.y + quiet + 0.08}
          width={0.84}
          height={0.84}
          rx={0.28}
          fill="#7c1622"
        />
      ))}

      <circle cx={mid} cy={mid} r={medallionR} fill="#ffffff" />
      <circle
        cx={mid}
        cy={mid}
        r={medallionR * 0.9}
        fill="#fff8eb"
        stroke="#d97706"
        strokeWidth={0.26}
      />

      {/* Crown emblem */}
      <g
        transform={`translate(${mid - medallionR * 0.56}, ${mid - medallionR * 0.52}) scale(${(medallionR * 1.12) / 24})`}
      >
        <path
          d="M3.5 18.5h17l1.8-9.5-5.3 4.2L12 5.2l-5 8-5.3-4.2 1.8 9.5Z"
          fill="#d97706"
          stroke="#7c1622"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="4" y="19.5" width="16" height="2.2" rx="1.1" fill="#7c1622" />
        <circle cx="12" cy="3.6" r="1.4" fill="#f59e0b" />
      </g>
    </svg>
  );
}

function computeDaysToEvent(iso: string): number {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return 0;
  const diff = target - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function buildToastFromFeed(item: CrownFeedItem): CelebrationToast {
  const seatsLabel = item.memberCount === 1 ? '1 seat' : `${item.memberCount} seats`;
  const isDirectGuest =
    item.source === 'arcade' ||
    item.churchZone === 'Guest Self Sign-up' ||
    item.churchZone === 'Christmas Arcade';
  const isSelfReservation =
    !isDirectGuest &&
    item.memberName.trim().toLowerCase() === item.soulName.trim().toLowerCase();

  if (isDirectGuest) {
    return {
      id: item.id,
      tier: 'guest',
      headline: `Welcome ${item.soulName}!`,
      subline: `Just reserved ${seatsLabel} for our Christmas Celebration ✨`,
    };
  }
  if (isSelfReservation) {
    return {
      id: item.id,
      tier: 'red',
      headline: `${item.soulName} reserved ${seatsLabel}!`,
      subline: 'On the board! Add 1 invited guest anytime to jump up to GOLD 👑',
    };
  }
  return {
    id: item.id,
    tier: 'gold',
    headline: `GOING GOLD! ${item.memberName} invited ${item.soulName}!`,
    subline: `+${item.memberCount} ${item.memberCount === 1 ? 'invited guest' : 'invited guests'} added to the Christmas Celebration 👑`,
  };
}

const EMPTY_TV_BOARD: TvBoardData = {
  totalSeatsReserved: 0,
  churchMemberSeats: 0,
  churchMemberCount: 0,
  invitedGuestSeats: 0,
  invitedGuestEntries: 0,
  directGuestSeats: 0,
  arcadeGuestCount: 0,
  totalGuestsCount: 0,
  goldMembers: [],
  redMembers: [],
  directGuests: [],
};

export function PresentCrownPage({
  settings,
  onOpenReserve,
  onOpenAdmin,
}: PresentCrownPageProps) {
  const [status, setStatus] = useState<CrownStatusResponse | null>(null);
  const [toast, setToast] = useState<CelebrationToast | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isSoundMuted());
  const [goldPage, setGoldPage] = useState(0);
  const [redPage, setRedPage] = useState(0);
  const [promptIndex, setPromptIndex] = useState(0);

  const prevLatestIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((nextToast: CelebrationToast) => {
    setToast(nextToast);
    if (!isSoundMuted()) {
      playArcadeTone('fanfare');
    }
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 6500);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const next = await fetchCrownStatus();
      setStatus(next);
      const newest = next.recentRegistrations[0];
      if (newest) {
        if (prevLatestIdRef.current !== null && prevLatestIdRef.current !== newest.id) {
          showToast(buildToastFromFeed(newest));
        }
        prevLatestIdRef.current = newest.id;
      }
    } catch {
      // Keep last known status on transient network hiccup
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatus();
    const poll = window.setInterval(() => {
      void loadStatus();
    }, 4000);
    return () => {
      window.clearInterval(poll);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [loadStatus]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const board = status?.tvBoard ?? EMPTY_TV_BOARD;
  const goldTotalPages = Math.max(1, Math.ceil(board.goldMembers.length / GOLD_PAGE_SIZE));
  const redTotalPages = Math.max(1, Math.ceil(board.redMembers.length / RED_PAGE_SIZE));

  // Keep page indices valid when counts change
  useEffect(() => {
    setGoldPage((p) => (p >= goldTotalPages ? 0 : p));
  }, [goldTotalPages]);

  useEffect(() => {
    setRedPage((p) => (p >= redTotalPages ? 0 : p));
  }, [redTotalPages]);

  // Smoothly auto-page both walls on TV when there are more names than fit on one screen
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (goldTotalPages > 1) {
        setGoldPage((p) => (p + 1) % goldTotalPages);
      }
      if (redTotalPages > 1) {
        setRedPage((p) => (p + 1) % redTotalPages);
      }
    }, PAGE_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [goldTotalPages, redTotalPages]);

  // Rotate senior-marketing encouragement prompts along bottom ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPromptIndex((idx) => (idx + 1) % MARKETING_PROMPTS.length);
    }, PROMPT_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const visibleGoldMembers = useMemo(() => {
    const start = goldPage * GOLD_PAGE_SIZE;
    return board.goldMembers.slice(start, start + GOLD_PAGE_SIZE);
  }, [board.goldMembers, goldPage]);

  const visibleRedMembers = useMemo(() => {
    const start = redPage * RED_PAGE_SIZE;
    return board.redMembers.slice(start, start + RED_PAGE_SIZE);
  }, [board.redMembers, redPage]);

  const daysLeft = useMemo(
    () => computeDaysToEvent(settings.eventDateIso || EVENT_TARGET_ISO),
    [settings.eventDateIso]
  );

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleDemoCelebration = () => {
    const sampleName =
      board.goldMembers[0]?.memberName ||
      board.redMembers[0]?.memberName ||
      'Samuel & Grace';
    showToast({
      id: `demo-${Date.now()}`,
      tier: 'gold',
      headline: `GOING GOLD! ${sampleName} just invited 2 Christmas guests!`,
      subline: 'Scan the QR on the left to add 1 friend and turn GOLD live on this screen 👑',
    });
  };

  return (
    <section className="tv-board" aria-label="Fellowship Hall Christmas Live Reservation Board">
      {/* Subtle festive bokeh ambience */}
      <div className="tv-board__glow tv-board__glow--gold" aria-hidden="true" />
      <div className="tv-board__glow tv-board__glow--crimson" aria-hidden="true" />

      {/* Live Celebration Toast Overlay */}
      {toast && (
        <div
          className={`tv-toast tv-toast--${toast.tier}`}
          role="status"
          aria-live="polite"
        >
          <span className="tv-toast__icon" aria-hidden="true">
            {toast.tier === 'gold' ? <CrownIcon size={26} /> : <SparkleIcon size={24} />}
          </span>
          <div className="tv-toast__copy">
            <strong>{toast.headline}</strong>
            <span>{toast.subline}</span>
          </div>
        </div>
      )}

      {/* TOP BROADCAST HEADER */}
      <header className="tv-header">
        <div className="tv-header__brand">
          <span className="tv-header__crest" aria-hidden="true">
            <CrownIcon size={26} />
          </span>
          <div className="tv-header__titles">
            <div className="tv-header__eyebrow">
              <span>{settings.churchName || 'CCCJB Bilingual'}</span>
              <span aria-hidden="true">·</span>
              <span>Christmas Celebration</span>
            </div>
            <h1 className="tv-header__h1">Jesus, the King of Glory</h1>
          </div>
        </div>

        <div className="tv-header__meta">
          <div className="tv-event-pill">
            <strong>Thu, 24 Dec · 7:30 PM</strong>
            <span>Menara Zurich, Level 8 · Auditorium 3</span>
          </div>

          {daysLeft > 0 && (
            <div className="tv-countdown-pill" aria-label={`${daysLeft} days to go`}>
              <strong>{daysLeft}</strong>
              <span>{daysLeft === 1 ? 'Day to Go' : 'Days to Go'}</span>
            </div>
          )}

          <div className="tv-live-pill" aria-label="Live updating board">
            <span className="tv-live-pill__dot" aria-hidden="true" />
            <span>LIVE</span>
          </div>

          {/* Discreet TV staff controls */}
          <div className="tv-controls no-print">
            <button
              type="button"
              className="tv-ctrl-btn"
              onClick={handleDemoCelebration}
              title="Preview live Gold celebration banner"
            >
              <SparkleIcon size={14} />
              <span>Demo</span>
            </button>
            <button
              type="button"
              className="tv-ctrl-btn"
              onClick={() => setSoundMuted(toggleSoundMuted())}
              aria-label={soundMuted ? 'Enable celebration chime' : 'Mute celebration chime'}
              title={soundMuted ? 'Sound muted (recommended for TV)' : 'Celebration chime on'}
            >
              {soundMuted ? <VolumeOffIcon size={15} /> : <VolumeOnIcon size={15} />}
            </button>
            <button
              type="button"
              className="tv-ctrl-btn"
              onClick={handleToggleFullscreen}
              title="Toggle fullscreen TV display"
            >
              <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
            </button>
            {onOpenReserve && (
              <button
                type="button"
                className="tv-ctrl-btn"
                onClick={onOpenReserve}
                title="Open /reserve form"
              >
                <span>/reserve</span>
              </button>
            )}
            <button
              type="button"
              className="tv-ctrl-btn"
              onClick={onOpenAdmin}
              title="Open staff admin console"
            >
              <span>Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN 16:9 TV STAGE */}
      <div className="tv-stage">
        {/* LEFT COLUMN: SCOREBOARD + HERO QR TO /RESERVE */}
        <aside className="tv-left-col">
          {/* Live Scoreboard */}
          <div className="tv-scoreboard" aria-label="Live Christmas reservation totals">
            <div className="tv-kpi tv-kpi--hero">
              <div className="tv-kpi__label">Total Seats Reserved</div>
              <div className="tv-kpi__value tv-kpi__value--hero">
                {board.totalSeatsReserved}
              </div>
              <div className="tv-kpi__sub">
                Church Family + Invited &amp; New Guests
              </div>
            </div>

            <div className="tv-kpi-row">
              <div className="tv-kpi tv-kpi--crimson">
                <div className="tv-kpi__label">Church Family</div>
                <div className="tv-kpi__value">{board.churchMemberSeats}</div>
                <div className="tv-kpi__sub">
                  {board.churchMemberCount}{' '}
                  {board.churchMemberCount === 1 ? 'household' : 'households'}
                </div>
              </div>

              <div className="tv-kpi tv-kpi--gold">
                <div className="tv-kpi__label">Invited &amp; New Guests</div>
                <div className="tv-kpi__value tv-kpi__value--gold">
                  {board.totalGuestsCount}
                </div>
                <div className="tv-kpi__sub">
                  {board.goldMembers.length}{' '}
                  {board.goldMembers.length === 1 ? 'Gold champion' : 'Gold champions'}
                </div>
              </div>
            </div>
          </div>

          {/* Hero Scannable QR Card -> /reserve */}
          <div className="tv-qr-card">
            <div className="tv-qr-card__badge">
              <CrownIcon size={15} />
              <span>SCAN TO RESERVE &amp; INVITE</span>
            </div>

            <div className="tv-qr-card__frame">
              <TvReserveQrSvg url={RESERVE_PUBLIC_URL} />
            </div>

            <div className="tv-qr-card__url">{RESERVE_DISPLAY_URL}</div>

            <ul className="tv-qr-hooks" aria-label="Quick reservation benefits">
              <li>
                <span className="tv-qr-hooks__icon" aria-hidden="true">⚡</span>
                <span>
                  <strong>Revival Conference?</strong> Type phone — auto-fills in 10s!
                </span>
              </li>
              <li>
                <span className="tv-qr-hooks__icon" aria-hidden="true">👑</span>
                <span>
                  <strong>Invite 1 friend</strong> → turn <strong>GOLD</strong> live on screen!
                </span>
              </li>
              <li>
                <span className="tv-qr-hooks__icon" aria-hidden="true">🌐</span>
                <span>
                  Available in <strong>English &amp; தமிழ்</strong>
                </span>
              </li>
            </ul>
          </div>
        </aside>

        {/* RIGHT COLUMN: GOLD WALL (TOP) + RED WALL (BOTTOM) */}
        <div className="tv-walls-col">
          {/* GOLD PANEL — Church Members Who Invited Guests */}
          <section
            className="tv-panel tv-panel--gold"
            aria-label="Gold Wall — Church members bringing invited guests"
          >
            <div className="tv-panel__head">
              <div className="tv-panel__title-group">
                <span className="tv-panel__emblem tv-panel__emblem--gold" aria-hidden="true">
                  <CrownIcon size={22} />
                </span>
                <div>
                  <h2 className="tv-panel__title tv-panel__title--gold">
                    GOLD WALL · Bringing Invited Guests
                  </h2>
                  <p className="tv-panel__subtitle">
                    Celebrating every church member inviting friends &amp; loved ones to meet Jesus!
                  </p>
                </div>
              </div>

              <div className="tv-panel__badges">
                <span className="tv-count-pill tv-count-pill--gold">
                  {board.goldMembers.length}{' '}
                  {board.goldMembers.length === 1 ? 'Champion' : 'Champions'} ·{' '}
                  {board.invitedGuestSeats}{' '}
                  {board.invitedGuestSeats === 1 ? 'Guest' : 'Guests'}
                </span>
                {goldTotalPages > 1 && (
                  <span className="tv-page-pill" aria-label={`Page ${goldPage + 1} of ${goldTotalPages}`}>
                    {goldPage + 1} / {goldTotalPages}
                  </span>
                )}
              </div>
            </div>

            {visibleGoldMembers.length === 0 ? (
              <div className="tv-empty tv-empty--gold">
                <CrownIcon size={34} />
                <div>
                  <strong>Who will be our FIRST Gold Champion?</strong>
                  <p>
                    Scan the QR code on the left, reserve your seats, and add just 1 friend to
                    claim the #1 Gold spot live on this screen!
                  </p>
                </div>
              </div>
            ) : (
              <div className="tv-grid tv-grid--gold">
                {visibleGoldMembers.map((member, idx) => {
                  const globalRank = goldPage * GOLD_PAGE_SIZE + idx + 1;
                  const isTopThree = globalRank <= 3;
                  return (
                    <article
                      key={member.key}
                      className={`tv-member-card tv-member-card--gold${
                        isTopThree ? ' tv-member-card--top' : ''
                      }`}
                    >
                      <div className="tv-member-card__main">
                        <span className="tv-member-card__badge-icon" aria-hidden="true">
                          {isTopThree ? '👑' : '✨'}
                        </span>
                        <div className="tv-member-card__text">
                          <strong className="tv-member-card__name">{member.memberName}</strong>
                          {member.familySeats > 0 && (
                            <span className="tv-member-card__sub">
                              Family: {member.familySeats}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="tv-guest-pill">
                        +{member.invitedGuestSeats}{' '}
                        {member.invitedGuestSeats === 1 ? 'Guest' : 'Guests'}
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* RED / CRIMSON PANEL — Church Members Reserved (0 Invited Guests Yet) */}
          <section
            className="tv-panel tv-panel--red"
            aria-label="Red Wall — Church members with reserved seats ready to invite a guest"
          >
            <div className="tv-panel__head">
              <div className="tv-panel__title-group">
                <span className="tv-panel__emblem tv-panel__emblem--red" aria-hidden="true">
                  🎄
                </span>
                <div>
                  <h2 className="tv-panel__title tv-panel__title--red">
                    SEATS RESERVED · Invite 1 Friend to Go GOLD!
                  </h2>
                  <p className="tv-panel__subtitle">
                    Thank you for reserving! Scan the QR again anytime to add 1 guest &amp; move up to GOLD ↑
                  </p>
                </div>
              </div>

              <div className="tv-panel__badges">
                <span className="tv-upgrade-pill">↑ Add 1 Guest → Turn GOLD!</span>
                <span className="tv-count-pill tv-count-pill--red">
                  {board.redMembers.length}{' '}
                  {board.redMembers.length === 1 ? 'Family' : 'Families'}
                </span>
                {redTotalPages > 1 && (
                  <span className="tv-page-pill" aria-label={`Page ${redPage + 1} of ${redTotalPages}`}>
                    {redPage + 1} / {redTotalPages}
                  </span>
                )}
              </div>
            </div>

            {visibleRedMembers.length === 0 ? (
              <div className="tv-empty tv-empty--red">
                <strong>
                  {board.goldMembers.length > 0
                    ? '🎉 Incredible! Every registered church family has already gone GOLD!'
                    : 'Scan the QR code to reserve your family seats & appear live on the board!'}
                </strong>
              </div>
            ) : (
              <div className="tv-grid tv-grid--red">
                {visibleRedMembers.map((member) => (
                  <article key={member.key} className="tv-member-card tv-member-card--red">
                    <div className="tv-member-card__main">
                      <span className="tv-red-dot" aria-hidden="true" />
                      <strong className="tv-member-card__name">{member.memberName}</strong>
                    </div>
                    <span className="tv-seat-pill">
                      {member.familySeats} {member.familySeats === 1 ? 'seat' : 'seats'}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* BOTTOM MARKETING PROMPT & DIRECT WELCOMED GUESTS STRIP */}
      <footer className="tv-footer">
        <div className="tv-prompt-bar" key={promptIndex}>
          <span className="tv-prompt-bar__tag">✨ INVITE ONE</span>
          <span className="tv-prompt-bar__text">{MARKETING_PROMPTS[promptIndex]}</span>
        </div>

        {board.directGuests.length > 0 && (
          <div className="tv-welcomed-strip" aria-label="New guests joining our celebration">
            <span className="tv-welcomed-strip__label">New Guests Joining:</span>
            <div className="tv-welcomed-strip__chips">
              {board.directGuests.slice(0, 6).map((g) => (
                <span key={g.id} className="tv-welcomed-chip">
                  <span>{g.name}</span>
                  {g.seats > 1 && <small>+{g.seats}</small>}
                </span>
              ))}
            </div>
          </div>
        )}
      </footer>
    </section>
  );
}
