import { useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { KING_OF_GLORY_INVITE } from '../invite/kingOfGloryInvite.ts';
import { SINGAPORE_INVITE, SG_VENUE_ADDRESS_LABEL } from '../invite/singaporeInvite.ts';
import { DownloadIcon, QrBoardIcon } from '../components/Icons.tsx';

const BASE_PUBLIC_URL = 'https://christmas.thisiscccbilingual.com';

export type PosterPresetId = 'arcade' | 'register' | 'reserve' | 'sg-arcade' | 'sg-register';

interface PosterPreset {
  id: PosterPresetId;
  campus: 'jb' | 'sg';
  theme?: 'red' | 'green';
  tabLabel: string;
  url: string;
  displayUrl: string;
  titleLine1: string;
  titleLine2: string;
  scanBadge: string;
  tagline: string;
  steps: readonly [string, string, string];
  pngHref?: string;
  pngFileName?: string;
}

const POSTER_PRESETS: readonly PosterPreset[] = [
  {
    id: 'arcade',
    campus: 'jb',
    tabLabel: 'JB Arcade (/)',
    url: `${BASE_PUBLIC_URL}/`,
    displayUrl: 'christmas.thisiscccbilingual.com',
    titleLine1: 'Christmas',
    titleLine2: 'Arcade',
    scanBadge: 'SCAN TO PLAY',
    tagline: 'Join the fun, play to win, and unwrap a special surprise!',
    steps: ['1. Scan QR', '2. Play Mini-Games', '3. Win & Claim Gift'],
  },
  {
    id: 'register',
    campus: 'jb',
    tabLabel: 'JB Sign-Up (/register)',
    url: `${BASE_PUBLIC_URL}/register`,
    displayUrl: 'christmas.thisiscccbilingual.com/register',
    titleLine1: 'Christmas',
    titleLine2: 'Celebration',
    scanBadge: 'SCAN TO RSVP',
    tagline: 'Save your free seats and get 3D driving & parking directions!',
    steps: ['1. Scan QR', '2. Save Your Seats', '3. Get Route Guide'],
  },
  {
    id: 'reserve',
    campus: 'jb',
    tabLabel: 'JB Members (/reserve)',
    url: `${BASE_PUBLIC_URL}/reserve`,
    displayUrl: 'christmas.thisiscccbilingual.com/reserve',
    titleLine1: 'Family &',
    titleLine2: 'Friends',
    scanBadge: 'MEMBER RESERVE',
    tagline: 'Reserve seats for your family & the friends you’re bringing!',
    steps: ['1. Scan QR', '2. Confirm Family', '3. Add Your Guests'],
  },
  {
    id: 'sg-arcade',
    campus: 'sg',
    theme: 'green',
    tabLabel: 'SG Arcade (/sggame)',
    url: `${BASE_PUBLIC_URL}/sggame`,
    displayUrl: 'christmas.thisiscccbilingual.com/sggame',
    titleLine1: 'Christmas',
    titleLine2: 'Arcade',
    scanBadge: 'SCAN TO PLAY · SG',
    tagline: 'Join the fun, play to win, and unwrap a special surprise!',
    steps: ['1. Scan QR', '2. Play Mini-Games', '3. Win & Claim Gift'],
    pngHref: '/sg-christmas-arcade-poster.png',
    pngFileName: 'sg-christmas-arcade-poster.png',
  },
  {
    id: 'sg-register',
    campus: 'sg',
    tabLabel: 'SG Sign-Up (/sgregister)',
    url: `${BASE_PUBLIC_URL}/sgregister`,
    displayUrl: 'christmas.thisiscccbilingual.com/sgregister',
    titleLine1: 'Christmas',
    titleLine2: 'Celebration',
    scanBadge: 'FREE ENTRY · SCAN TO RSVP',
    tagline: 'Come celebrate Jesus, the King of Glory with us!',
    steps: ['1. Scan QR', '2. Reserve Free Seats', '3. See You 19 Dec!'],
    pngHref: '/sg-christmas-register-poster.png',
    pngFileName: 'sg-christmas-register-poster.png',
  },
];

/** Builds a razor-sharp vector QR matrix with rounded festive modules and clean finder eyes. */
function StylizedQrSvg({ url, theme = 'red' }: { url: string; theme?: 'red' | 'green' }) {
  const isGreen = theme === 'green';
  const finderColor = isGreen ? '#0c4b2c' : '#7f1318';
  const moduleColor = isGreen ? '#125936' : '#85151b';
  const mangerColor = isGreen ? '#0e5231' : '#8a1014';
  const qrData = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const isDark = (r: number, c: number) => Boolean(data[r * size + c]);

    // Identify the 3 standard 7x7 finder patterns (drawn crisply with rounded corners)
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

    // Clear a centered circular medallion (~19% diameter — safely inside 30% H error correction!)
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
      className="a4-qr-svg"
      role="img"
      aria-label={`QR code linking to ${url}`}
    >
      <rect x={0} y={0} width={total} height={total} rx={1.6} fill="#ffffff" />

      <g transform={`translate(${quiet}, ${quiet})`}>
        {/* Crisp rounded finder eyes matching the festive red stamp aesthetic */}
        {finders.map(([fx, fy], idx) => (
          <g key={idx} transform={`translate(${fx}, ${fy})`}>
            <rect
              x={0.45}
              y={0.45}
              width={6.1}
              height={6.1}
              rx={1.5}
              fill="none"
              stroke={finderColor}
              strokeWidth={0.92}
            />
            <rect x={1.95} y={1.95} width={3.1} height={3.1} rx={0.85} fill={finderColor} />
          </g>
        ))}

        {/* Data modules as crisp slightly-rounded squares for maximum camera reliability */}
        {qrData.dots.map((d, i) => (
          <rect
            key={i}
            x={d.x + 0.08}
            y={d.y + 0.08}
            width={0.84}
            height={0.84}
            rx={0.22}
            fill={moduleColor}
          />
        ))}
      </g>

      {/* Center Circular Medallion with Manger & 24k Gold Crown */}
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
        <g fill={mangerColor}>
          <path d="M14 45 H106 L96 66 H24 Z" />
          <path d="M30 64 L44 64 L30 90 L20 90 Z" />
          <path d="M76 64 L90 64 L100 90 L90 90 Z" />
        </g>
      </g>
    </svg>
  );
}

/** Hand-drawn festive vector illustrations matching the uploaded Christmas Arcade reference. */
function CandyDoodle() {
  return (
    <svg viewBox="0 0 120 84" className="a4-doodle a4-doodle--candy" aria-hidden="true">
      <g fill="none" stroke="#96181e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 44 C10 34, 8 24, 18 18 C25 14, 34 24, 38 34" />
        <path d="M14 36 L34 40" />
        <path d="M18 44 C12 52, 16 62, 26 60 C32 58, 36 50, 39 44" />
        <ellipse cx="60" cy="40" rx="22" ry="18" fill="#fbf6eb" />
        <path d="M47 26 C50 38, 49 48, 45 54" />
        <path d="M58 22 C62 35, 60 47, 56 58" />
        <path d="M70 25 C73 36, 72 46, 68 55" />
        <path d="M82 35 C88 26, 98 20, 105 26 C111 32, 104 42, 94 44" />
        <path d="M83 45 C92 48, 102 58, 96 66 C90 72, 81 62, 79 52" />
        <path d="M85 40 L102 42" />
      </g>
    </svg>
  );
}

function GiftBoxDoodle() {
  return (
    <svg viewBox="0 0 110 120" className="a4-doodle a4-doodle--gift" aria-hidden="true">
      <g fill="none" stroke="#135836" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M54 30 C44 10, 26 12, 30 26 C33 34, 46 33, 54 30 Z" />
        <path d="M56 30 C66 10, 84 12, 80 26 C77 34, 64 33, 56 30 Z" />
        <path d="M50 30 L42 18" />
        <path d="M60 30 L68 18" />
        <rect x="16" y="30" width="78" height="19" rx="5" fill="#fbf6eb" />
        <rect x="21" y="49" width="68" height="58" rx="6" fill="#fbf6eb" />
        <line x1="55" y1="30" x2="55" y2="107" />
        <line x1="21" y1="74" x2="89" y2="74" />
        <path d="M22 60 H35 M76 60 H88 M22 90 H36 M74 90 H88" strokeWidth="2.2" opacity="0.65" />
      </g>
    </svg>
  );
}

function CandyCaneDoodle({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 120 175" className={`a4-doodle ${className}`} aria-hidden="true">
      <g fill="none" stroke="#96181e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M28 62 C18 32, 46 10, 74 22 C96 32, 98 62, 88 94 L68 156 C64 166, 46 160, 50 148 L67 90 C73 70, 72 48, 58 43 C47 39, 41 49, 46 60 C50 68, 32 72, 28 62 Z"
          fill="#fbf6eb"
        />
        <path d="M35 32 L50 45" />
        <path d="M58 19 L65 42" />
        <path d="M85 35 L69 50" />
        <path d="M92 58 L71 67" />
        <path d="M89 82 L67 88" />
        <path d="M82 104 L61 110" />
        <path d="M75 126 L55 132" />
        <path d="M68 146 L50 151" />
      </g>
    </svg>
  );
}

function BaubleDoodle() {
  return (
    <svg viewBox="0 0 120 140" className="a4-doodle a4-doodle--bauble" aria-hidden="true">
      <g fill="none" stroke="#96181e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="62" cy="14" r="7" />
        <rect x="49" y="21" width="26" height="14" rx="4" fill="#fbf6eb" />
        <circle cx="62" cy="82" r="46" fill="#fbf6eb" />
        <path d="M20 68 C26 76, 36 76, 42 68 C48 60, 58 60, 64 68 C70 76, 80 76, 86 68 C92 60, 100 62, 104 68" />
        <path d="M18 92 C25 101, 35 101, 42 92 C49 83, 59 83, 66 92 C73 101, 83 101, 90 92 C96 85, 102 86, 105 92" />
        <line x1="25" y1="53" x2="99" y2="53" strokeWidth="2.4" />
        <line x1="26" y1="109" x2="98" y2="109" strokeWidth="2.4" />
      </g>
    </svg>
  );
}

function ControllerDoodle() {
  return (
    <svg viewBox="0 0 120 96" className="a4-doodle a4-doodle--controller" aria-hidden="true">
      <g fill="none" stroke="#135836" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M46 28 C44 12, 22 10, 22 22 C22 30, 32 30, 34 22" />
        <path
          d="M28 40 C36 30, 84 30, 92 40 L102 68 C105 78, 94 86, 84 80 L72 68 H48 L36 80 C26 86, 15 78, 18 68 Z"
          fill="#fbf6eb"
        />
        <line x1="38" y1="47" x2="38" y2="61" />
        <line x1="31" y1="54" x2="45" y2="54" />
        <circle cx="78" cy="49" r="3" fill="#135836" />
        <circle cx="86" cy="56" r="3" fill="#135836" />
        <circle cx="71" cy="57" r="3" fill="#135836" />
      </g>
    </svg>
  );
}

function BellDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="a4-doodle a4-doodle--controller" aria-hidden="true">
      <g fill="none" stroke="#135836" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        {/* Festive Christmas Ribbon Bow */}
        <path d="M58 24 C45 10, 28 14, 34 26 C39 34, 51 30, 58 24 Z" fill="#fbf6eb" />
        <path d="M62 24 C75 10, 92 14, 86 26 C81 34, 69 30, 62 24 Z" fill="#fbf6eb" />
        <circle cx="60" cy="24" r="5" fill="#f0b443" stroke="#96181e" strokeWidth="2.4" />
        {/* Christmas Bell */}
        <path
          d="M60 28 C40 28, 32 45, 29 66 L22 78 C20 82, 23 85, 27 85 H93 C97 85, 100 82, 98 78 L91 66 C88 45, 80 28, 60 28 Z"
          fill="#fbf6eb"
        />
        <path d="M30 71 H90" stroke="#96181e" strokeWidth="2.4" />
        <circle cx="60" cy="92" r="7" fill="#f0b443" stroke="#96181e" strokeWidth="2.6" />
        {/* Sound Sparkles */}
        <path d="M14 50 C10 56, 10 64, 14 70" stroke="#96181e" strokeWidth="2.4" />
        <path d="M106 50 C110 56, 110 64, 106 70" stroke="#96181e" strokeWidth="2.4" />
      </g>
    </svg>
  );
}

function TreeDoodle() {
  return (
    <svg viewBox="0 0 110 135" className="a4-doodle a4-doodle--tree" aria-hidden="true">
      <g fill="none" stroke="#135836" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M55 10 L58 18 L66 18 L60 23 L62 30 L55 26 L48 30 L50 23 L44 18 L52 18 Z"
          fill="#f0b443"
          stroke="#96181e"
          strokeWidth="2.2"
        />
        <path d="M55 30 L32 62 H44 L24 88 H38 L16 114 H94 L72 88 H86 L66 62 H78 Z" fill="#fbf6eb" />
        <rect x="48" y="114" width="14" height="14" rx="2" fill="#fbf6eb" />
        <path d="M36 58 Q55 66 74 58" stroke="#96181e" strokeWidth="2.3" />
        <path d="M28 84 Q55 94 82 84" stroke="#96181e" strokeWidth="2.3" />
        <circle cx="48" cy="72" r="2.6" fill="#96181e" stroke="none" />
        <circle cx="66" cy="98" r="2.6" fill="#f0b443" stroke="none" />
        <circle cx="42" cy="102" r="2.6" fill="#96181e" stroke="none" />
      </g>
    </svg>
  );
}

function StarburstDoodle({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`a4-star ${className}`} aria-hidden="true">
      <g stroke="#135836" strokeWidth="4.4" strokeLinecap="round">
        <line x1="24" y1="6" x2="24" y2="42" />
        <line x1="6" y1="24" x2="42" y2="24" />
        <line x1="11" y1="11" x2="37" y2="37" />
        <line x1="37" y1="11" x2="11" y2="37" />
      </g>
    </svg>
  );
}

/** Generates a crisp SVG path for the scalloped postage-stamp cream card on an A4 canvas (2100 × 2970). */
function buildScallopStampPath(): string {
  // Card rectangle inside the candy-striped border
  const left = 138;
  const right = 1962;
  const top = 148;
  const bottom = 2822;
  const r = 42; // scallop semicircle radius
  const topCount = 9;
  const sideCount = 13;

  const hStep = (right - left) / topCount;
  const vStep = (bottom - top) / sideCount;

  const parts: string[] = [`M ${left} ${top}`];

  // Top edge (left → right)
  for (let i = 0; i < topCount; i++) {
    const segStart = left + i * hStep;
    const cx = segStart + hStep / 2;
    parts.push(`L ${cx - r} ${top}`);
    parts.push(`A ${r} ${r} 0 0 0 ${cx + r} ${top}`);
  }
  parts.push(`L ${right} ${top}`);

  // Right edge (top → bottom)
  for (let i = 0; i < sideCount; i++) {
    const segStart = top + i * vStep;
    const cy = segStart + vStep / 2;
    parts.push(`L ${right} ${cy - r}`);
    parts.push(`A ${r} ${r} 0 0 0 ${right} ${cy + r}`);
  }
  parts.push(`L ${right} ${bottom}`);

  // Bottom edge (right → left)
  for (let i = topCount - 1; i >= 0; i--) {
    const segStart = left + i * hStep;
    const cx = segStart + hStep / 2;
    parts.push(`L ${cx + r} ${bottom}`);
    parts.push(`A ${r} ${r} 0 0 0 ${cx - r} ${bottom}`);
  }
  parts.push(`L ${left} ${bottom}`);

  // Left edge (bottom → top)
  for (let i = sideCount - 1; i >= 0; i--) {
    const segStart = top + i * vStep;
    const cy = segStart + vStep / 2;
    parts.push(`L ${left} ${cy + r}`);
    parts.push(`A ${r} ${r} 0 0 0 ${left} ${cy - r}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

const SCALLOP_STAMP_PATH = buildScallopStampPath();

interface ChristmasPosterPageProps {
  initialPreset?: PosterPresetId;
  onBackHome?: () => void;
  onOpenAdmin?: () => void;
}

export function ChristmasPosterPage({
  initialPreset = 'arcade',
  onBackHome,
  onOpenAdmin,
}: ChristmasPosterPageProps) {
  const [presetId, setPresetId] = useState<PosterPresetId>(initialPreset);
  const [exportNote, setExportNote] = useState('');
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const preset = POSTER_PRESETS.find((p) => p.id === presetId) ?? POSTER_PRESETS[0];
  const isSg = preset.campus === 'sg';
  const isGreenTheme = preset.theme === 'green';

  const handlePrintPdf = () => {
    setExportNote('Tip: In the print dialog, choose “Save as PDF”, Paper Size: A4, Margins: None, Background Graphics: ON.');
    window.print();
  };

  return (
    <div className="a4-studio">
      {/* Non-printing Toolbar */}
      <header className="a4-toolbar no-print">
        <div className="a4-toolbar__left">
          <span className="a4-toolbar__badge">
            <QrBoardIcon size={16} />
            <span>A4 Print-Ready Poster (210 × 297 mm)</span>
          </span>
          <div className="a4-toolbar__presets" role="group" aria-label="Choose poster QR destination">
            {POSTER_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`a4-toolbar__tab ${presetId === item.id ? 'is-active' : ''}`}
                onClick={() => {
                  setPresetId(item.id);
                  setExportNote('');
                }}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="a4-toolbar__actions">
          {preset.pngHref && (
            <a
              href={preset.pngHref}
              download={preset.pngFileName || 'poster.png'}
              className="a4-toolbar__btn a4-toolbar__btn--primary"
            >
              <DownloadIcon size={16} />
              <span>Download High-Res PNG</span>
            </a>
          )}
          <button
            type="button"
            className={`a4-toolbar__btn ${preset.pngHref ? '' : 'a4-toolbar__btn--primary'}`}
            onClick={handlePrintPdf}
          >
            <DownloadIcon size={16} />
            <span>Print / Save A4 PDF</span>
          </button>
          {onOpenAdmin && (
            <button type="button" className="a4-toolbar__btn" onClick={onOpenAdmin}>
              /admin
            </button>
          )}
          {onBackHome && (
            <button type="button" className="a4-toolbar__btn" onClick={onBackHome}>
              {preset.id === 'sg-register'
                ? 'Open /sgregister'
                : preset.id === 'register'
                  ? 'Open /register'
                  : preset.id === 'reserve'
                    ? 'Open /reserve'
                    : 'Open Arcade'}
            </button>
          )}
        </div>
      </header>

      {exportNote && (
        <p className="a4-toolbar__tip no-print" role="status">
          {exportNote}
        </p>
      )}

      {/* Exact ISO A4 Sheet (210mm × 297mm) */}
      <main className="a4-stage">
        <article
          ref={sheetRef}
          className={`a4-sheet${isGreenTheme ? ' a4-sheet--green' : ''}`}
          aria-label={`A4 Christmas Arcade QR Poster linking to ${preset.url}`}
        >
          {/* Full-bleed candy-striped festive border + razor-sharp scalloped cream stamp */}
          <svg
            className="a4-sheet__backdrop"
            viewBox="0 0 2100 2970"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id={isGreenTheme ? 'a4-candy-stripes-green' : 'a4-candy-stripes'}
                width="260"
                height="260"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(5)"
              >
                <rect x="0" y="0" width="130" height="260" fill={isGreenTheme ? '#176b41' : '#c1272d'} />
                <rect x="130" y="0" width="130" height="260" fill={isGreenTheme ? '#0d4a2b' : '#98181e'} />
              </pattern>
              <filter id="a4-stamp-shadow" x="-5%" y="-5%" width="110%" height="110%">
                <feDropShadow
                  dx="0"
                  dy="14"
                  stdDeviation="16"
                  floodColor={isGreenTheme ? '#042113' : '#4a070a'}
                  floodOpacity="0.3"
                />
              </filter>
            </defs>

            <rect
              x="0"
              y="0"
              width="2100"
              height="2970"
              fill={`url(#${isGreenTheme ? 'a4-candy-stripes-green' : 'a4-candy-stripes'})`}
            />
            <path d={SCALLOP_STAMP_PATH} fill="#fbf6eb" filter="url(#a4-stamp-shadow)" />
          </svg>

          {/* Foreground Content Layer (exact A4 layout) */}
          <div className="a4-content">
            {/* Festive Hand-Drawn Doodles */}
            <CandyDoodle />
            <GiftBoxDoodle />
            <CandyCaneDoodle className="a4-doodle--cane-big" />
            <BaubleDoodle />
            {preset.id === 'arcade' || preset.id === 'sg-arcade' ? (
              <ControllerDoodle />
            ) : (
              <BellDoodle />
            )}
            <TreeDoodle />
            <StarburstDoodle className="a4-star--1" />
            <StarburstDoodle className="a4-star--2" />
            <StarburstDoodle className="a4-star--3" />
            <StarburstDoodle className="a4-star--4" />

            {/* Playful Script Title */}
            <h1
              className={`a4-title${
                preset.titleLine2.length >= 9 ? ' a4-title--compact' : ''
              }`}
            >
              <span>{preset.titleLine1}</span>
              <span>{preset.titleLine2}</span>
            </h1>

            {/* Hero Center QR Frame */}
            <div className="a4-qr-zone">
              <div className="a4-qr-card">
                <StylizedQrSvg url={preset.url} theme={preset.theme} />
                <div className="a4-qr-card__pill">{preset.scanBadge}</div>
              </div>
              <p className="a4-url-label">{preset.displayUrl}</p>
            </div>

            {/* Bold Pine-Green Tagline */}
            <p className="a4-tagline">{preset.tagline}</p>

            {/* Ultra-Readable 3-Step Strip */}
            <div className="a4-steps" aria-label="How to join">
              {preset.steps.map((step, i) => (
                <span key={step} className="a4-step-chip">
                  {step}
                  {i < preset.steps.length - 1 && <em aria-hidden="true">→</em>}
                </span>
              ))}
            </div>

            {/* Event Details Footer */}
            <footer className="a4-footer">
              {isSg ? (
                <>
                  <strong>
                    {SINGAPORE_INVITE.dateLabel} · {SINGAPORE_INVITE.timeLabel}
                    {preset.id === 'sg-register' ? ' · Free Entry' : ''}
                  </strong>
                  <span>
                    {SINGAPORE_INVITE.venue.building} · {SG_VENUE_ADDRESS_LABEL}
                  </span>
                  <span style={{ fontSize: '0.84em', opacity: 0.92 }}>
                    {preset.id === 'sg-register'
                      ? 'MacPherson MRT (200 m) · Info: +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin)'
                      : `Nearest MRT: ${SINGAPORE_INVITE.venue.nearestMrt}`}
                  </span>
                </>
              ) : (
                <>
                  <strong>
                    {KING_OF_GLORY_INVITE.dateLabel} · {KING_OF_GLORY_INVITE.timeLabel}
                  </strong>
                  <span>
                    {KING_OF_GLORY_INVITE.venue.building}, {KING_OF_GLORY_INVITE.venue.floor} (
                    {KING_OF_GLORY_INVITE.venue.room}) · Johor Bahru
                  </span>
                </>
              )}
            </footer>
          </div>
        </article>
      </main>
    </div>
  );
}
