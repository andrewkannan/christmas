import { useEffect, useId, useRef } from 'react';
import { playArcadeTone, triggerHaptic } from '../../lib/sound.ts';
import type { PlayfieldApi, PlayfieldProps } from '../../games/playfield.ts';
import { createRng, randomSeed } from '../../games/rng.ts';

/* ------------------------------------------------------------------ */
/* Stage & Gameplay Constants                                          */
/* ------------------------------------------------------------------ */
const STAGE_W = 400;
const STAGE_H = 580;
const MAX_DPR = 2;
const TAU = Math.PI * 2;

const BASE_W = 186;
const BLOCK_H = 34;
const BASE_TOP_Y = 486; // World-space Y of the top of the base pedestal
const HANG_GAP_Y = 64; // Height above top stacked box where the gliding gift hovers
const PERFECT_TOLERANCE = 9.5; // Generous & satisfying center-alignment snap window
const MIN_SURVIVING_W = 14;
const EXPAND_STEP_W = 16; // Reward widening every 3 consecutive perfect drops
const GRAVITY = 1280;

interface GiftTheme {
  body: string;
  bodyDark: string;
  bodyLight: string;
  ribbon: string;
  ribbonShine: string;
  striped?: boolean;
}

const GIFT_THEMES: readonly GiftTheme[] = [
  {
    body: '#c81e2b',
    bodyDark: '#8c0f19',
    bodyLight: '#ef4444',
    ribbon: '#facc15',
    ribbonShine: '#fef9c3',
  },
  {
    body: '#0f7647',
    bodyDark: '#094e2e',
    bodyLight: '#16a360',
    ribbon: '#fde047',
    ribbonShine: '#fefce8',
  },
  {
    body: '#1d4ed8',
    bodyDark: '#1e3a8a',
    bodyLight: '#3b82f6',
    ribbon: '#f8fafc',
    ribbonShine: '#ffffff',
  },
  {
    body: '#d97706',
    bodyDark: '#92400e',
    bodyLight: '#f59e0b',
    ribbon: '#b91c1c',
    ribbonShine: '#fca5a5',
  },
  {
    body: '#7c3aed',
    bodyDark: '#4c1d95',
    bodyLight: '#a78bfa',
    ribbon: '#fef08a',
    ribbonShine: '#ffffff',
  },
  {
    body: '#be123c',
    bodyDark: '#881337',
    bodyLight: '#f43f5e',
    ribbon: '#fef3c7',
    ribbonShine: '#ffffff',
    striped: true,
  },
];

interface StackedGift {
  x: number; // left edge
  y: number; // world-space top Y (goes downward as negative/smaller when climbing)
  w: number;
  h: number;
  themeIdx: number;
  perfect: boolean;
  landSquash: number; // 1 -> 0 spring bounce on land
  glowTimer: number; // golden shimmer after perfect land
}

interface FallingSlice {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  themeIdx: number;
  life: number;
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
  star?: boolean;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

interface Shockwave {
  x: number;
  y: number;
  w: number;
  h: number;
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

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

type ActiveGiftState =
  | {
      mode: 'gliding';
      x: number;
      y: number;
      w: number;
      vx: number;
      themeIdx: number;
    }
  | {
      mode: 'dropping';
      x: number;
      y: number;
      targetY: number;
      w: number;
      vy: number;
      themeIdx: number;
    };

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawGiftBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  themeIdx: number,
  options?: {
    withBow?: boolean;
    perfectGlow?: number;
    squash?: number;
  }
) {
  const theme = GIFT_THEMES[themeIdx % GIFT_THEMES.length];
  const squash = options?.squash ?? 0;
  const scaleX = 1 + squash * 0.065;
  const scaleY = 1 - squash * 0.12;
  const drawW = w * scaleX;
  const drawH = h * scaleY;
  const drawX = x - (drawW - w) / 2;
  const drawY = y + (h - drawH);

  ctx.save();

  // Golden perfect landing glow
  if (options?.perfectGlow && options.perfectGlow > 0) {
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 18 * options.perfectGlow;
  }

  // Main gift box gradient
  const grad = ctx.createLinearGradient(drawX, drawY, drawX, drawY + drawH);
  grad.addColorStop(0, theme.bodyLight);
  grad.addColorStop(0.45, theme.body);
  grad.addColorStop(1, theme.bodyDark);

  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 6);
  ctx.fillStyle = grad;
  ctx.fill();

  // Optional diagonal candy stripes clipped inside the box
  if (theme.striped) {
    ctx.save();
    drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 6);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (let sx = drawX - drawH; sx < drawX + drawW + drawH; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, drawY + drawH);
      ctx.lineTo(sx + 8, drawY + drawH);
      ctx.lineTo(sx + 8 + drawH * 0.55, drawY);
      ctx.lineTo(sx + drawH * 0.55, drawY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Top glossy lid lip
  drawRoundedRect(ctx, drawX + 1.5, drawY + 1.5, Math.max(2, drawW - 3), Math.min(7, drawH * 0.24), 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();

  // Vertical center satin ribbon
  const ribbonW = clamp(drawW * 0.15, 7, 16);
  const ribbonX = drawX + drawW / 2 - ribbonW / 2;
  ctx.fillStyle = theme.ribbon;
  ctx.fillRect(ribbonX, drawY + 0.5, ribbonW, drawH - 1);
  ctx.fillStyle = theme.ribbonShine;
  ctx.fillRect(ribbonX + 1.5, drawY + 0.5, Math.max(1.5, ribbonW * 0.28), drawH - 1);

  // Horizontal thin satin band
  const bandH = 4;
  ctx.fillStyle = theme.ribbon;
  ctx.fillRect(drawX + 1, drawY + drawH * 0.5 - bandH / 2, drawW - 2, bandH);

  // Crisp gold/light edge stroke
  drawRoundedRect(ctx, drawX + 0.5, drawY + 0.5, drawW - 1, drawH - 1, 6);
  ctx.strokeStyle =
    options?.perfectGlow && options.perfectGlow > 0
      ? `rgba(254, 240, 138, ${0.55 + options.perfectGlow * 0.45})`
      : 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = options?.perfectGlow && options.perfectGlow > 0 ? 2 : 1;
  ctx.stroke();

  // Festive bow loops on top of the active gliding/dropping gift
  if (options?.withBow && drawW >= 24) {
    const cx = drawX + drawW / 2;
    const by = drawY + 1;
    ctx.strokeStyle = theme.ribbon;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx - 8, by - 5.5, 7.5, 4.5, -0.35, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 8, by - 5.5, 7.5, 4.5, 0.35, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = theme.ribbonShine;
    ctx.beginPath();
    ctx.arc(cx, by - 2, 3.6, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

export function PresentDropGame({ api }: PlayfieldProps) {
  const descId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<PlayfieldApi>(api);
  apiRef.current = api;

  const triggerDropRef = useRef<() => void>(() => {});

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

    // Tower starts with the golden-trimmed base platform at floor 0
    const tower: StackedGift[] = [
      {
        x: (STAGE_W - BASE_W) / 2,
        y: BASE_TOP_Y,
        w: BASE_W,
        h: BLOCK_H,
        themeIdx: 0,
        perfect: false,
        landSquash: 0,
        glowTimer: 0,
      },
    ];

    let floorCount = 0;
    let perfectStreak = 0;
    let nextThemeIdx = 1;
    let cameraY = 0; // Negative as tower climbs upward
    let targetCameraY = 0;
    let shake = 0;
    let bannerText = '';
    let bannerTimer = 0;
    let missRespawnTimer = 0;
    let elapsedTotal = 0;

    const slices: FallingSlice[] = [];
    const particles: Particle[] = [];
    const popups: Popup[] = [];
    const shockwaves: Shockwave[] = [];

    const snow: SnowFlake[] = Array.from({ length: 34 }, () => ({
      x: rng() * STAGE_W,
      y: rng() * STAGE_H,
      r: 1.1 + rng() * 2.1,
      vy: 18 + rng() * 32,
      drift: 6 + rng() * 14,
      phase: rng() * TAU,
    }));

    const stars: StarDot[] = Array.from({ length: 44 }, () => ({
      x: rng() * STAGE_W,
      y: rng() * (STAGE_H * 0.78),
      r: 0.9 + rng() * 1.6,
      phase: rng() * TAU,
    }));

    const getTopBlock = () => tower[tower.length - 1];

    const getGlideSpeed = (floor: number): number => {
      // Friendly 195 px/s at floor 0, ramping smoothly up to 415 px/s at high altitude
      return Math.min(415, 195 + floor * 8.5);
    };

    const spawnActiveGift = (): ActiveGiftState => {
      const top = getTopBlock();
      const fromLeft = floorCount % 2 === 0;
      const w = top.w;
      const speed = getGlideSpeed(floorCount);
      const startX = fromLeft ? 16 : STAGE_W - w - 16;
      const y = top.y - BLOCK_H - HANG_GAP_Y;
      const themeIdx = nextThemeIdx;
      nextThemeIdx = (nextThemeIdx + 1) % GIFT_THEMES.length;
      return {
        mode: 'gliding',
        x: startX,
        y,
        w,
        vx: fromLeft ? speed : -speed,
        themeIdx,
      };
    };

    let activeGift: ActiveGiftState | null = spawnActiveGift();

    const addBurst = (
      worldX: number,
      worldY: number,
      color: string,
      count: number,
      star = false
    ) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const ang = rng() * TAU;
        const spd = 48 + rng() * 165;
        particles.push({
          x: worldX,
          y: worldY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: 2.2 + rng() * 3.4,
          color,
          life: 1,
          decay: 1.5 + rng() * 1.1,
          star,
        });
      }
    };

    const addPopup = (
      worldX: number,
      worldY: number,
      text: string,
      color = '#fef08a',
      size = 18
    ) => {
      popups.push({
        x: clamp(worldX, 64, STAGE_W - 64),
        y: worldY,
        text,
        color,
        size,
        life: 1,
      });
    };

    const updateCameraTarget = () => {
      const top = getTopBlock();
      // Keep the top of the tower sitting comfortably around screen Y = 395 once stacked high
      const desiredScreenTopY = 395;
      targetCameraY = Math.min(0, top.y - desiredScreenTopY);
    };

    const resolveLanding = (gift: Extract<ActiveGiftState, { mode: 'dropping' }>) => {
      const top = getTopBlock();
      const topCenter = top.x + top.w / 2;
      const giftCenter = gift.x + gift.w / 2;
      const deltaCenter = giftCenter - topCenter;
      const absDelta = Math.abs(deltaCenter);

      const overlapLeft = Math.max(top.x, gift.x);
      const overlapRight = Math.min(top.x + top.w, gift.x + gift.w);
      const overlapW = overlapRight - overlapLeft;

      // Case 1: Complete miss (or sliver too thin to survive)
      if (overlapW < MIN_SURVIVING_W) {
        perfectStreak = 0;
        shake = reducedMotion ? 0 : 9;
        playArcadeTone('hit');
        triggerHaptic([35, 45, 35]);

        slices.push({
          x: gift.x,
          y: gift.targetY,
          w: gift.w,
          h: BLOCK_H,
          vx: deltaCenter >= 0 ? 75 : -75,
          vy: -40,
          angle: 0,
          spin: deltaCenter >= 0 ? 3.2 : -3.2,
          themeIdx: gift.themeIdx,
          life: 1.4,
        });

        addPopup(giftCenter, gift.targetY - 12, 'MISSED!', '#fca5a5', 19);
        activeGift = null;
        missRespawnTimer = 0.45;
        apiRef.current.loseLife();
        return;
      }

      // Case 2: PERFECT DROP!
      if (absDelta <= PERFECT_TOLERANCE) {
        floorCount += 1;
        perfectStreak += 1;

        let placedW = top.w;
        let placedX = top.x;
        let expanded = false;

        // Every 3 consecutive perfect drops widens the gift box!
        if (perfectStreak % 3 === 0 && placedW < BASE_W) {
          const nextW = Math.min(BASE_W, placedW + EXPAND_STEP_W);
          placedX = clamp(placedX - (nextW - placedW) / 2, 16, STAGE_W - nextW - 16);
          placedW = nextW;
          expanded = true;
        }

        const heightBonus = Math.floor(floorCount / 5) * 2;
        const streakPts = 15 + Math.min(perfectStreak - 1, 5) * 5;
        const totalPts = streakPts + heightBonus + (expanded ? 10 : 0);

        tower.push({
          x: placedX,
          y: gift.targetY,
          w: placedW,
          h: BLOCK_H,
          themeIdx: gift.themeIdx,
          perfect: true,
          landSquash: 1,
          glowTimer: 1,
        });

        apiRef.current.addScore(totalPts);
        playArcadeTone(expanded ? 'fanfare' : perfectStreak >= 2 ? 'star' : 'pickup');
        triggerHaptic(perfectStreak >= 3 ? [18, 28, 18] : 16);

        shockwaves.push({
          x: placedX,
          y: gift.targetY,
          w: placedW,
          h: BLOCK_H,
          life: 1,
        });
        addBurst(placedX + placedW / 2, gift.targetY + BLOCK_H / 2, '#fde047', 16, true);
        addBurst(
          placedX + placedW / 2,
          gift.targetY + BLOCK_H / 2,
          GIFT_THEMES[gift.themeIdx].bodyLight,
          8
        );

        const label = expanded
          ? `WIDENED! +${totalPts}`
          : perfectStreak >= 2
            ? `PERFECT ×${perfectStreak}! +${totalPts}`
            : `PERFECT! +${totalPts}`;
        addPopup(placedX + placedW / 2, gift.targetY - 14, label, '#fef08a', expanded ? 20 : 18);

        if (floorCount % 10 === 0) {
          bannerText = `FLOOR ${floorCount} · SKY HIGH!`;
          bannerTimer = 1.4;
        }

        updateCameraTarget();
        activeGift = spawnActiveGift();
        return;
      }

      // Case 3: Partial overlap — stack the overlapping piece and slice off the overhang!
      floorCount += 1;
      perfectStreak = 0;

      const heightBonus = Math.floor(floorCount / 5);
      const pts = 10 + heightBonus;

      tower.push({
        x: overlapLeft,
        y: gift.targetY,
        w: overlapW,
        h: BLOCK_H,
        themeIdx: gift.themeIdx,
        perfect: false,
        landSquash: 0.72,
        glowTimer: 0,
      });

      // Spawn the sliced overhanging gift piece tumbling away
      const cutOnLeft = gift.x < top.x;
      const sliceX = cutOnLeft ? gift.x : top.x + top.w;
      const sliceW = gift.w - overlapW;
      if (sliceW > 1.5) {
        slices.push({
          x: sliceX,
          y: gift.targetY,
          w: sliceW,
          h: BLOCK_H,
          vx: cutOnLeft ? -72 : 72,
          vy: -35,
          angle: 0,
          spin: cutOnLeft ? -3.6 : 3.6,
          themeIdx: gift.themeIdx,
          life: 1.3,
        });
      }

      apiRef.current.addScore(pts);
      playArcadeTone('pickup');
      triggerHaptic(10);
      addBurst(overlapLeft + overlapW / 2, gift.targetY + BLOCK_H, '#ffffff', 7);
      addPopup(overlapLeft + overlapW / 2, gift.targetY - 12, `+${pts}`, '#ffffff', 16);

      if (floorCount % 10 === 0) {
        bannerText = `FLOOR ${floorCount}!`;
        bannerTimer = 1.25;
      }

      updateCameraTarget();
      activeGift = spawnActiveGift();
    };

    const triggerDrop = () => {
      if (!apiRef.current.isLive()) return;
      if (!activeGift || activeGift.mode !== 'gliding') return;

      const top = getTopBlock();
      playArcadeTone('tap');
      activeGift = {
        mode: 'dropping',
        x: activeGift.x,
        y: activeGift.y,
        targetY: top.y - BLOCK_H,
        w: activeGift.w,
        vy: 1450,
        themeIdx: activeGift.themeIdx,
      };
    };

    triggerDropRef.current = triggerDrop;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
        if (apiRef.current.isLive()) {
          e.preventDefault();
          triggerDrop();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    /* ---- Rendering Helpers ---- */
    const drawBackground = () => {
      // Smoothly shift sky palette as altitude increases (0..30+ floors)
      const t1 = clamp(floorCount / 14, 0, 1);
      const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      if (floorCount < 14) {
        sky.addColorStop(0, '#071a2f');
        sky.addColorStop(0.55, '#0f3352');
        sky.addColorStop(1, '#1d4d5e');
      } else {
        sky.addColorStop(0, '#050b1f');
        sky.addColorStop(0.5, '#0b2540');
        sky.addColorStop(1, '#163d4a');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Twinkling winter stars
      for (const s of stars) {
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(elapsedTotal * 2.1 + s.phase));
        ctx.fillStyle = `rgba(254, 249, 195, ${alpha * (0.55 + t1 * 0.45)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }

      // Northern Lights Aurora ribbon once player reaches Floor 8+
      if (floorCount >= 8) {
        const auroraAlpha = clamp((floorCount - 7) / 8, 0, 0.34);
        ctx.save();
        const aurGrad = ctx.createLinearGradient(0, 50, STAGE_W, 210);
        aurGrad.addColorStop(0, `rgba(16, 185, 129, 0)`);
        aurGrad.addColorStop(0.35, `rgba(52, 211, 153, ${auroraAlpha})`);
        aurGrad.addColorStop(0.68, `rgba(251, 191, 36, ${auroraAlpha * 0.72})`);
        aurGrad.addColorStop(1, `rgba(16, 185, 129, 0)`);
        ctx.fillStyle = aurGrad;
        ctx.beginPath();
        ctx.moveTo(0, 125 + Math.sin(elapsedTotal * 0.8) * 14);
        ctx.bezierCurveTo(
          STAGE_W * 0.3,
          65 + Math.cos(elapsedTotal * 0.65) * 18,
          STAGE_W * 0.7,
          175 + Math.sin(elapsedTotal * 0.75) * 16,
          STAGE_W,
          105 + Math.cos(elapsedTotal * 0.9) * 12
        );
        ctx.lineTo(STAGE_W, 185);
        ctx.bezierCurveTo(
          STAGE_W * 0.7,
          235,
          STAGE_W * 0.3,
          145,
          0,
          195
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Distant snowy Christmas pine silhouettes anchored near ground (parallax with cameraY)
      const groundScreenY = BASE_TOP_Y + BLOCK_H - cameraY * 0.55;
      if (groundScreenY < STAGE_H + 140) {
        ctx.fillStyle = 'rgba(7, 37, 29, 0.72)';
        const trees = [
          { x: 34, h: 72, w: 44 },
          { x: 84, h: 52, w: 34 },
          { x: 318, h: 56, w: 36 },
          { x: 368, h: 78, w: 48 },
        ];
        for (const tr of trees) {
          ctx.beginPath();
          ctx.moveTo(tr.x, groundScreenY - tr.h);
          ctx.lineTo(tr.x - tr.w / 2, groundScreenY + 20);
          ctx.lineTo(tr.x + tr.w / 2, groundScreenY + 20);
          ctx.closePath();
          ctx.fill();
        }

        // Snowy hill floor
        ctx.fillStyle = '#e2edf7';
        ctx.beginPath();
        ctx.ellipse(STAGE_W / 2, groundScreenY + 46, STAGE_W * 0.72, 54, 0, Math.PI, TAU);
        ctx.fill();
      }

      // Soft drifting snowflakes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      for (const sf of snow) {
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r, 0, TAU);
        ctx.fill();
      }
    };

    const drawPlinth = () => {
      const plinthTop = BASE_TOP_Y + BLOCK_H - cameraY;
      if (plinthTop > STAGE_H + 20) return;

      const pw = BASE_W + 26;
      const px = (STAGE_W - pw) / 2;
      const grad = ctx.createLinearGradient(px, plinthTop, px, plinthTop + 80);
      grad.addColorStop(0, '#5c141a');
      grad.addColorStop(1, '#2b080c');
      drawRoundedRect(ctx, px, plinthTop, pw, 90, 10);
      ctx.fillStyle = grad;
      ctx.fill();

      // Gold trim bar across the plinth top
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + 8, plinthTop + 2, pw - 16, 4);

      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, px + 0.5, plinthTop + 0.5, pw - 1, 89, 10);
      ctx.stroke();
    };

    const drawHudOverlay = () => {
      // Top-left Floor badge
      ctx.save();
      drawRoundedRect(ctx, 14, 14, 108, 30, 15);
      ctx.fillStyle = 'rgba(7, 21, 38, 0.68)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = '800 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`FLOOR  ${floorCount}`, 68, 29.5);

      // Top-right Perfect Streak badge when active
      if (perfectStreak >= 2) {
        const text = `PERFECT ×${perfectStreak}`;
        drawRoundedRect(ctx, STAGE_W - 134, 14, 120, 30, 15);
        ctx.fillStyle = 'rgba(217, 119, 6, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.font = '900 12px system-ui, -apple-system, sans-serif';
        ctx.fillText(text, STAGE_W - 74, 29.5);
      }

      // First-drop tap prompt
      if (floorCount === 0 && apiRef.current.isLive()) {
        const pulse = 0.65 + 0.35 * Math.sin(elapsedTotal * 5);
        ctx.globalAlpha = pulse;
        drawRoundedRect(ctx, STAGE_W / 2 - 110, STAGE_H - 54, 220, 34, 17);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '800 13px system-ui, -apple-system, sans-serif';
        ctx.fillText('TAP ANYWHERE TO DROP!', STAGE_W / 2, STAGE_H - 36.5);
      }

      // Milestone banner (Floor 10, 20, 30...)
      if (bannerTimer > 0 && bannerText) {
        const alpha = clamp(bannerTimer / 0.4, 0, 1);
        ctx.globalAlpha = alpha;
        drawRoundedRect(ctx, STAGE_W / 2 - 118, 62, 236, 34, 17);
        ctx.fillStyle = 'rgba(180, 83, 9, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.font = '900 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(bannerText, STAGE_W / 2, 79.5);
      }
      ctx.restore();
    };

    /* ---- Main Animation Loop ---- */
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsedTotal += dt;

      const isLive = apiRef.current.isLive();

      // Update ambient snow always
      for (const sf of snow) {
        sf.y += sf.vy * dt;
        sf.x += Math.sin(elapsedTotal * 1.4 + sf.phase) * sf.drift * dt;
        if (sf.y > STAGE_H + 8) {
          sf.y = -8;
          sf.x = rng() * STAGE_W;
        }
        if (sf.x < -8) sf.x = STAGE_W + 8;
        if (sf.x > STAGE_W + 8) sf.x = -8;
      }

      // Smooth camera upward glide
      cameraY += (targetCameraY - cameraY) * Math.min(1, dt * 7.5);
      shake = Math.max(0, shake - dt * 28);
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);

      // Update tower landing spring & glow decay
      for (const b of tower) {
        if (b.landSquash > 0) b.landSquash = Math.max(0, b.landSquash - dt * 6.5);
        if (b.glowTimer > 0) b.glowTimer = Math.max(0, b.glowTimer - dt * 1.6);
      }

      // Update gameplay during live play
      if (isLive) {
        if (!activeGift) {
          missRespawnTimer -= dt;
          if (missRespawnTimer <= 0) {
            activeGift = spawnActiveGift();
          }
        } else if (activeGift.mode === 'gliding') {
          activeGift.x += activeGift.vx * dt;
          const minX = 12;
          const maxX = STAGE_W - activeGift.w - 12;
          if (activeGift.x <= minX) {
            activeGift.x = minX;
            activeGift.vx = Math.abs(activeGift.vx);
          } else if (activeGift.x >= maxX) {
            activeGift.x = maxX;
            activeGift.vx = -Math.abs(activeGift.vx);
          }
        } else if (activeGift.mode === 'dropping') {
          activeGift.vy += GRAVITY * 1.8 * dt;
          activeGift.y += activeGift.vy * dt;
          if (activeGift.y >= activeGift.targetY) {
            activeGift.y = activeGift.targetY;
            resolveLanding(activeGift);
          }
        }
      }

      // Update tumbling overhang slices
      for (let i = slices.length - 1; i >= 0; i--) {
        const s = slices[i];
        s.vy += GRAVITY * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.angle += s.spin * dt;
        s.life -= dt;
        if (s.life <= 0 || s.y - cameraY > STAGE_H + 120) {
          slices.splice(i, 1);
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += 320 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // Update shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        shockwaves[i].life -= dt * 2.5;
        if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
      }

      // Update floating popups
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].y -= 48 * dt;
        popups[i].life -= dt * 1.35;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }

      /* ---- Render Frame ---- */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      if (shake > 0.2) {
        ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
      }

      drawBackground();
      drawPlinth();

      // Subtle vertical drop guide & crane ribbon string for the gliding gift
      if (activeGift && activeGift.mode === 'gliding') {
        const screenY = activeGift.y - cameraY;
        const top = getTopBlock();
        const topScreenY = top.y - cameraY;
        const cx = activeGift.x + activeGift.w / 2;

        // Golden crane string from top of screen to bow
        ctx.save();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, screenY - 5);
        ctx.stroke();

        // Soft alignment shadow beam below the gift
        const beamGrad = ctx.createLinearGradient(0, screenY + BLOCK_H, 0, topScreenY);
        beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.12)');
        beamGrad.addColorStop(1, 'rgba(254, 249, 195, 0.02)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(activeGift.x, screenY + BLOCK_H, activeGift.w, Math.max(0, topScreenY - (screenY + BLOCK_H)));
        ctx.restore();
      }

      // Draw visible stacked tower gifts
      for (let i = 0; i < tower.length; i++) {
        const b = tower[i];
        const sy = b.y - cameraY;
        if (sy > STAGE_H + 50 || sy + b.h < -50) continue;
        drawGiftBox(ctx, b.x, sy, b.w, b.h, b.themeIdx, {
          perfectGlow: b.glowTimer,
          squash: b.landSquash,
        });
      }

      // Draw shockwave rings on perfect stack
      for (const sw of shockwaves) {
        const expand = (1 - sw.life) * 26;
        const sy = sw.y - cameraY;
        ctx.save();
        ctx.globalAlpha = clamp(sw.life, 0, 1);
        drawRoundedRect(
          ctx,
          sw.x - expand / 2,
          sy - expand / 3,
          sw.w + expand,
          sw.h + (expand * 2) / 3,
          10
        );
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3 * sw.life;
        ctx.stroke();
        ctx.restore();
      }

      // Draw active gliding or dropping gift
      if (activeGift) {
        const sy = activeGift.y - cameraY;
        if (activeGift.mode === 'dropping') {
          // Subtle downward speed trail
          ctx.fillStyle = 'rgba(254, 249, 195, 0.16)';
          ctx.fillRect(activeGift.x + 2, sy - 24, activeGift.w - 4, 24);
        }
        drawGiftBox(ctx, activeGift.x, sy, activeGift.w, BLOCK_H, activeGift.themeIdx, {
          withBow: true,
        });
      }

      // Draw tumbling sliced overhang pieces
      for (const s of slices) {
        const sy = s.y - cameraY;
        ctx.save();
        ctx.globalAlpha = clamp(s.life, 0, 1);
        ctx.translate(s.x + s.w / 2, sy + s.h / 2);
        ctx.rotate(s.angle);
        drawGiftBox(ctx, -s.w / 2, -s.h / 2, s.w, s.h, s.themeIdx);
        ctx.restore();
      }

      // Draw particles
      for (const p of particles) {
        const sy = p.y - cameraY;
        ctx.save();
        ctx.globalAlpha = clamp(p.life, 0, 1);
        ctx.fillStyle = p.color;
        if (p.star) {
          ctx.translate(p.x, sy);
          ctx.rotate(elapsedTotal * 4);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, sy, p.size * 0.55, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw score popups
      for (const pop of popups) {
        const sy = pop.y - cameraY;
        ctx.save();
        ctx.globalAlpha = clamp(pop.life, 0, 1);
        ctx.font = `900 ${pop.size}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(pop.text, pop.x, sy);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, sy);
        ctx.restore();
      }

      drawHudOverlay();
      ctx.restore();

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="game-canvas-wrap">
      <p id={descId} className="visually-hidden">
        Present Drop Tower Stacker: tap anywhere or press Space to drop each gliding Christmas gift
        onto your tower. Land perfectly centered drops for combo multipliers and wider boxes!
      </p>
      <canvas
        ref={canvasRef}
        className="game-canvas"
        aria-label="Present Drop Tower Stacker game canvas"
        aria-describedby={descId}
        style={{ touchAction: 'none', cursor: 'pointer' }}
        onPointerDown={(e) => {
          e.preventDefault();
          triggerDropRef.current();
        }}
      />
    </div>
  );
}
