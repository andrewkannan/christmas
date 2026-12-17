import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { PlayfieldApi, PlayfieldProps } from '../../games/playfield.ts';
import { createRng, randomSeed, type Rng } from '../../games/rng.ts';
import { playArcadeTone, triggerHaptic } from '../../lib/sound.ts';

/* ------------------------------------------------------------------ */
/* Tuning                                                              */
/* ------------------------------------------------------------------ */

const STAGE_W = 360;
const STAGE_H = 480;
const MAX_DPR = 2;
const MAX_DT = 0.04;
const TAU = Math.PI * 2;

const PADDLE_BASE_W = 86;
const PADDLE_WIDE_W = 124;
const PADDLE_H = 15;
const PADDLE_Y = STAGE_H - 46;
const PADDLE_KEY_SPEED = 420;

const BALL_R = 7.5;
const BALL_BASE_SPEED = 295;
const BALL_MAX_SPEED = 425;
const MAX_ACTIVE_BALLS = 3;

const BRICK_COLS = 7;
const BRICK_PAD_X = 18;
const BRICK_GAP = 5;
const BRICK_W = (STAGE_W - BRICK_PAD_X * 2 - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;
const BRICK_H = 22;
const BRICK_TOP_Y = 54;

const WIDE_DURATION_SEC = 9;
const FIRE_DURATION_SEC = 6;

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Rounded", system-ui, sans-serif';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type BrickKind = 'gift' | 'ice' | 'gold' | 'bomb';
type PowerKind = 'multi' | 'wide' | 'fire';

interface Brick {
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BrickKind;
  hp: number;
  maxHp: number;
  color: string;
  ribbon: string;
  flash: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  launchTimer: number;
  trail: Array<{ x: number; y: number }>;
}

interface PowerDrop {
  x: number;
  y: number;
  vy: number;
  kind: PowerKind;
  rot: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  decay: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
}

/* ------------------------------------------------------------------ */
/* Festive Wave Patterns (7 cols × 6 rows)                             */
/* Legend: '.' empty, 'R' crimson gift, 'G' pine gift, 'B' ice (2hp),  */
/*         'S' gold star (power-up), 'X' ornament bomb                 */
/* ------------------------------------------------------------------ */

const WAVE_PATTERNS: readonly (readonly string[])[] = [
  // Wave 1: Christmas Tree
  [
    '...S...',
    '..GGG..',
    '.GRXRG.',
    'GGRSRGG',
    '.GBBBG.',
    '..RRR..',
  ],
  // Wave 2: Royal Crown
  [
    'S..S..S',
    'R.RGR.R',
    'RRXRXRR',
    'GBBSBBG',
    'GGGGGGG',
    '.BBBBB.',
  ],
  // Wave 3: Giant Gift Box
  [
    '..SRS..',
    'GGGSGGG',
    'GRXSRXG',
    'SSSSSSS',
    'GBBSBBG',
    'RRRS.RR',
  ],
];

const GIFT_PALETTE: Record<string, { color: string; ribbon: string; kind: BrickKind; hp: number }> = {
  R: { color: '#dc2626', ribbon: '#fde047', kind: 'gift', hp: 1 },
  G: { color: '#15803d', ribbon: '#fef08a', kind: 'gift', hp: 1 },
  B: { color: '#0284c7', ribbon: '#e0f2fe', kind: 'ice', hp: 2 },
  S: { color: '#eab308', ribbon: '#fffbeb', kind: 'gold', hp: 1 },
  X: { color: '#9333ea', ribbon: '#f9a8d4', kind: 'bomb', hp: 1 },
};

function buildWaveBricks(waveIndex: number): Brick[] {
  const pattern = WAVE_PATTERNS[waveIndex % WAVE_PATTERNS.length];
  const bricks: Brick[] = [];
  for (let r = 0; r < pattern.length; r++) {
    const rowStr = pattern[r];
    for (let c = 0; c < BRICK_COLS; c++) {
      const ch = rowStr[c] || '.';
      const spec = GIFT_PALETTE[ch];
      if (!spec) continue;
      bricks.push({
        row: r,
        col: c,
        x: BRICK_PAD_X + c * (BRICK_W + BRICK_GAP),
        y: BRICK_TOP_Y + r * (BRICK_H + BRICK_GAP),
        w: BRICK_W,
        h: BRICK_H,
        kind: spec.kind,
        hp: spec.hp,
        maxHp: spec.hp,
        color: spec.color,
        ribbon: spec.ribbon,
        flash: 0,
      });
    }
  }
  return bricks;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createBallOnPaddle(paddleX: number, launchDelay = 0.2): Ball {
  return {
    x: paddleX,
    y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 2,
    vx: 0,
    vy: 0,
    stuck: true,
    launchTimer: launchDelay,
    trail: [],
  };
}

function launchBall(ball: Ball, rng: Rng, speed: number): void {
  const angleDeg = -90 + (rng() * 44 - 22);
  const rad = (angleDeg * Math.PI) / 180;
  ball.vx = Math.cos(rad) * speed;
  ball.vy = Math.sin(rad) * speed;
  ball.stuck = false;
  ball.launchTimer = 0;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function GiftBreakerGame({ api }: PlayfieldProps) {
  const descId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<PlayfieldApi>(api);
  apiRef.current = api;

  const paddleTargetXRef = useRef<number | null>(null);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(STAGE_W * dpr);
    canvas.height = Math.round(STAGE_H * dpr);

    const rng = createRng(randomSeed());
    const reducedMotion = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    let waveIndex = 0;
    let bricks: Brick[] = buildWaveBricks(0);
    let paddleX = STAGE_W / 2;
    let paddleW = PADDLE_BASE_W;
    let wideTimer = 0;
    let fireTimer = 0;
    let streak = 0;
    let shake = 0;
    let waveBannerTimer = 0;
    let waveBannerText = '';

    let balls: Ball[] = [createBallOnPaddle(paddleX, 0.15)];
    let powers: PowerDrop[] = [];
    const particles: Particle[] = [];
    const popups: Popup[] = [];

    const snow: SnowFlake[] = Array.from({ length: 28 }, () => ({
      x: rng() * STAGE_W,
      y: rng() * STAGE_H,
      r: 1.1 + rng() * 1.9,
      vy: 16 + rng() * 26,
      drift: 6 + rng() * 12,
      phase: rng() * TAU,
    }));

    const addParticles = (x: number, y: number, color: string, count = 10) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const ang = rng() * TAU;
        const spd = 45 + rng() * 155;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          size: 2.2 + rng() * 3.4,
          color,
          life: 1,
          decay: 1.6 + rng() * 1.2,
        });
      }
    };

    const addPopup = (x: number, y: number, text: string, color = '#fef08a', size = 15) => {
      popups.push({
        x: clamp(x, 42, STAGE_W - 42),
        y: clamp(y, 44, STAGE_H - 70),
        text,
        color,
        size,
        life: 1,
      });
    };

    const maybeSpawnPower = (x: number, y: number, guaranteed: boolean) => {
      if (!guaranteed && rng() > 0.16) return;
      const roll = rng();
      const kind: PowerKind = roll < 0.42 ? 'multi' : roll < 0.74 ? 'wide' : 'fire';
      powers.push({ x, y, vy: 122, kind, rot: 0 });
    };

    const destroyBrick = (brick: Brick, fromBlast = false) => {
      const idx = bricks.indexOf(brick);
      if (idx === -1) return;
      bricks.splice(idx, 1);

      streak += 1;
      const streakBonus = streak >= 6 ? 3 : streak >= 3 ? 2 : streak >= 2 ? 1 : 0;
      const basePts =
        brick.kind === 'gold' ? 8 : brick.kind === 'bomb' ? 6 : brick.kind === 'ice' ? 5 : 3;
      const pts = basePts + (fromBlast ? 0 : streakBonus);

      apiRef.current.addScore(pts);

      const cx = brick.x + brick.w / 2;
      const cy = brick.y + brick.h / 2;
      addParticles(cx, cy, brick.color, brick.kind === 'bomb' ? 18 : 10);
      addParticles(cx, cy, '#fef08a', 4);

      if (brick.kind === 'bomb') {
        shake = reducedMotion ? 0 : 7;
        addPopup(cx, cy, `BOOM! +${pts}`, '#f9a8d4', 17);
        playArcadeTone('star');
        triggerHaptic(22);
        // Chain-destroy neighboring bricks within radius
        const neighbors = bricks.filter((other) => {
          const ox = other.x + other.w / 2;
          const oy = other.y + other.h / 2;
          return Math.hypot(ox - cx, oy - cy) <= BRICK_W * 1.65;
        });
        for (const n of neighbors) {
          destroyBrick(n, true);
        }
      } else {
        const label = streak >= 3 && !fromBlast ? `+${pts} · ${streak}×` : `+${pts}`;
        addPopup(cx, cy, label, brick.kind === 'gold' ? '#fde047' : '#ffffff', streak >= 3 ? 16 : 14);
        if (!fromBlast) {
          playArcadeTone(streak >= 3 ? 'star' : 'pickup');
        }
      }

      maybeSpawnPower(cx, cy, brick.kind === 'gold');
    };

    const applyPower = (kind: PowerKind, px: number) => {
      playArcadeTone('star');
      triggerHaptic([14, 30, 14]);
      if (kind === 'wide') {
        wideTimer = WIDE_DURATION_SEC;
        addPopup(px, PADDLE_Y - 26, 'WIDE SLEIGH!', '#6ee7b7', 16);
      } else if (kind === 'fire') {
        fireTimer = FIRE_DURATION_SEC;
        addPopup(px, PADDLE_Y - 26, 'FIREBALL!', '#fb923c', 16);
      } else if (kind === 'multi') {
        addPopup(px, PADDLE_Y - 26, 'MULTI-BALL!', '#fde047', 16);
        const currentSpeed = Math.min(
          BALL_MAX_SPEED,
          BALL_BASE_SPEED + apiRef.current.elapsedSec() * 2.2
        );
        const source = balls.find((b) => !b.stuck) ?? balls[0];
        const needed = Math.min(2, MAX_ACTIVE_BALLS - balls.length);
        for (let i = 0; i < needed; i++) {
          const offsetAngle = i === 0 ? -0.34 : 0.34;
          const baseAng = source && !source.stuck ? Math.atan2(source.vy, source.vx) : -Math.PI / 2;
          const ang = baseAng + offsetAngle;
          balls.push({
            x: source ? source.x : paddleX,
            y: source ? source.y : PADDLE_Y - PADDLE_H / 2 - BALL_R - 4,
            vx: Math.cos(ang) * currentSpeed,
            vy: -Math.abs(Math.sin(ang) * currentSpeed) - 60,
            stuck: false,
            launchTimer: 0,
            trail: [],
          });
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
        paddleTargetXRef.current = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true;
        paddleTargetXRef.current = null;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    let rafId = 0;
    let lastTs = performance.now();

    const stepSimulation = (dt: number) => {
      const live = apiRef.current.isLive();

      // Ambient snowfall always animates softly
      for (const f of snow) {
        f.y += f.vy * dt;
        f.phase += dt * 1.4;
        if (f.y > STAGE_H + 6) {
          f.y = -6;
          f.x = rng() * STAGE_W;
        }
      }

      if (shake > 0) shake = Math.max(0, shake - dt * 22);
      if (waveBannerTimer > 0) waveBannerTimer = Math.max(0, waveBannerTimer - dt);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y -= 34 * dt;
        pop.life -= dt * 1.15;
        if (pop.life <= 0) popups.splice(i, 1);
      }

      for (const b of bricks) {
        if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 5);
      }

      if (!live) return;

      // Update power-up timers & paddle width smoothly
      if (wideTimer > 0) wideTimer = Math.max(0, wideTimer - dt);
      if (fireTimer > 0) fireTimer = Math.max(0, fireTimer - dt);
      const targetW = wideTimer > 0 ? PADDLE_WIDE_W : PADDLE_BASE_W;
      paddleW += (targetW - paddleW) * Math.min(1, dt * 12);

      // Paddle movement (pointer or keyboard)
      const halfW = paddleW / 2;
      if (paddleTargetXRef.current !== null) {
        const desired = clamp(paddleTargetXRef.current, halfW + 6, STAGE_W - halfW - 6);
        paddleX += (desired - paddleX) * Math.min(1, dt * 28);
      } else {
        const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (dir !== 0) {
          paddleX = clamp(paddleX + dir * PADDLE_KEY_SPEED * dt, halfW + 6, STAGE_W - halfW - 6);
        }
      }

      const targetBallSpeed = Math.min(
        BALL_MAX_SPEED,
        BALL_BASE_SPEED + apiRef.current.elapsedSec() * 2.1 + waveIndex * 18
      );

      // Move falling power-ups
      for (let i = powers.length - 1; i >= 0; i--) {
        const pw = powers[i];
        pw.y += pw.vy * dt;
        pw.rot += dt * 3;
        if (
          pw.y + 11 >= PADDLE_Y - PADDLE_H / 2 &&
          pw.y - 11 <= PADDLE_Y + PADDLE_H / 2 &&
          Math.abs(pw.x - paddleX) <= halfW + 14
        ) {
          applyPower(pw.kind, pw.x);
          powers.splice(i, 1);
          continue;
        }
        if (pw.y > STAGE_H + 20) {
          powers.splice(i, 1);
        }
      }

      // Move balls & resolve collisions
      for (let bi = balls.length - 1; bi >= 0; bi--) {
        const ball = balls[bi];
        if (ball.stuck) {
          ball.x = paddleX;
          ball.y = PADDLE_Y - PADDLE_H / 2 - BALL_R - 2;
          ball.launchTimer -= dt;
          if (ball.launchTimer <= 0) {
            launchBall(ball, rng, targetBallSpeed);
            playArcadeTone('tap');
          }
          continue;
        }

        // Sub-step to prevent fast balls tunneling through thin bricks
        const subSteps = 2;
        const subDt = dt / subSteps;
        let dropped = false;

        for (let s = 0; s < subSteps; s++) {
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Wall bounces
          if (ball.x - BALL_R < 6) {
            ball.x = 6 + BALL_R;
            ball.vx = Math.abs(ball.vx);
            playArcadeTone('tap');
          } else if (ball.x + BALL_R > STAGE_W - 6) {
            ball.x = STAGE_W - 6 - BALL_R;
            ball.vx = -Math.abs(ball.vx);
            playArcadeTone('tap');
          }
          if (ball.y - BALL_R < 10) {
            ball.y = 10 + BALL_R;
            ball.vy = Math.abs(ball.vy);
            playArcadeTone('tap');
          }

          // Paddle bounce
          if (
            ball.vy > 0 &&
            ball.y + BALL_R >= PADDLE_Y - PADDLE_H / 2 &&
            ball.y - BALL_R <= PADDLE_Y + PADDLE_H / 2 &&
            ball.x + BALL_R >= paddleX - halfW - 3 &&
            ball.x - BALL_R <= paddleX + halfW + 3
          ) {
            const hitRatio = clamp((ball.x - paddleX) / halfW, -1, 1);
            const bounceAngle = -Math.PI / 2 + hitRatio * 1.06; // up to ~60 deg off vertical
            ball.vx = Math.cos(bounceAngle) * targetBallSpeed;
            ball.vy = Math.sin(bounceAngle) * targetBallSpeed;
            ball.y = PADDLE_Y - PADDLE_H / 2 - BALL_R - 0.5;
            streak = 0;
            playArcadeTone('tap');
            triggerHaptic(8);
            addParticles(ball.x, PADDLE_Y - PADDLE_H / 2, '#fde047', 5);
          }

          // Brick collisions
          for (let k = bricks.length - 1; k >= 0; k--) {
            const br = bricks[k];
            const closestX = clamp(ball.x, br.x, br.x + br.w);
            const closestY = clamp(ball.y, br.y, br.y + br.h);
            const dx = ball.x - closestX;
            const dy = ball.y - closestY;
            if (dx * dx + dy * dy <= BALL_R * BALL_R) {
              if (fireTimer <= 0) {
                // Reflect along dominant penetration axis
                if (Math.abs(dx) > Math.abs(dy)) {
                  ball.vx = dx >= 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
                } else {
                  ball.vy = dy >= 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
                }
              }

              if (fireTimer > 0) {
                destroyBrick(br);
              } else {
                br.hp -= 1;
                if (br.hp <= 0) {
                  destroyBrick(br);
                } else {
                  br.flash = 1;
                  addParticles(closestX, closestY, '#e0f2fe', 6);
                  playArcadeTone('tap');
                }
              }
              break;
            }
          }

          // Prevent near-horizontal infinite wall bounce
          if (Math.abs(ball.vy) < 95) {
            ball.vy = (ball.vy >= 0 ? 1 : -1) * 95;
          }

          // Normalize speed smoothly
          const curSpd = Math.hypot(ball.vx, ball.vy);
          if (curSpd > 0.01) {
            const scale = targetBallSpeed / curSpd;
            ball.vx *= scale;
            ball.vy *= scale;
          }

          if (ball.y - BALL_R > STAGE_H + 14) {
            dropped = true;
            break;
          }
        }

        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 10) ball.trail.shift();

        if (dropped) {
          balls.splice(bi, 1);
          if (balls.length === 0) {
            streak = 0;
            wideTimer = 0;
            fireTimer = 0;
            powers = [];
            playArcadeTone('hit');
            triggerHaptic([30, 40, 30]);
            balls = [createBallOnPaddle(paddleX, 0.35)];
            apiRef.current.loseLife();
            return;
          }
        }
      }

      // Wave cleared! Award bonus and drop next festive pattern
      if (bricks.length === 0) {
        waveIndex += 1;
        apiRef.current.addScore(25);
        playArcadeTone('fanfare');
        triggerHaptic([20, 40, 25]);
        waveBannerText = `WAVE ${waveIndex + 1} · +25 BONUS!`;
        waveBannerTimer = 1.6;
        bricks = buildWaveBricks(waveIndex);
        // Gently bounce balls upward/reset above paddle if stuck too high inside new bricks
        for (const b of balls) {
          if (b.y < BRICK_TOP_Y + 6 * (BRICK_H + BRICK_GAP) + 20) {
            b.y = PADDLE_Y - 60;
            b.vy = -Math.abs(b.vy);
          }
        }
      }
    };

    const draw = () => {
      ctx.save();
      ctx.scale(dpr, dpr);

      if (shake > 0.1) {
        ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
      }

      // 1. Deep Royal Midnight Christmas Sky Background
      const bg = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      bg.addColorStop(0, '#1e0b2e');
      bg.addColorStop(0.55, '#2b0d26');
      bg.addColorStop(1, '#140819');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Subtle warm starlight aura at top center
      const aura = ctx.createRadialGradient(STAGE_W / 2, 110, 10, STAGE_W / 2, 110, 220);
      aura.addColorStop(0, 'rgba(245, 185, 66, 0.16)');
      aura.addColorStop(1, 'rgba(245, 185, 66, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Drifting snow
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (const f of snow) {
        const sx = f.x + Math.sin(f.phase) * f.drift;
        ctx.beginPath();
        ctx.arc(sx, f.y, f.r, 0, TAU);
        ctx.fill();
      }

      // Subtle playfield frame rails
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(5, 8, STAGE_W - 10, STAGE_H - 16, 14);
      ctx.stroke();

      // Wave indicator + active power-up pills at top
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `700 10.5px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(`WAVE ${waveIndex + 1}`, 16, 30);

      if (streak >= 2) {
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.font = `800 11.5px ${FONT_STACK}`;
        ctx.fillText(`STREAK ${streak}×`, STAGE_W / 2, 30);
      }

      if (fireTimer > 0 || wideTimer > 0) {
        ctx.textAlign = 'right';
        ctx.font = `800 10.5px ${FONT_STACK}`;
        const badges: string[] = [];
        if (fireTimer > 0) badges.push(`🔥 ${Math.ceil(fireTimer)}s`);
        if (wideTimer > 0) badges.push(`↔ ${Math.ceil(wideTimer)}s`);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(badges.join('  '), STAGE_W - 16, 30);
      }

      // 2. Festive Gift Bricks
      for (const br of bricks) {
        ctx.save();
        ctx.fillStyle = br.flash > 0 ? '#ffffff' : br.color;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 6);
        ctx.fill();

        // Top glossy highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.roundRect(br.x + 2, br.y + 2, br.w - 4, br.h * 0.42, 4);
        ctx.fill();

        // Gift ribbon cross
        ctx.fillStyle = br.ribbon;
        ctx.fillRect(br.x + br.w / 2 - 2.2, br.y, 4.4, br.h);
        ctx.fillRect(br.x, br.y + br.h / 2 - 1.8, br.w, 3.6);

        // Special brick icons
        if (br.kind === 'gold') {
          ctx.fillStyle = '#78350f';
          ctx.font = `900 11px ${FONT_STACK}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', br.x + br.w / 2, br.y + br.h / 2 + 0.5);
        } else if (br.kind === 'bomb') {
          ctx.fillStyle = '#ffffff';
          ctx.font = `900 11px ${FONT_STACK}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✦', br.x + br.w / 2, br.y + br.h / 2 + 0.5);
        } else if (br.kind === 'ice' && br.hp === 1) {
          // Visible crack on 1-HP ice brick
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(br.x + 8, br.y + 4);
          ctx.lineTo(br.x + br.w * 0.48, br.y + br.h * 0.52);
          ctx.lineTo(br.x + br.w - 9, br.y + br.h - 4);
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(br.x + 0.5, br.y + 0.5, br.w - 1, br.h - 1, 6);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Falling Power-Up Capsules
      for (const pw of powers) {
        ctx.save();
        ctx.translate(pw.x, pw.y);
        const pillColor =
          pw.kind === 'multi' ? '#eab308' : pw.kind === 'wide' ? '#10b981' : '#f97316';
        const label = pw.kind === 'multi' ? '×2' : pw.kind === 'wide' ? '↔' : '🔥';
        ctx.fillStyle = pillColor;
        ctx.beginPath();
        ctx.roundRect(-16, -10, 32, 20, 10);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = pw.kind === 'multi' ? '#1c1917' : '#ffffff';
        ctx.font = `900 11px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 0.5);
        ctx.restore();
      }

      // 4. Glowing Sleigh Paddle
      const halfW = paddleW / 2;
      ctx.save();
      ctx.shadowColor = wideTimer > 0 ? 'rgba(16, 185, 129, 0.6)' : 'rgba(245, 185, 66, 0.55)';
      ctx.shadowBlur = 14;
      const padGrad = ctx.createLinearGradient(
        paddleX - halfW,
        PADDLE_Y - PADDLE_H / 2,
        paddleX + halfW,
        PADDLE_Y + PADDLE_H / 2
      );
      if (wideTimer > 0) {
        padGrad.addColorStop(0, '#059669');
        padGrad.addColorStop(0.5, '#34d399');
        padGrad.addColorStop(1, '#059669');
      } else {
        padGrad.addColorStop(0, '#b91c1c');
        padGrad.addColorStop(0.5, '#ef4444');
        padGrad.addColorStop(1, '#b91c1c');
      }
      ctx.fillStyle = padGrad;
      ctx.beginPath();
      ctx.roundRect(paddleX - halfW, PADDLE_Y - PADDLE_H / 2, paddleW, PADDLE_H, 8);
      ctx.fill();

      // Gold sleigh runner trim on paddle
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(paddleX - halfW + 1, PADDLE_Y - PADDLE_H / 2 + 1, paddleW - 2, PADDLE_H - 2, 7);
      ctx.stroke();

      // Center crown gem on paddle
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(paddleX, PADDLE_Y, 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 5. Snowball(s) + Sparkle Trail
      const isFire = fireTimer > 0;
      for (const ball of balls) {
        for (let i = 0; i < ball.trail.length; i++) {
          const pt = ball.trail[i];
          const alpha = ((i + 1) / ball.trail.length) * 0.42;
          const r = BALL_R * ((i + 1) / ball.trail.length) * 0.85;
          ctx.fillStyle = isFire
            ? `rgba(251, 146, 60, ${alpha})`
            : `rgba(253, 224, 71, ${alpha})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, TAU);
          ctx.fill();
        }

        ctx.save();
        ctx.shadowColor = isFire ? '#f97316' : '#fde047';
        ctx.shadowBlur = 14;
        ctx.fillStyle = isFire ? '#fb923c' : '#ffffff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, BALL_R, 0, TAU);
        ctx.fill();

        ctx.fillStyle = isFire ? '#fef08a' : '#fef9c3';
        ctx.beginPath();
        ctx.arc(ball.x - 2, ball.y - 2, BALL_R * 0.42, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 6. Particles
      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 7. Score & Power-Up Popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.4));
        ctx.font = `900 ${pop.size}px ${FONT_STACK}`;
        ctx.strokeStyle = 'rgba(20, 8, 25, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // 8. Wave Clear Celebration Banner
      if (waveBannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, waveBannerTimer * 1.6);
        ctx.fillStyle = 'rgba(20, 8, 25, 0.82)';
        ctx.beginPath();
        ctx.roundRect(STAGE_W / 2 - 122, STAGE_H / 2 - 24, 244, 48, 24);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 16px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(waveBannerText, STAGE_W / 2, STAGE_H / 2);
        ctx.restore();
      }

      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(MAX_DT, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      stepSimulation(dt);
      draw();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const updatePointerX = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
    paddleTargetXRef.current = clamp(x, 0, STAGE_W);
  };

  return (
    <div className="game-canvas-wrap">
      <p id={descId} className="visually-hidden">
        Gift Breaker: drag left and right (or use arrow keys) to bounce the glowing snowball,
        smash festive gift bricks, and catch power-ups.
      </p>
      <canvas
        ref={canvasRef}
        className="game-canvas"
        aria-label="Gift Breaker arcade canvas"
        aria-describedby={descId}
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updatePointerX(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === 'touch' || e.pointerType === 'mouse') {
            updatePointerX(e);
          }
        }}
      />
    </div>
  );
}
