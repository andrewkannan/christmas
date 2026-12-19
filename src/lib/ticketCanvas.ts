import type { EventSettings } from '../types.ts';
import {
  KING_OF_GLORY_INVITE,
  VENUE_ADDRESS_LABEL,
  VENUE_FULL_LABEL,
} from '../invite/kingOfGloryInvite.ts';
import {
  SINGAPORE_INVITE,
  SG_VENUE_ADDRESS_LABEL,
  SG_VENUE_FULL_LABEL,
} from '../invite/singaporeInvite.ts';

function formatReadableDateClient(eventDateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(eventDateIso);
  if (!match) return `${KING_OF_GLORY_INVITE.dateLabel} · ${KING_OF_GLORY_INVITE.timeLabel}`;
  const [, year, month, day, hourStr, minStr] = match;
  const dateObj = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const monthName = dateObj.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const hour24 = Number(hourStr);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${weekday}, ${Number(day)} ${monthName} ${year} · ${hour12}:${minStr} ${period}`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const probe = current ? `${current} ${word}` : word;
    if (ctx.measureText(probe).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = probe;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Draws the Manger & Crown emblem centered at (cx, cy). */
function drawMangerCrownCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx - 60 * scale, cy - 46 * scale);
  ctx.scale(scale, scale);

  // Gold Crown
  ctx.fillStyle = '#f5d27b';
  ctx.beginPath();
  ctx.moveTo(38, 30);
  ctx.lineTo(34, 8);
  ctx.lineTo(48, 20);
  ctx.lineTo(60, 4);
  ctx.lineTo(72, 20);
  ctx.lineTo(86, 8);
  ctx.lineTo(82, 30);
  ctx.closePath();
  ctx.fill();

  for (const [px, py] of [
    [34, 7],
    [60, 3.5],
    [86, 7],
  ] as const) {
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(37, 29, 46, 5, 1.5);
  ctx.fill();

  // Golden Straw
  ctx.fillStyle = '#e9b65c';
  ctx.beginPath();
  const strawPoints: ReadonlyArray<[number, number]> = [
    [18, 46],
    [24, 36],
    [28, 44],
    [34, 33],
    [40, 43],
    [46, 34],
    [52, 43],
    [58, 33],
    [64, 43],
    [70, 34],
    [76, 43],
    [82, 33],
    [88, 44],
    [94, 36],
    [100, 46],
  ];
  strawPoints.forEach(([sx, sy], idx) => {
    if (idx === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fill();

  // Wooden Manger Crib
  ctx.fillStyle = '#b97b32';
  ctx.beginPath();
  ctx.moveTo(14, 45);
  ctx.lineTo(106, 45);
  ctx.lineTo(96, 66);
  ctx.lineTo(24, 66);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(30, 64);
  ctx.lineTo(44, 64);
  ctx.lineTo(30, 90);
  ctx.lineTo(20, 90);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(76, 64);
  ctx.lineTo(90, 64);
  ctx.lineTo(100, 90);
  ctx.lineTo(90, 90);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Draws a decorative gold corner flourish at (x, y) rotated into each corner. */
function drawCornerFlourish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX: 1 | -1,
  flipY: 1 | -1,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0, 26, 12, 44, 38, 52);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(26, 0, 44, 12, 52, 38);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintTicketCanvas(params: {
  guestName: string;
  settings: EventSettings;
  campus?: 'jb' | 'sg';
}): HTMLCanvasElement | null {
  const { guestName, settings, campus = 'jb' } = params;
  const isSg = campus === 'sg';
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const serifFont = '"Cormorant Garamond", "Iowan Old Style", "Palatino Linotype", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

  // Warm invitation parchment canvas backdrop
  const bgColor = '#f3ead6';
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle gold/crimson glow behind the stamp card
  const topAura = ctx.createRadialGradient(540, 260, 10, 540, 260, 700);
  topAura.addColorStop(0, 'rgba(155, 20, 24, 0.16)');
  topAura.addColorStop(0.6, 'rgba(200, 146, 42, 0.12)');
  topAura.addColorStop(1, 'rgba(155, 20, 24, 0)');
  ctx.fillStyle = topAura;
  ctx.fillRect(0, 0, canvas.width, 980);

  const cardX = 64;
  const cardY = 58;
  const cardW = canvas.width - 128;
  const cardH = canvas.height - 116;

  // Outer Royal Crimson Postage-Stamp Card
  ctx.save();
  ctx.shadowColor = 'rgba(42, 16, 11, 0.24)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  const outerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  outerGrad.addColorStop(0, '#8d1115');
  outerGrad.addColorStop(0.5, '#7c0c0f');
  outerGrad.addColorStop(1, '#580709');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 36);
  ctx.fill();
  ctx.restore();

  // Scalloped Postage-Stamp Perforations around the outer edge
  ctx.fillStyle = bgColor;
  const stepX = 56;
  for (let x = cardX + 46; x <= cardX + cardW - 46; x += stepX) {
    ctx.beginPath();
    ctx.arc(x, cardY, 12, 0, Math.PI * 2);
    ctx.arc(x, cardY + cardH, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  const stepY = 56;
  for (let y = cardY + 46; y <= cardY + cardH - 46; y += stepY) {
    ctx.beginPath();
    ctx.arc(cardX, y, 12, 0, Math.PI * 2);
    ctx.arc(cardX + cardW, y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner Warm Cream Paper Invitation Sheet
  const paperX = cardX + 26;
  const paperY = cardY + 26;
  const paperW = cardW - 52;
  const paperH = cardH - 52;

  ctx.fillStyle = '#fbf6e8';
  ctx.beginPath();
  ctx.roundRect(paperX, paperY, paperW, paperH, 24);
  ctx.fill();

  // Royal Crimson & 24k Gold Filigree Hero Header inside the paper
  const headerH = 515;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(paperX + 14, paperY + 14, paperW - 28, headerH, 20);
  const topGrad = ctx.createLinearGradient(paperX, paperY, paperX + paperW, paperY + headerH);
  topGrad.addColorStop(0, '#5c0709');
  topGrad.addColorStop(0.5, '#9b1418');
  topGrad.addColorStop(1, '#5c0709');
  ctx.fillStyle = topGrad;
  ctx.fill();

  const goldSpot = ctx.createRadialGradient(540, paperY + 160, 10, 540, paperY + 160, 420);
  goldSpot.addColorStop(0, 'rgba(245, 210, 123, 0.34)');
  goldSpot.addColorStop(1, 'rgba(245, 210, 123, 0)');
  ctx.fillStyle = goldSpot;
  ctx.fill();
  ctx.restore();

  // Inner Gold Filigree Frame & Corner Flourishes inside Header
  const frameX = paperX + 32;
  const frameY = paperY + 32;
  const frameW = paperW - 64;
  const frameH = headerH - 36;
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 210, 123, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, 16);
  ctx.stroke();
  ctx.restore();

  drawCornerFlourish(ctx, frameX + 14, frameY + 14, 1, 1, '#f5d27b');
  drawCornerFlourish(ctx, frameX + frameW - 14, frameY + 14, -1, 1, '#f5d27b');
  drawCornerFlourish(ctx, frameX + 14, frameY + frameH - 14, 1, -1, '#f5d27b');
  drawCornerFlourish(ctx, frameX + frameW - 14, frameY + frameH - 14, -1, -1, '#f5d27b');

  // Gold Manger & Crown Crest
  drawMangerCrownCrest(ctx, 540, paperY + 106, 1.05);

  // Church Brand & Tagline
  const churchShort = isSg ? SINGAPORE_INVITE.churchShortName : KING_OF_GLORY_INVITE.churchShortName;
  const churchFull = isSg ? SINGAPORE_INVITE.churchFullName : KING_OF_GLORY_INVITE.churchFullName;
  const tagline = isSg ? SINGAPORE_INVITE.tagline : KING_OF_GLORY_INVITE.tagline;
  const arriveBy = isSg ? SINGAPORE_INVITE.arriveByLabel : KING_OF_GLORY_INVITE.arriveByLabel;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5d27b';
  ctx.font = `800 20px ${sansFont}`;
  ctx.fillText(
    `${churchShort.toUpperCase()}  ·  ${churchFull}`,
    540,
    paperY + 194
  );

  ctx.fillStyle = 'rgba(251, 246, 232, 0.92)';
  ctx.font = `700 21px ${sansFont}`;
  ctx.fillText(tagline.toUpperCase(), 540, paperY + 230);

  // Display Serif Invitation Headline
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 54px ${serifFont}`;
  ctx.fillText(isSg ? SINGAPORE_INVITE.heroHeadline : 'Come celebrate Christmas with us', 540, paperY + 298);

  // Warm Invitation Lead
  ctx.fillStyle = '#fde68a';
  ctx.font = `600 24px ${sansFont}`;
  ctx.fillText(
    isSg
      ? 'Join us to celebrate Jesus, the King of Glory — Psalms 24:10'
      : 'You’re warmly invited to a Christmas Celebration evening with us.',
    540,
    paperY + 350
  );

  // Greatest Gift Promise Ribbon inside Hero
  const promiseY = paperY + 435;
  ctx.fillStyle = 'rgba(245, 210, 123, 0.16)';
  ctx.strokeStyle = 'rgba(245, 210, 123, 0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(160, promiseY - 36, 760, 56, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = `700 22px ${sansFont}`;
  ctx.fillText('✨ Join our Celebration Service & receive the Greatest Gift there', 540, promiseY - 1);

  // Honored Guest Name on Cream Paper
  const guestY = paperY + 590;
  ctx.fillStyle = '#8b5e14';
  ctx.font = `800 20px ${sansFont}`;
  ctx.fillText('PERSONAL VIP INVITATION FOR', 540, guestY);

  ctx.fillStyle = '#7c0c0f';
  ctx.font = `900 54px ${serifFont}`;
  ctx.fillText(guestName, 540, guestY + 62);

  // Perforated Gold Ticket Divider
  const divY = paperY + 695;
  ctx.strokeStyle = 'rgba(200, 146, 42, 0.55)';
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(paperX + 46, divY);
  ctx.lineTo(paperX + paperW - 46, divY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Date & Time
  ctx.fillStyle = '#8b5e14';
  ctx.font = `800 20px ${sansFont}`;
  ctx.fillText('CHRISTMAS CELEBRATION · DATE & TIME', 540, divY + 54);

  ctx.fillStyle = '#2a1810';
  ctx.font = `800 35px ${sansFont}`;
  ctx.fillText(
    `${formatReadableDateClient(settings.eventDateIso)}  (Arrive by ${arriveBy})`,
    540,
    divY + 102
  );

  // Venue
  const rawVenue = (settings.venueName || '').trim();
  const displayVenue = isSg
    ? SG_VENUE_FULL_LABEL
    : !rawVenue || /Starlight Atrium/i.test(rawVenue)
      ? VENUE_FULL_LABEL
      : rawVenue;
  const rawAddr = (settings.venueAddress || '').trim();
  const displayAddr = isSg
    ? `${SG_VENUE_ADDRESS_LABEL} · Nearest MRT: ${SINGAPORE_INVITE.venue.nearestMrt}`
    : !rawAddr || /Central Walk/i.test(rawAddr)
      ? VENUE_ADDRESS_LABEL
      : rawAddr;

  ctx.fillStyle = '#8b5e14';
  ctx.font = `800 20px ${sansFont}`;
  ctx.fillText('VENUE & GUIDELINE ROUTE', 540, divY + 166);

  ctx.fillStyle = '#2a1810';
  ctx.font = `800 34px ${sansFont}`;
  const venueLines = wrapLines(ctx, displayVenue, 760);
  let vy = divY + 212;
  for (const vLine of venueLines.slice(0, 2)) {
    ctx.fillText(vLine, 540, vy);
    vy += 40;
  }

  if (displayAddr) {
    ctx.fillStyle = '#604535';
    ctx.font = `600 24px ${sansFont}`;
    const addrLines = wrapLines(ctx, displayAddr, 760);
    for (const aLine of addrLines.slice(0, 2)) {
      ctx.fillText(aLine, 540, vy + 2);
      vy += 32;
    }
  }

  // Christmas Blessing Gift Entitlement Footer
  const giftClean = (settings.giftDescription || 'Christmas Blessing Gift').replace(/\s+Pack$/i, '');
  const giftBoxY = paperY + paperH - 146;
  ctx.fillStyle = '#fff9eb';
  ctx.strokeStyle = '#c8922a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(148, giftBoxY, 784, 112, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7c0c0f';
  ctx.font = `900 27px ${sansFont}`;
  ctx.fillText(`🎁  ${giftClean.toUpperCase()}`, 540, giftBoxY + 48);

  ctx.fillStyle = '#8b5e14';
  ctx.font = `700 22px ${sansFont}`;
  ctx.fillText('Show our team to collect with us · Free Entry', 540, giftBoxY + 84);

  return canvas;
}

/**
 * Generates an Apple Wallet-style Christmas VIP Invitation Pass as a PNG Blob.
 */
export function renderPersonalizedETicketBlob(params: {
  guestName: string;
  redemptionCode?: string;
  settings: EventSettings;
  campus?: 'jb' | 'sg';
}): Promise<Blob | null> {
  const canvas = paintTicketCanvas(params);
  if (!canvas) return Promise.resolve(null);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

/**
 * Generates an Apple Wallet-style Christmas VIP Invitation Pass PNG data URL.
 */
export function renderPersonalizedETicketPng(params: {
  guestName: string;
  redemptionCode?: string;
  settings: EventSettings;
  campus?: 'jb' | 'sg';
}): string {
  const canvas = paintTicketCanvas(params);
  return canvas ? canvas.toDataURL('image/png') : '';
}

/**
 * Draws crisp minimalist line icons inside the soft blush circles on the postage-stamp card.
 */
function drawCardIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'calendar' | 'clock' | 'pin' | 'check',
  cx: number,
  cy: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'check') {
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 1);
    ctx.lineTo(cx - 2, cy + 9);
    ctx.lineTo(cx + 12, cy - 8);
    ctx.stroke();
  } else if (kind === 'calendar') {
    ctx.beginPath();
    ctx.roundRect(cx - 15, cy - 12, 30, 26, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 3);
    ctx.lineTo(cx + 15, cy - 3);
    ctx.moveTo(cx - 8, cy - 17);
    ctx.lineTo(cx - 8, cy - 10);
    ctx.moveTo(cx + 8, cy - 17);
    ctx.lineTo(cx + 8, cy - 10);
    ctx.stroke();
  } else if (kind === 'clock') {
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 6, cy + 4);
    ctx.stroke();
  } else if (kind === 'pin') {
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 12, Math.PI, 0, false);
    ctx.bezierCurveTo(cx + 12, cy + 5, cx + 4, cy + 12, cx, cy + 16);
    ctx.bezierCurveTo(cx - 4, cy + 12, cx - 12, cy + 5, cx - 12, cy - 4);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders the clean English Postage-Stamp VIP Invitation Card PNG matching the official
 * /register confirmation card design (warm parchment, crimson scalloped stamp border,
 * forest-green check + "YOU'RE IN, <NAME>!", saved seats, and crisp icon rows).
 */
function paintBilingualInviteCardCanvas(params: {
  guestName: string;
  seats: number;
  campus?: 'jb' | 'sg';
  invitedByName?: string;
  memberInvitedGuests?: ReadonlyArray<{ name: string; seats: number }>;
}): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  const isSg = params.campus === 'sg';
  const hasMemberGuests = Boolean(
    params.memberInvitedGuests && params.memberInvitedGuests.length > 0
  );
  const W = 1080;
  const H = hasMemberGuests ? 1270 : 1140;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const serifFont = 'Georgia, "Times New Roman", serif';
  const sansFont = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  const brandColor = isSg ? '#065f46' : '#8b0e15';
  const iconBgColor = isSg ? '#e1f5ec' : '#f4e1de';
  const checkGreen = '#1b4d3e';
  const outerBg = '#f7f1e6';
  const innerPaper = '#faf6ee';

  // 1. Warm Parchment Outer Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#faf5ec');
  bg.addColorStop(1, '#f3eadb');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Brand Header Strip (Crest + CCCJB Bilingual | JESUS THE KING OF GLORY)
  const headerY = 86;
  const crestCx = 94;
  ctx.save();
  ctx.fillStyle = '#c8922a';
  ctx.beginPath();
  ctx.arc(crestCx, headerY, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = brandColor;
  ctx.beginPath();
  ctx.arc(crestCx, headerY, 39, 0, Math.PI * 2);
  ctx.fill();
  drawMangerCrownCrest(ctx, crestCx, headerY + 3, 0.48);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#181412';
  ctx.font = `800 34px ${sansFont}`;
  ctx.fillText(isSg ? 'CCC SG Bilingual' : 'CCCJB Bilingual', 158, headerY + 12);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5e5045';
  ctx.font = `700 22px ${sansFont}`;
  ctx.fillText('JESUS THE KING OF GLORY', W - 52, headerY + 9);

  // 3. Signature Scalloped Postage-Stamp Border
  const stampX = 52;
  const stampY = 166;
  const stampW = W - 104;
  const stampH = H - stampY - 56;
  const borderThickness = 36;

  // Draw solid stamp rectangle then punch clean circular perforations along all 4 sides
  ctx.fillStyle = brandColor;
  ctx.fillRect(stampX, stampY, stampW, stampH);

  // Subtle dot texture inside the crimson stamp border
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let py = stampY + 8; py < stampY + stampH; py += 14) {
    for (let px = stampX + 8; px < stampX + stampW; px += 14) {
      if (
        px < stampX + borderThickness ||
        px > stampX + stampW - borderThickness ||
        py < stampY + borderThickness ||
        py > stampY + stampH - borderThickness
      ) {
        ctx.beginPath();
        ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Punch outer postage-stamp scallops with outerBg color
  ctx.fillStyle = outerBg;
  const holeR = 13;
  const stepX = stampW / 24;
  for (let i = 1; i < 24; i++) {
    const hx = stampX + i * stepX;
    ctx.beginPath();
    ctx.arc(hx, stampY, holeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, stampY + stampH, holeR, 0, Math.PI * 2);
    ctx.fill();
  }
  const countY = Math.round(stampH / stepX);
  const stepY = stampH / countY;
  for (let j = 1; j < countY; j++) {
    const hy = stampY + j * stepY;
    ctx.beginPath();
    ctx.arc(stampX, hy, holeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(stampX + stampW, hy, holeR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm ivory inner sheet
  const innerX = stampX + borderThickness;
  const innerY = stampY + borderThickness;
  const innerW = stampW - borderThickness * 2;
  const innerH = stampH - borderThickness * 2;
  ctx.fillStyle = innerPaper;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // 4. Inner Content (Clean Left-Aligned Editorial Layout Matching Reference)
  const padX = innerX + 64;
  const contentW = innerW - 128;
  let y = innerY + 76;

  // Two forest-green dots + eyebrow label
  ctx.fillStyle = checkGreen;
  ctx.beginPath();
  ctx.arc(padX + 10, y - 8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + 38, y - 8, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#5e5248';
  ctx.font = `700 22px ${sansFont}`;
  const eyebrowText = hasMemberGuests
    ? 'CHURCH FAMILY · REMINDER PASS'
    : params.invitedByName
      ? `SPECIALLY INVITED BY ${params.invitedByName.toUpperCase()}`
      : 'SPECIALLY INVITED · VIP PASS';
  ctx.fillText(eyebrowText, padX + 66, y);

  // Checkmark circle + "YOU'RE IN, <NAME>!"
  y += 96;
  drawCardIcon(ctx, 'check', padX + 26, y - 16, checkGreen);

  const cleanName = (params.guestName || 'Friend').trim().toUpperCase();
  const headlineText = `YOU’RE IN, ${cleanName}!`;
  let headSize = 52;
  ctx.font = `700 ${headSize}px ${serifFont}`;
  while (ctx.measureText(headlineText).width > contentW - 76 && headSize > 28) {
    headSize -= 2;
    ctx.font = `700 ${headSize}px ${serifFont}`;
  }
  ctx.fillStyle = brandColor;
  ctx.fillText(headlineText, padX + 70, y);

  // Warm subtitle with bold seat count (matching reference card typography)
  y += 66;
  const seats = Math.max(1, Math.round(params.seats || 1));
  const seatLabel = seats === 1 ? '1 seat' : `${seats} seats`;
  const totalInvitedSeats = (params.memberInvitedGuests ?? []).reduce(
    (sum, g) => sum + Math.max(1, g.seats || 1),
    0
  );

  const regularFont = `500 32px ${sansFont}`;
  const boldFont = `800 32px ${sansFont}`;
  const leadSegments: Array<{ text: string; bold?: boolean }> = hasMemberGuests
    ? [
        { text: 'We’ve saved ' },
        { text: `${seats} family ${seats === 1 ? 'seat' : 'seats'}`, bold: true },
        { text: ' + ' },
        {
          text: `${totalInvitedSeats} invited guest ${totalInvitedSeats === 1 ? 'seat' : 'seats'}`,
          bold: true,
        },
        { text: ' for you. See you at our Christmas Eve Celebration!' },
      ]
    : [
        { text: 'We’ve saved ' },
        { text: seatLabel, bold: true },
        {
          text: isSg
            ? ' for you. We’re expecting you at our Christmas Celebration!'
            : ' for you. We’re expecting you at our Christmas Eve Celebration!',
        },
      ];

  // Word-wrap inline bold/regular spans neatly across max 3 lines
  const words: Array<{ text: string; bold: boolean }> = [];
  for (const seg of leadSegments) {
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      words.push({ text: part, bold: Boolean(seg.bold) });
    }
  }
  const richLines: Array<Array<{ text: string; bold: boolean }>> = [[]];
  let lineWidth = 0;
  for (const token of words) {
    const isSpace = /^\s+$/.test(token.text);
    if (isSpace && richLines[richLines.length - 1].length === 0) continue;
    ctx.font = token.bold ? boldFont : regularFont;
    const tokenW = ctx.measureText(token.text).width;
    if (!isSpace && lineWidth + tokenW > contentW && richLines[richLines.length - 1].length > 0) {
      richLines.push([token]);
      lineWidth = tokenW;
    } else {
      richLines[richLines.length - 1].push(token);
      lineWidth += tokenW;
    }
  }

  ctx.fillStyle = '#261e1a';
  ctx.textAlign = 'left';
  for (const rLine of richLines.slice(0, 3)) {
    let cursorX = padX;
    for (const token of rLine) {
      ctx.font = token.bold ? boldFont : regularFont;
      ctx.fillText(token.text, cursorX, y);
      cursorX += ctx.measureText(token.text).width;
    }
    y += 46;
  }

  // If church member has invited guests, show clean guest list pill right below subtitle
  if (hasMemberGuests && params.memberInvitedGuests) {
    y += 8;
    const guestSummary = params.memberInvitedGuests
      .map((g) => `${g.name.trim()} (${g.seats})`)
      .join(' · ');
    const gText = `Guests you’re bringing: ${guestSummary}`;
    ctx.font = `700 24px ${sansFont}`;
    const gLines = wrapLines(ctx, gText, contentW - 44);
    const boxH = 34 + gLines.slice(0, 2).length * 34;
    ctx.fillStyle = '#eef8f3';
    ctx.strokeStyle = '#79c2a2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(padX, y - 22, contentW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    let gy = y + 10;
    for (const gl of gLines.slice(0, 2)) {
      ctx.fillText(gl, padX + 22, gy);
      gy += 34;
    }
    y += boxH + 14;
  }

  // 5. Three Crisp Icon Detail Rows (Date, Time, Venue)
  y += 34;
  const rows: ReadonlyArray<{
    icon: 'calendar' | 'clock' | 'pin';
    title: string;
    subtitle: string;
  }> = isSg
    ? [
        {
          icon: 'calendar',
          title: SINGAPORE_INVITE.dateLabel,
          subtitle: 'Christmas Celebration Service · Free Entry',
        },
        {
          icon: 'clock',
          title: SINGAPORE_INVITE.timeLabel,
          subtitle: 'Please arrive by 5:45 PM',
        },
        {
          icon: 'pin',
          title: SG_VENUE_FULL_LABEL,
          subtitle: `${SG_VENUE_ADDRESS_LABEL} · MacPherson MRT (200 m)`,
        },
      ]
    : [
        {
          icon: 'calendar',
          title: KING_OF_GLORY_INVITE.dateLabel,
          subtitle: 'Christmas Eve Celebration · Free Entry',
        },
        {
          icon: 'clock',
          title: KING_OF_GLORY_INVITE.timeLabel,
          subtitle: 'Please arrive by 7:15 PM · Park Level 4+ → Lift Level 8',
        },
        {
          icon: 'pin',
          title: `${KING_OF_GLORY_INVITE.venue.building}, ${KING_OF_GLORY_INVITE.venue.floor}`,
          subtitle: `${KING_OF_GLORY_INVITE.venue.room} · ${VENUE_ADDRESS_LABEL}`,
        },
      ];

  for (const row of rows) {
    const circleCx = padX + 38;
    const circleCy = y + 20;
    ctx.fillStyle = iconBgColor;
    ctx.beginPath();
    ctx.arc(circleCx, circleCy, 38, 0, Math.PI * 2);
    ctx.fill();
    drawCardIcon(ctx, row.icon, circleCx, circleCy, brandColor);

    const textX = padX + 102;
    const textW = contentW - 102;

    ctx.fillStyle = '#181412';
    ctx.font = `800 32px ${sansFont}`;
    ctx.fillText(row.title, textX, y + 12);

    ctx.fillStyle = '#5c4e44';
    ctx.font = `500 26px ${sansFont}`;
    const detailLines = wrapLines(ctx, row.subtitle, textW);
    let dy = y + 50;
    for (const dl of detailLines.slice(0, 3)) {
      ctx.fillText(dl, textX, dy);
      dy += 36;
    }

    y = Math.max(y + 114, dy + 22);
  }

  // 6. Clean Perks Strip at Bottom of Stamp (JB only)
  if (!isSg) {
    const perkY = innerY + innerH - 72;
    ctx.strokeStyle = 'rgba(139, 14, 21, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, perkY - 26);
    ctx.lineTo(innerX + innerW - 64, perkY - 26);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = brandColor;
    ctx.font = `800 24px ${sansFont}`;
    ctx.fillText('FREE ENTRY  ·  FREE FOOD  ·  LUCKY DRAW  ·  DRAMA & DANCE', W / 2, perkY + 14);
  }

  return canvas;
}

/**
 * Generates a personalized Bilingual (English + தமிழ்) Invitation Card PNG Blob
 * ready to copy to clipboard or share directly into WhatsApp.
 */
export function renderBilingualInviteCardBlob(params: {
  guestName: string;
  seats: number;
  campus?: 'jb' | 'sg';
  invitedByName?: string;
  memberInvitedGuests?: ReadonlyArray<{ name: string; seats: number }>;
}): Promise<Blob | null> {
  const canvas = paintBilingualInviteCardCanvas(params);
  if (!canvas) return Promise.resolve(null);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

