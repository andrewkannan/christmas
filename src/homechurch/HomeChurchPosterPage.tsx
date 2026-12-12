import { useMemo, useState } from 'react';
import QRCode from 'qrcode';

const TARGET_URL = 'https://christmas.thisiscccbilingual.com/homechurchselesajaya';
const DISPLAY_URL = 'christmas.thisiscccbilingual.com/homechurchselesajaya';

/** High-contrast crimson & white vector QR code with centered church Manger & Crown medallion. */
function HomeChurchQrSvg({ url }: { url: string }) {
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

  const quiet = 2.6;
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
      className="hcp-qr-svg"
      role="img"
      aria-label={`QR code linking to ${url}`}
    >
      <rect x={0} y={0} width={total} height={total} rx={2.2} fill="#ffffff" />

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
              stroke="#7a0a0e"
              strokeWidth={0.95}
            />
            <rect x={1.95} y={1.95} width={3.1} height={3.1} rx={0.85} fill="#7a0a0e" />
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

export function HomeChurchPosterPage({
  onBackToForm,
}: {
  onBackToForm?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(TARGET_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="hcp-screen">
      {/* Non-printing Action Toolbar */}
      <div className="hcp-toolbar no-print">
        <button
          type="button"
          className="hcp-tool-btn hcp-tool-btn--ghost"
          onClick={() => {
            if (onBackToForm) {
              onBackToForm();
            } else {
              window.location.href = '/homechurchselesajaya';
            }
          }}
        >
          ← Back to Sign-Up Form
        </button>

        <div className="hcp-toolbar__right">
          <button
            type="button"
            className="hcp-tool-btn hcp-tool-btn--ghost"
            onClick={() => void handleCopyLink()}
          >
            {copied ? '✓ Link Copied!' : '🔗 Copy Sign-Up Link'}
          </button>
          <a
            href="/homechurch-selesajaya-qr-poster.jpg"
            download="Christmas-HomeChurch-SelesaJaya-QR.jpg"
            className="hcp-tool-btn hcp-tool-btn--gold"
            style={{ textDecoration: 'none' }}
          >
            📥 Download JPG
          </a>
        </div>
      </div>

      {/* Printable & Shareable Deep-Crimson & Gold QR Poster Canvas */}
      <article className="hcp-sheet" id="home-church-poster-sheet">
        {/* Decorative festive corner snowflakes & star sparkles */}
        <svg className="hcp-flake hcp-flake--tl" viewBox="0 0 140 140" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
            <line x1="70" y1="8" x2="70" y2="132" />
            <line x1="8" y1="70" x2="132" y2="70" />
            <line x1="24" y1="24" x2="116" y2="116" />
            <line x1="116" y1="24" x2="24" y2="116" />
            <path d="M56 26 L70 40 L84 26 M56 114 L70 100 L84 114 M26 56 L40 70 L26 84 M114 56 L100 70 L114 84" />
          </g>
        </svg>
        <svg className="hcp-flake hcp-flake--br" viewBox="0 0 140 140" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
            <line x1="70" y1="8" x2="70" y2="132" />
            <line x1="8" y1="70" x2="132" y2="70" />
            <line x1="24" y1="24" x2="116" y2="116" />
            <line x1="116" y1="24" x2="24" y2="116" />
            <path d="M56 26 L70 40 L84 26 M56 114 L70 100 L84 114 M26 56 L40 70 L26 84 M114 56 L100 70 L114 84" />
          </g>
        </svg>

        <div className="hcp-inner-frame">
          {/* Church Header Crest */}
          <div className="hcp-crest">
            <img src="/favicon.svg" alt="" width="34" height="34" className="hcp-crest__logo" />
            <div className="hcp-crest__copy">
              <strong>CALVARY COMMUNITY CHURCH</strong>
              <span>JOHOR BAHRU BILINGUAL · SELESA JAYA HOME CHURCH</span>
            </div>
          </div>

          {/* Matching Poster Headline */}
          <div className="hcp-headline">
            <h1 className="hcp-title-main">CHRISTMAS</h1>
            <p className="hcp-title-script">@ Home Church</p>
          </div>

          {/* Centerpiece High-Contrast QR Card */}
          <div className="hcp-qr-panel">
            <span className="hcp-scan-ribbon">✨ NEWCOMER CHECK-IN · SCAN HERE ✨</span>
            <div className="hcp-qr-box">
              <HomeChurchQrSvg url={TARGET_URL} />
            </div>
            <p className="hcp-qr-tagline">
              Welcome! Scan with your phone camera to register in 15 seconds.
            </p>
            <div className="hcp-steps">
              <span>1. Scan QR</span>
              <span>2. Name &amp; Number</span>
              <span>3. Brought By</span>
            </div>
            <div className="hcp-url-pill">{DISPLAY_URL}</div>
          </div>

          {/* Event Date, Time & Venue Footer */}
          <div className="hcp-event-footer">
            <div className="hcp-event-when">
              <span>📅 Saturday, 12 December 2026</span>
              <span className="hcp-dot" aria-hidden="true">•</span>
              <span>🕕 6.00 pm</span>
            </div>
            <div className="hcp-event-host">📍 Bro Mahendran &amp; Sis Jessica&apos;s place</div>
            <div className="hcp-event-addr">
              No 1, Jalan Mutiara Jaya 5, Taman Mutiara Jaya, 81300 Skudai, Johor
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
