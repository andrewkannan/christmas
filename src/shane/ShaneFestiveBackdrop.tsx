import { useEffect, useRef } from 'react';

const FAIRY_BULB_COLORS = [
  '#fde047',
  '#fb7185',
  '#34d399',
  '#fbbf24',
  '#38bdf8',
  '#f472b6',
] as const;

const SWAYING_BAUBLES = [
  { left: '4%', cord: 28, size: 22, tone: 'crimson', dur: 6.2, delay: -0.5 },
  { left: '12%', cord: 44, size: 17, tone: 'gold', dur: 7.1, delay: -2.0 },
  { left: '88%', cord: 42, size: 17, tone: 'emerald', dur: 6.8, delay: -1.3 },
  { left: '95%', cord: 26, size: 22, tone: 'gold', dur: 5.9, delay: -2.8 },
] as const;

const MAGIC_FLAKES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 5.7 + 2) % 97,
  dur: 11 + (i % 5) * 2.2,
  delay: -(i * 1.15),
  size: 11 + (i % 3) * 5,
  opacity: 0.25 + (i % 4) * 0.14,
  symbol: i % 3 === 0 ? '❄' : i % 3 === 1 ? '✦' : '✧',
}));

interface MagicParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  speed: number;
  kind: 'bokeh' | 'ember' | 'sparkle';
  color: string;
}

function buildMagicParticles(w: number, h: number): MagicParticle[] {
  const palette = ['#fde68a', '#fbbf24', '#fb7185', '#34d399', '#93c5fd'];
  const list: MagicParticle[] = [];

  for (let i = 0; i < 16; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 26 + Math.random() * 54,
      vx: (Math.random() - 0.5) * 0.18,
      vy: -0.06 - Math.random() * 0.15,
      alpha: 0.06 + Math.random() * 0.08,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.012,
      kind: 'bokeh',
      color: palette[i % palette.length],
    });
  }

  for (let i = 0; i < 58; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.2 + Math.random() * 2.5,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.25 - Math.random() * 0.55,
      alpha: 0.38 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
      speed: 0.02 + Math.random() * 0.03,
      kind: 'ember',
      color: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? '#fda4af' : '#fde68a',
    });
  }

  for (let i = 0; i < 24; i++) {
    list.push({
      x: Math.random() * w,
      y: Math.random() * h * 0.88,
      r: 1.6 + Math.random() * 2.6,
      vx: 0,
      vy: 0,
      alpha: 0.4 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      speed: 0.022 + Math.random() * 0.028,
      kind: 'sparkle',
      color: i % 4 === 0 ? '#fbcfe8' : '#fef9c3',
    });
  }

  return list;
}

/**
 * Full-bleed Home-Party Magical Christmas Canvas + Aurora + Curtain Fairy Lights + Swaying Baubles.
 * Designed exclusively for /shanechristmas, /shanechristmaspresent, and /shanechristmasadmin.
 */
export function ShaneFestiveBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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
    const particles = buildMagicParticles(w, h);

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        if (!reduceMotion) {
          p.phase += p.speed;
          p.x += p.vx + (p.kind === 'ember' ? Math.sin(p.phase * 0.75) * 0.24 : 0);
          p.y += p.vy;
          if (p.y < -p.r * 2) {
            p.y = h + p.r * 2;
            p.x = Math.random() * w;
          }
          if (p.x < -p.r * 2) p.x = w + p.r * 2;
          if (p.x > w + p.r * 2) p.x = -p.r * 2;
        }

        const pulse = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(p.phase);
        const alpha = p.alpha * pulse;

        if (p.kind === 'bokeh') {
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'sparkle') {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          const arm = p.r * 2.6;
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
          ctx.globalAlpha = alpha;
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="shane-backdrop" aria-hidden="true">
      {/* Moving Northern Lights / Hearth Aurora Beams */}
      <div className="shane-aurora shane-aurora--one" />
      <div className="shane-aurora shane-aurora--two" />
      <div className="shane-orb shane-orb--amber" />
      <div className="shane-orb shane-orb--berry" />
      <div className="shane-orb shane-orb--pine" />

      {/* 60fps Rising Golden Embers, Bokeh & 4-Point Twinkling Starlight Canvas */}
      <canvas ref={canvasRef} className="shane-magic-canvas" />

      {/* Illuminated Fairy Lights String Garland */}
      <div className="shane-garland">
        <svg viewBox="0 0 1200 72" preserveAspectRatio="none" className="shane-garland__wire">
          <path
            d="M0,12 Q150,52 300,16 T600,16 T900,16 T1200,12"
            fill="none"
            stroke="rgba(253, 230, 138, 0.44)"
            strokeWidth="2.4"
          />
        </svg>
        <div className="shane-bulbs">
          {Array.from({ length: 22 }).map((_, idx) => {
            const color = FAIRY_BULB_COLORS[idx % FAIRY_BULB_COLORS.length];
            const yDrop = idx % 2 === 0 ? 11 : 25;
            return (
              <span
                key={idx}
                className="shane-bulb"
                style={{
                  background: color,
                  boxShadow: `0 0 16px 4px ${color}`,
                  transform: `translateY(${yDrop}px)`,
                  animationDelay: `${(idx % 6) * 0.28}s`,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Gently Swaying 3D Luxury Glass Baubles at Corners */}
      {SWAYING_BAUBLES.map((b, i) => (
        <div
          key={i}
          className="shane-ornament-wrap"
          style={{
            left: b.left,
            animationDuration: `${b.dur}s`,
            animationDelay: `${b.delay}s`,
          }}
        >
          <span className="shane-ornament-cord" style={{ height: `${b.cord}px` }} />
          <span className="shane-ornament-cap" />
          <span
            className={`shane-ornament-ball is-${b.tone}`}
            style={{ width: `${b.size}px`, height: `${b.size}px` }}
          />
        </div>
      ))}

      {/* Gentle Snowflakes & Sparkles */}
      <div className="shane-snow">
        {MAGIC_FLAKES.map((f, i) => (
          <span
            key={i}
            className="shane-flake"
            style={{
              left: `${f.left}%`,
              animationDelay: `${f.delay}s`,
              animationDuration: `${f.dur}s`,
              opacity: f.opacity,
              fontSize: `${f.size}px`,
            }}
          >
            {f.symbol}
          </span>
        ))}
      </div>
    </div>
  );
}
