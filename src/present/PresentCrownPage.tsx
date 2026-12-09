import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type {
  CrownFeedItem,
  CrownStatusResponse,
  EventSettings,
  TvBoardData,
} from '../types.ts';
import { fetchCrownStatus } from '../lib/api.ts';
import { isSoundMuted, playArcadeTone } from '../lib/sound.ts';
import { SparkleIcon } from '../components/Icons.tsx';

const RESERVE_PUBLIC_URL = 'https://christmas.thisiscccbilingual.com/reserve';
const RESERVE_DISPLAY_URL = 'christmas.thisiscccbilingual.com/reserve';
const EVENT_TARGET_ISO = '2026-12-24T19:30:00+08:00';

const BOARD_PAGE_SIZE_DESKTOP = 24;
const BOARD_PAGE_SIZE_COMPACT = 16;
const PAGE_ROTATE_MS = 9500;
const PROMPT_ROTATE_MS = 8000;

const ENCOURAGEMENT_PROMPTS = [
  "One heartfelt invite can brighten someone's Christmas — who can you bring?",
  'Christmas joy grows when shared — invite a friend or neighbor with you!',
  'A simple "come sit with me" could be the blessing someone is hoping for.',
  'Every extra seat is a warm welcome waiting — invite someone you care about!',
  "Bring one friend along to celebrate the love, hope, and joy of Jesus!",
  'Someone in your life is waiting for a warm invite — reach out today!',
] as const;

// Deterministic magical snowflakes & golden stardust (zero render jitter, GPU-composited)
const MAGIC_SNOWFLAKES = [
  { left: 3, size: 12, dur: 15, delay: -2, opacity: 0.48, kind: 'flake' },
  { left: 8, size: 7, dur: 19, delay: -9, opacity: 0.36, kind: 'dot' },
  { left: 13, size: 14, dur: 17, delay: -5, opacity: 0.52, kind: 'star' },
  { left: 19, size: 9, dur: 22, delay: -14, opacity: 0.32, kind: 'dot' },
  { left: 24, size: 13, dur: 16, delay: -7, opacity: 0.44, kind: 'flake' },
  { left: 31, size: 8, dur: 20, delay: -11, opacity: 0.38, kind: 'star' },
  { left: 36, size: 15, dur: 18, delay: -3, opacity: 0.5, kind: 'flake' },
  { left: 42, size: 7, dur: 23, delay: -16, opacity: 0.3, kind: 'dot' },
  { left: 48, size: 11, dur: 16, delay: -8, opacity: 0.45, kind: 'star' },
  { left: 53, size: 14, dur: 21, delay: -12, opacity: 0.42, kind: 'flake' },
  { left: 59, size: 8, dur: 17, delay: -4, opacity: 0.36, kind: 'dot' },
  { left: 64, size: 13, dur: 19, delay: -10, opacity: 0.5, kind: 'star' },
  { left: 70, size: 10, dur: 22, delay: -15, opacity: 0.35, kind: 'flake' },
  { left: 75, size: 15, dur: 15, delay: -6, opacity: 0.48, kind: 'flake' },
  { left: 81, size: 8, dur: 20, delay: -13, opacity: 0.38, kind: 'dot' },
  { left: 86, size: 12, dur: 18, delay: -1, opacity: 0.52, kind: 'star' },
  { left: 91, size: 14, dur: 21, delay: -9, opacity: 0.44, kind: 'flake' },
  { left: 96, size: 9, dur: 16, delay: -5, opacity: 0.4, kind: 'dot' },
] as const;

const MAGIC_STARDUST = [
  { left: 6, top: 18, size: 10, delay: 0.2, dur: 3.4 },
  { left: 28, top: 12, size: 12, delay: 1.1, dur: 4.1 },
  { left: 46, top: 24, size: 8, delay: 2.3, dur: 3.7 },
  { left: 62, top: 14, size: 13, delay: 0.7, dur: 4.4 },
  { left: 84, top: 22, size: 11, delay: 1.8, dur: 3.6 },
  { left: 94, top: 44, size: 9, delay: 2.6, dur: 4.0 },
  { left: 16, top: 62, size: 10, delay: 1.4, dur: 3.9 },
  { left: 54, top: 76, size: 12, delay: 0.5, dur: 4.3 },
  { left: 78, top: 82, size: 10, delay: 2.1, dur: 3.5 },
  { left: 37, top: 86, size: 11, delay: 1.0, dur: 4.2 },
] as const;

const FAIRY_BULBS = Array.from({ length: 24 }, (_, idx) => {
  const palette = ['gold', 'warm', 'ruby', 'gold', 'emerald', 'warm'] as const;
  return {
    id: idx,
    tone: palette[idx % palette.length],
    delay: (idx % 6) * 0.45,
  };
});

interface PresentCrownPageProps {
  settings: EventSettings;
  onOpenReserve?: () => void;
  onOpenRegister: () => void;
  onOpenAdmin: () => void;
}

interface CelebrationToast {
  id: string;
  tier: 'invited' | 'family' | 'guest';
  headline: string;
  subline: string;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLiveNow: boolean;
}

interface UnifiedWallEntry {
  key: string;
  memberName: string;
  familySeats: number;
  invitedGuestSeats: number;
  hasGuests: boolean;
}

/** Exact poster QR design (Error Correction H, rounded crimson modules & Manger + Crown center medallion). */
function PosterStyleQrSvg({ url }: { url: string }) {
  const qrData = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const isDark = (r: number, c: number) => Boolean(data[r * size + c]);
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

    const center = (size - 1) / 2;
    const clearRadius = size * 0.175;
    const inCenterMedallion = (r: number, c: number) =>
      Math.hypot(r - center, c - center) <= clearRadius;

    const dots: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDark(r, c) || inFinder(r, c) || inCenterMedallion(r, c)) continue;
        dots.push({ x: c, y: r });
      }
    }
    return { size, dots };
  }, [url]);

  const quiet = 2.4;
  const total = qrData.size + quiet * 2;
  const finders: Array<[number, number]> = [
    [0, 0],
    [qrData.size - 7, 0],
    [0, qrData.size - 7],
  ];
  const mid = total / 2;
  const medallionR = qrData.size * 0.185;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="tv-qr-svg"
      role="img"
      aria-label={`QR code linking to ${url}`}
    >
      <rect x={0} y={0} width={total} height={total} rx={1.6} fill="#ffffff" />

      <g transform={`translate(${quiet}, ${quiet})`}>
        {finders.map(([fx, fy], idx) => (
          <g key={idx} transform={`translate(${fx}, ${fy})`}>
            <rect
              x={0.45}
              y={0.45}
              width={6.1}
              height={6.1}
              rx={1.5}
              fill="none"
              stroke="#7f1318"
              strokeWidth={0.92}
            />
            <rect x={1.95} y={1.95} width={3.1} height={3.1} rx={0.85} fill="#7f1318" />
          </g>
        ))}

        {qrData.dots.map((d, i) => (
          <rect
            key={i}
            x={d.x + 0.08}
            y={d.y + 0.08}
            width={0.84}
            height={0.84}
            rx={0.22}
            fill="#85151b"
          />
        ))}
      </g>

      {/* Center Circular Medallion with Manger & 24k Gold Crown (exact A4 poster emblem) */}
      <circle cx={mid} cy={mid} r={medallionR} fill="#ffffff" />
      <g
        transform={`translate(${mid - medallionR * 0.68}, ${mid - medallionR * 0.54}) scale(${
          (medallionR * 1.36) / 120
        })`}
      >
        <g fill="#f0b443">
          <path d="M38 30 L34 8 L48 20 L60 4 L72 20 L86 8 L82 30 Z" />
          <circle cx="34" cy="7" r="3.4" />
          <circle cx="60" cy="3.5" r="3.4" />
          <circle cx="86" cy="7" r="3.4" />
          <rect x="37" y="29" width="46" height="5.5" rx="1.8" />
        </g>
        <path
          fill="#d99728"
          d="M18 46 L24 36 L28 44 L34 33 L40 43 L46 34 L52 43 L58 33 L64 43 L70 34 L76 43 L82 33 L88 44 L94 36 L100 46 Z"
        />
        <g fill="#8a1014">
          <path d="M14 45 H106 L96 66 H24 Z" />
          <path d="M30 64 L44 64 L30 90 L20 90 Z" />
          <path d="M76 64 L90 64 L100 90 L90 90 Z" />
        </g>
      </g>
    </svg>
  );
}

function PosterStarburst({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g stroke="#135836" strokeWidth="4.4" strokeLinecap="round">
        <line x1="24" y1="6" x2="24" y2="42" />
        <line x1="6" y1="24" x2="42" y2="24" />
        <line x1="11.5" y1="11.5" x2="36.5" y2="36.5" />
        <line x1="36.5" y1="11.5" x2="11.5" y2="36.5" />
      </g>
    </svg>
  );
}

/** Delicate festive holly & gold-berry sprig framing the poster QR & headers. */
function HollySprig({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 64 42" className={className} aria-hidden="true">
      <path
        d="M32 22 C24 12, 11 10, 4 16 C9 21, 9 27, 4 32 C13 33, 23 30, 32 22 Z"
        fill="#15803d"
        stroke="#052e16"
        strokeWidth="1.4"
      />
      <path
        d="M32 22 C40 12, 53 10, 60 16 C55 21, 55 27, 60 32 C51 33, 41 30, 32 22 Z"
        fill="#166534"
        stroke="#052e16"
        strokeWidth="1.4"
      />
      <path d="M12 22 L28 22 M36 22 L52 22" stroke="#86efac" strokeWidth="1.2" opacity="0.65" />
      <circle cx="32" cy="18" r="4.5" fill="#dc2626" stroke="#fef08a" strokeWidth="1" />
      <circle cx="27.5" cy="24.5" r="4.2" fill="#b91c1c" stroke="#fef08a" strokeWidth="1" />
      <circle cx="36.5" cy="24.5" r="4.2" fill="#ef4444" stroke="#fef08a" strokeWidth="1" />
      <circle cx="31" cy="16.8" r="1.2" fill="#fffbeb" opacity="0.85" />
    </svg>
  );
}

/** Graceful scalloped Christmas fairy-light garland across the top edge of the TV. */
function FestiveFairyGarland() {
  return (
    <div className="tv-garland" aria-hidden="true">
      <svg className="tv-garland__wire" viewBox="0 0 1200 32" preserveAspectRatio="none">
        <path
          d="M0 4 Q 150 26 300 6 T 600 6 T 900 6 T 1200 4"
          fill="none"
          stroke="rgba(253, 224, 71, 0.34)"
          strokeWidth="1.8"
        />
      </svg>
      <div className="tv-garland__bulbs">
        {FAIRY_BULBS.map((b) => (
          <span
            key={b.id}
            className={`tv-bulb tv-bulb--${b.tone}`}
            style={{ animationDelay: `${b.delay}s` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Magical falling snow & softly twinkling golden stardust behind the TV board. */
function ChristmasMagicLayer() {
  return (
    <div className="tv-magic-layer" aria-hidden="true">
      {/* Radiant Northern Christmas Star aurora */}
      <div className="tv-magic-aurora" />

      {/* Gently falling translucent snowflakes */}
      {MAGIC_SNOWFLAKES.map((f, i) => (
        <span
          key={`snow-${i}`}
          className={`tv-snow tv-snow--${f.kind}`}
          style={{
            left: `${f.left}%`,
            fontSize: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          {f.kind === 'flake' ? '❄' : f.kind === 'star' ? '✦' : '•'}
        </span>
      ))}

      {/* Twinkling golden stardust glints */}
      {MAGIC_STARDUST.map((s, i) => (
        <span
          key={`spark-${i}`}
          className="tv-stardust"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

function computeCountdown(iso: string): CountdownParts {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isLiveNow: false };
  }
  const diffMs = target - Date.now();
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isLiveNow: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, isLiveNow: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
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
      headline: `Welcome, ${item.soulName}!`,
      subline: `Just reserved ${seatsLabel} for our Christmas Celebration`,
    };
  }
  if (isSelfReservation) {
    return {
      id: item.id,
      tier: 'family',
      headline: `Welcome, ${item.soulName}!`,
      subline: `${seatsLabel} reserved — so glad to celebrate Christmas together!`,
    };
  }
  return {
    id: item.id,
    tier: 'invited',
    headline: `Thank you, ${item.memberName}!`,
    subline: `Welcoming ${item.soulName} (+${item.memberCount} ${
      item.memberCount === 1 ? 'guest' : 'guests'
    }) to celebrate Jesus with us!`,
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

export function PresentCrownPage({ settings }: PresentCrownPageProps) {
  const [status, setStatus] = useState<CrownStatusResponse | null>(null);
  const [toast, setToast] = useState<CelebrationToast | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pageSize, setPageSize] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 1480
      ? BOARD_PAGE_SIZE_COMPACT
      : BOARD_PAGE_SIZE_DESKTOP
  );
  const [wallPage, setWallPage] = useState(0);
  const [promptIndex, setPromptIndex] = useState(0);
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    computeCountdown(settings.eventDateIso || EVENT_TARGET_ISO)
  );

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

  // Live 1-second countdown tick
  useEffect(() => {
    const targetIso = settings.eventDateIso || EVENT_TARGET_ISO;
    setCountdown(computeCountdown(targetIso));
    const tick = window.setInterval(() => {
      setCountdown(computeCountdown(targetIso));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [settings.eventDateIso]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onResize = () => {
      setPageSize(
        window.innerWidth <= 1480 ? BOARD_PAGE_SIZE_COMPACT : BOARD_PAGE_SIZE_DESKTOP
      );
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const board = status?.tvBoard ?? EMPTY_TV_BOARD;

  // Unified mixed wall: families bringing guests shine warmly at the top, followed seamlessly by all reserved church families
  const unifiedMembers = useMemo<UnifiedWallEntry[]>(() => {
    const withGuests: UnifiedWallEntry[] = board.goldMembers.map((m) => ({
      key: m.key,
      memberName: m.memberName,
      familySeats: m.familySeats,
      invitedGuestSeats: m.invitedGuestSeats,
      hasGuests: true,
    }));
    const familyOnly: UnifiedWallEntry[] = board.redMembers.map((m) => ({
      key: m.key,
      memberName: m.memberName,
      familySeats: m.familySeats,
      invitedGuestSeats: 0,
      hasGuests: false,
    }));
    return [...withGuests, ...familyOnly];
  }, [board.goldMembers, board.redMembers]);

  const totalPages = Math.max(1, Math.ceil(unifiedMembers.length / pageSize));

  useEffect(() => {
    setWallPage((p) => (p >= totalPages ? 0 : p));
  }, [totalPages]);

  useEffect(() => {
    if (totalPages <= 1) return;
    const timer = window.setInterval(() => {
      setWallPage((p) => (p + 1) % totalPages);
    }, PAGE_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [totalPages]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPromptIndex((idx) => (idx + 1) % ENCOURAGEMENT_PROMPTS.length);
    }, PROMPT_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const visibleMembers = useMemo(() => {
    const start = wallPage * pageSize;
    return unifiedMembers.slice(start, start + pageSize);
  }, [unifiedMembers, wallPage, pageSize]);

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

  const invitingFamiliesCount = board.goldMembers.length;

  return (
    <section className="tv-board" aria-label="Fellowship Hall Christmas Live Reservation Board">
      {/* Magical Christmas atmosphere: aurora, falling snow, twinkling stardust & top fairy lights */}
      <ChristmasMagicLayer />
      <FestiveFairyGarland />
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
            <img src="/favicon.svg" alt="" width="34" height="34" />
          </span>
          <div className="tv-toast__copy">
            <strong>{toast.headline}</strong>
            <span>{toast.subline}</span>
          </div>
        </div>
      )}

      {/* TOP BROADCAST HEADER: Church Logo + Title + Live Ticking Countdown */}
      <header className="tv-header" onDoubleClick={handleToggleFullscreen}>
        <div className="tv-header__brand">
          <span className="tv-header__logo-wrap">
            <span className="tv-header__halo" aria-hidden="true" />
            <img
              src="/favicon.svg"
              alt=""
              className="tv-header__logo"
              width="52"
              height="52"
            />
          </span>
          <h1 className="tv-header__h1">Jesus, the King of Glory</h1>
        </div>

        <div className="tv-header__right">
          {countdown.isLiveNow ? (
            <div className="tv-countdown-live">
              <SparkleIcon size={18} />
              <span>Celebrating Today!</span>
            </div>
          ) : (
            <div
              className="tv-countdown"
              aria-label={`Countdown: ${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, ${countdown.seconds} seconds`}
            >
              <span className="tv-countdown__caption">Countdown</span>
              <div className="tv-countdown__units">
                <div className="tv-countdown__unit">
                  <strong>{countdown.days}</strong>
                  <span>Days</span>
                </div>
                <span className="tv-countdown__sep" aria-hidden="true">:</span>
                <div className="tv-countdown__unit">
                  <strong>{pad2(countdown.hours)}</strong>
                  <span>Hrs</span>
                </div>
                <span className="tv-countdown__sep" aria-hidden="true">:</span>
                <div className="tv-countdown__unit">
                  <strong>{pad2(countdown.minutes)}</strong>
                  <span>Min</span>
                </div>
                <span className="tv-countdown__sep" aria-hidden="true">:</span>
                <div className="tv-countdown__unit tv-countdown__unit--sec">
                  <strong>{pad2(countdown.seconds)}</strong>
                  <span>Sec</span>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="tv-fs-icon-btn no-print"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen TV mode'}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {isFullscreen ? (
                <>
                  <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                  <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                </>
              ) : (
                <>
                  <path d="M3 8V5a2 2 0 0 1 2-2h3" />
                  <path d="M16 3h3a2 2 0 0 1 2 2v3" />
                  <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
                  <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
                </>
              )}
            </svg>
          </button>
        </div>
      </header>

      {/* MAIN 16:9 TV STAGE */}
      <div className="tv-stage">
        {/* LEFT COLUMN: SCOREBOARD + POSTER-STYLE QR CARD */}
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
                  {board.churchMemberCount === 1 ? 'family' : 'families'}
                </div>
              </div>

              <div className="tv-kpi tv-kpi--warm">
                <div className="tv-kpi__label">Invited &amp; New Guests</div>
                <div className="tv-kpi__value tv-kpi__value--warm">
                  {board.totalGuestsCount}
                </div>
                <div className="tv-kpi__sub">
                  {invitingFamiliesCount}{' '}
                  {invitingFamiliesCount === 1
                    ? 'family bringing guests'
                    : 'families bringing guests'}
                </div>
              </div>
            </div>
          </div>

          {/* Poster-Styled Scannable QR Card -> /reserve */}
          <div className="tv-poster-qr">
            <HollySprig className="tv-poster-holly" />
            <div className="tv-poster-qr__inner">
              <PosterStarburst className="tv-poster-star tv-poster-star--tl" />
              <PosterStarburst className="tv-poster-star tv-poster-star--tr" />
              <PosterStarburst className="tv-poster-star tv-poster-star--bl" />
              <PosterStarburst className="tv-poster-star tv-poster-star--br" />

              <div className="tv-poster-qr__heading">
                <span className="tv-poster-qr__script">Reserve Seats</span>
                <span className="tv-poster-qr__pill">SCAN FOR FAMILY &amp; FRIENDS</span>
              </div>

              <div className="tv-poster-qr__frame">
                <PosterStyleQrSvg url={RESERVE_PUBLIC_URL} />
              </div>

              <div className="tv-poster-qr__footer">
                <div className="tv-poster-qr__url">{RESERVE_DISPLAY_URL}</div>
                <p className="tv-poster-qr__tagline">
                  Reserve seats for your family &amp; invite someone special · English &amp; தமிழ்
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: SINGLE UNIFIED BOARD (Guests-inviting families highlighted on top, mixed warmly together) */}
        <section
          className="tv-panel tv-panel--unified"
          aria-label="Church family and invited guests live board"
        >
          <div className="tv-panel__head">
            <div className="tv-panel__title-group">
              <img
                src="/favicon.svg"
                alt=""
                className="tv-panel__logo"
                width="42"
                height="42"
              />
              <div>
                <h2 className="tv-panel__title">Celebrating Together · Seat Board</h2>
                <p className="tv-panel__subtitle">
                  Every church family and every invited friend makes this Christmas unforgettable!
                </p>
              </div>
            </div>

            <div className="tv-panel__badges">
              <span className="tv-count-pill tv-count-pill--warm">
                {board.churchMemberCount}{' '}
                {board.churchMemberCount === 1 ? 'Family' : 'Families'}
              </span>
              <span className="tv-count-pill tv-count-pill--accent">
                +{board.invitedGuestSeats}{' '}
                {board.invitedGuestSeats === 1 ? 'Invited Guest' : 'Invited Guests'}
              </span>
              {totalPages > 1 && (
                <span
                  className="tv-page-pill"
                  aria-label={`Page ${wallPage + 1} of ${totalPages}`}
                >
                  {wallPage + 1} / {totalPages}
                </span>
              )}
            </div>
          </div>

          {visibleMembers.length === 0 ? (
            <div className="tv-empty">
              <img src="/favicon.svg" alt="" width="48" height="48" />
              <div>
                <strong>Be the first family on our Christmas Seat Board!</strong>
                <p>
                  Scan the QR code on the left to reserve seats for your family and any friends
                  you’d love to bring along.
                </p>
              </div>
            </div>
          ) : (
            <div className="tv-grid tv-grid--unified">
              {visibleMembers.map((member) => (
                <article
                  key={member.key}
                  className={`tv-member-card ${
                    member.hasGuests ? 'tv-member-card--gold' : 'tv-member-card--red'
                  }`}
                >
                  <div className="tv-member-card__main">
                    <span
                      className={
                        member.hasGuests ? 'tv-member-card__dot--warm' : 'tv-red-dot'
                      }
                      aria-hidden="true"
                    />
                    <div className="tv-member-card__text">
                      <strong className="tv-member-card__name">{member.memberName}</strong>
                      <span className="tv-member-card__sub">
                        {member.hasGuests
                          ? member.familySeats > 0
                            ? `Family: ${member.familySeats}`
                            : 'Bringing guests'
                          : 'Church Family'}
                      </span>
                    </div>
                  </div>

                  {member.hasGuests ? (
                    <span className="tv-guest-pill">
                      +{member.invitedGuestSeats}{' '}
                      {member.invitedGuestSeats === 1 ? 'Guest' : 'Guests'}
                    </span>
                  ) : (
                    <span className="tv-seat-pill">
                      Family: {member.familySeats}
                    </span>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* BOTTOM ENCOURAGEMENT BANNER & WELCOMED NEW GUESTS STRIP */}
      <footer className="tv-footer">
        <div className="tv-prompt-bar" key={promptIndex}>
          <span className="tv-prompt-bar__tag">INVITE ONE</span>
          <span className="tv-prompt-bar__text">{ENCOURAGEMENT_PROMPTS[promptIndex]}</span>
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
