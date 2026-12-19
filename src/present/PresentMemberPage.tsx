import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const EVENT_TARGET_ISO = '2026-12-24T19:30:00+08:00';
const SCENE_DURATION_MS = 8500;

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

type SceneTheme = 'countdown' | 'pray' | 'invite' | 'bring' | 'promise' | 'mantra';

const SCENES: ReadonlyArray<{ id: string; label: string; theme: SceneTheme }> = [
  { id: 'countdown', label: 'Countdown', theme: 'countdown' },
  { id: 'pray', label: 'Pray', theme: 'pray' },
  { id: 'invite', label: 'Invite', theme: 'invite' },
  { id: 'bring', label: 'Bring Along', theme: 'bring' },
  { id: 'promise', label: 'The House', theme: 'promise' },
  { id: 'mantra', label: 'Christmas Eve', theme: 'mantra' },
];

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  speed: number;
  kind: 'ember' | 'bokeh' | 'sparkle';
  hue: string;
}

function createParticles(w: number, h: number): Particle[] {
  const list: Particle[] = [];
  const palette = ['#fde68a', '#f59e0b', '#fef3c7', '#fca5a5', '#6ee7b7'];

  // Soft cinematic bokeh orbs
  for (let i = 0; i < 16; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 22 + Math.random() * 58,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.08 - Math.random() * 0.16,
      alpha: 0.045 + Math.random() * 0.065,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.01,
      kind: 'bokeh',
      hue: palette[i % palette.length],
    });
  }

  // Rising golden embers / Christmas candlelight dust
  for (let i = 0; i < 64; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.1 + Math.random() * 2.6,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -0.22 - Math.random() * 0.55,
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      speed: 0.02 + Math.random() * 0.03,
      kind: 'ember',
      hue: i % 5 === 0 ? '#ffffff' : '#fde68a',
    });
  }

  // Twinkling stars
  for (let i = 0; i < 28; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h * 0.85,
      r: 1.5 + Math.random() * 2.5,
      vx: 0,
      vy: 0,
      alpha: 0.4 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      speed: 0.018 + Math.random() * 0.025,
      kind: 'sparkle',
      hue: '#fef9c3',
    });
  }

  return list;
}

export function PresentMemberPage() {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sceneIdx, setSceneIdx] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  // Ambient 60fps golden embers, bokeh & Bethlehem starlight canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const particles = createParticles(w, h);

    const drawFrame = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        if (!reduceMotion) {
          p.phase += p.speed;
          p.x += p.vx + (p.kind === 'ember' ? Math.sin(p.phase * 0.7) * 0.22 : 0);
          p.y += p.vy;
          if (p.y < -p.r * 2) {
            p.y = h + p.r * 2;
            p.x = Math.random() * w;
          }
          if (p.x < -p.r * 2) p.x = w + p.r * 2;
          if (p.x > w + p.r * 2) p.x = -p.r * 2;
        }

        const pulse = reduceMotion ? 1 : 0.55 + 0.45 * Math.sin(p.phase);
        const a = p.alpha * pulse;

        if (p.kind === 'bokeh') {
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          grad.addColorStop(0, p.hue);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.globalAlpha = a;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'sparkle') {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.fillStyle = p.hue;
          ctx.translate(p.x, p.y);
          const arm = p.r * 2.4;
          ctx.beginPath();
          ctx.moveTo(0, -arm);
          ctx.quadraticCurveTo(0, 0, arm, 0);
          ctx.quadraticCurveTo(0, 0, 0, arm);
          ctx.quadraticCurveTo(0, 0, -arm, 0);
          ctx.quadraticCurveTo(0, 0, 0, -arm);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.hue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const goNext = useCallback(() => {
    setSceneIdx((i) => (i + 1) % SCENES.length);
  }, []);

  const goPrev = useCallback(() => {
    setSceneIdx((i) => (i - 1 + SCENES.length) % SCENES.length);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSceneIdx((i) => (i + 1) % SCENES.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, sceneIdx]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
        revealControls();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
        revealControls();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
        revealControls();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, toggleFullscreen, revealControls]);

  const countdown = useMemo(() => computeCountdown(nowMs), [nowMs]);
  const currentScene = SCENES[sceneIdx];

  return (
    <div
      className={`cine-screen cine-theme--${currentScene.theme}`}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      role="region"
      aria-roledescription="carousel"
      aria-label="CCCJB Bilingual Christmas Eve Cinematic Screen"
    >
      {/* Layer 1: Volumetric Golden God-Rays + Star of Bethlehem Flare */}
      <div className="cine-backdrop" aria-hidden="true">
        <div className="cine-rays" />
        <div className="cine-star-flare" />
        <div className="cine-vignette" />
      </div>

      {/* Layer 2: Live 60fps Golden Embers, Bokeh & Starlight Canvas */}
      <canvas ref={canvasRef} className="cine-canvas" aria-hidden="true" />

      {/* Layer 3: Hairline Gold Cinema Frame */}
      <div className="cine-frame" aria-hidden="true" />

      {/* Minimal Top Corner Watermark + Subtle Corner Countdown (hidden on Scene 1) */}
      <header className="cine-hud">
        <div className="cine-watermark">
          <img src="/favicon.svg" alt="" width="34" height="34" className="cine-watermark__logo" />
          <span>CCCJB BILINGUAL</span>
        </div>

        {sceneIdx !== 0 && (
          <div className="cine-corner-cd" aria-label="Countdown to Christmas Eve">
            {countdown.started ? (
              <strong>TONIGHT · 7:30 PM</strong>
            ) : (
              <>
                <span className="cine-corner-cd__dot" aria-hidden="true" />
                <strong>
                  {countdown.days}D · {String(countdown.hours).padStart(2, '0')}H ·{' '}
                  {String(countdown.minutes).padStart(2, '0')}M ·{' '}
                  {String(countdown.seconds).padStart(2, '0')}S
                </strong>
              </>
            )}
          </div>
        )}
      </header>

      {/* Center Theatrical Stage — Pure Emotion, Minimal Words, Maximum Impact */}
      <main className="cine-stage" aria-live="polite">
        {sceneIdx === 0 && (
          <section className="cine-scene cine-scene--countdown" key="scene-0">
            <span className="cine-eyebrow cine-anim-1">
              FINAL COUNTDOWN · THU, 24 DEC · 7:30 PM
            </span>
            <h1 className="cine-headline cine-headline--gold cine-anim-2">
              THE KING IS COMING
            </h1>
            <p className="cine-tamil cine-anim-3">மகிமையின் ராஜா வருகிறார்</p>

            <div className="cine-clock cine-anim-4" aria-label="Live countdown to Christmas Celebration">
              {countdown.started ? (
                <div className="cine-clock__live">TONIGHT IS THE NIGHT</div>
              ) : (
                <>
                  <div className="cine-clock__unit">
                    <strong>{countdown.days}</strong>
                    <span>{countdown.days === 1 ? 'DAY' : 'DAYS'}</span>
                  </div>
                  <span className="cine-clock__sep" aria-hidden="true">:</span>
                  <div className="cine-clock__unit">
                    <strong>{String(countdown.hours).padStart(2, '0')}</strong>
                    <span>HOURS</span>
                  </div>
                  <span className="cine-clock__sep" aria-hidden="true">:</span>
                  <div className="cine-clock__unit">
                    <strong>{String(countdown.minutes).padStart(2, '0')}</strong>
                    <span>MIN</span>
                  </div>
                  <span className="cine-clock__sep" aria-hidden="true">:</span>
                  <div className="cine-clock__unit cine-clock__unit--glow">
                    <strong>{String(countdown.seconds).padStart(2, '0')}</strong>
                    <span>SEC</span>
                  </div>
                </>
              )}
            </div>

            <span className="cine-venue cine-anim-5">
              MENARA ZURICH · LEVEL 8 · AUDITORIUM 3
            </span>
          </section>
        )}

        {sceneIdx === 1 && (
          <section className="cine-scene" key="scene-1">
            <span className="cine-eyebrow cine-anim-1">01 · START ON YOUR KNEES</span>
            <h1 className="cine-titan cine-headline--gold cine-anim-2">PRAY.</h1>
            <div className="cine-divider cine-anim-3" aria-hidden="true" />
            <p className="cine-sub cine-anim-3">For every heart, by name.</p>
            <p className="cine-tamil cine-anim-4">ஒவ்வொரு உள்ளத்திற்காகவும் ஜெபியுங்கள்</p>
          </section>
        )}

        {sceneIdx === 2 && (
          <section className="cine-scene" key="scene-2">
            <span className="cine-eyebrow cine-anim-1">02 · REACH OUT THIS WEEK</span>
            <h1 className="cine-titan cine-headline--gold cine-anim-2">INVITE.</h1>
            <div className="cine-divider cine-anim-3" aria-hidden="true" />
            <p className="cine-sub cine-anim-3">One warm invite can change eternity.</p>
            <p className="cine-tamil cine-anim-4">ஒரு அன்பான அழைப்பு ஒரு வாழ்வை மாற்றும்</p>
          </section>
        )}

        {sceneIdx === 3 && (
          <section className="cine-scene" key="scene-3">
            <span className="cine-eyebrow cine-anim-1">03 · DON’T COME ALONE</span>
            <h1 className="cine-titan cine-headline--gold cine-anim-2">BRING ALONG.</h1>
            <div className="cine-divider cine-anim-3" aria-hidden="true" />
            <p className="cine-sub cine-anim-3">Walk in together · Thu 7:15 PM</p>
            <p className="cine-tamil cine-anim-4">நண்பர்களையும் குடும்பத்தினரையும் உங்களோடு அழைத்து வாருங்கள்</p>
          </section>
        )}

        {sceneIdx === 4 && (
          <section className="cine-scene" key="scene-4">
            <span className="cine-eyebrow cine-anim-1">LUKE 14 : 23</span>
            <h1 className="cine-quote cine-anim-2">
              “That <span className="cine-headline--gold">My house</span>
              <br />
              may be filled.”
            </h1>
            <div className="cine-divider cine-anim-3" aria-hidden="true" />
            <div className="cine-marquee-tags cine-anim-4">
              <span>FREE ENTRY</span>
              <i>✦</i>
              <span>FREE FOOD</span>
              <i>✦</i>
              <span>DRAMA &amp; DANCE</span>
              <i>✦</i>
              <span>LUCKY DRAW</span>
            </div>
            <p className="cine-tamil cine-anim-5">அனைவருக்கும் அன்பான வரவேற்பு</p>
          </section>
        )}

        {sceneIdx === 5 && (
          <section className="cine-scene cine-scene--mantra" key="scene-5">
            <div className="cine-crest cine-anim-1" aria-hidden="true">
              <img src="/favicon.svg" alt="" width="64" height="64" />
            </div>

            <h1 className="cine-mantra" aria-label="Pray. Invite. Pray. Bring Along.">
              <span className="cine-mantra__word cine-anim-1">PRAY.</span>
              <span className="cine-mantra__word cine-mantra__word--gold cine-anim-2">
                INVITE.
              </span>
              <span className="cine-mantra__word cine-anim-3">PRAY.</span>
              <span className="cine-mantra__word cine-mantra__word--gold cine-anim-4">
                BRING ALONG.
              </span>
            </h1>

            <p className="cine-sub cine-anim-5">Jesus, the King of Glory</p>
            <span className="cine-venue cine-anim-5">
              THU, 24 DEC · 7:30 PM · MENARA ZURICH, LEVEL 8
            </span>
          </section>
        )}
      </main>

      {/* Ultra-Minimal Bottom Hairline Progress + Auto-Hiding Ghost Controls */}
      <footer className={`cine-footer${controlsVisible || paused ? ' is-visible' : ''}`}>
        <div className="cine-dock">
          <div className="cine-dots" role="tablist" aria-label="Select cinema scene">
            {SCENES.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={idx === sceneIdx}
                aria-label={sc.label}
                className={`cine-dot${idx === sceneIdx ? ' is-active' : ''}`}
                onClick={() => {
                  setSceneIdx(idx);
                  revealControls();
                }}
              />
            ))}
          </div>

          <div className="cine-ghost-btns">
            <button
              type="button"
              className="cine-ghost-btn"
              aria-label="Previous scene"
              onClick={() => {
                goPrev();
                revealControls();
              }}
            >
              ‹
            </button>
            <button
              type="button"
              className="cine-ghost-btn"
              onClick={() => {
                setPaused((p) => !p);
                revealControls();
              }}
            >
              {paused ? '▶ Play' : '⏸ Pause'}
            </button>
            <button
              type="button"
              className="cine-ghost-btn"
              aria-label="Next scene"
              onClick={() => {
                goNext();
                revealControls();
              }}
            >
              ›
            </button>
            <button
              type="button"
              className="cine-ghost-btn"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? '⤢' : '⛶'}
            </button>
          </div>
        </div>

        <div className="cine-progress" aria-hidden="true">
          <div
            key={`cine-bar-${sceneIdx}-${paused ? 'p' : 'r'}`}
            className={`cine-progress__fill${paused ? ' is-paused' : ''}`}
            style={{ animationDuration: `${SCENE_DURATION_MS}ms` }}
          />
        </div>
      </footer>
    </div>
  );
}
