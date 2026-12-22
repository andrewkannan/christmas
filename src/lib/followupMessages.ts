import type { AdminUnifiedRecord } from '../types.ts';
import { normalizeDialDigits } from './phoneFormat.ts';

function buildWaLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * 1-tap "Excited to see you tomorrow!" reminder message for confirmed / Will Be Coming guests (23 Dec).
 */
export function buildTomorrowReminderWaUrl(rec: AdminUnifiedRecord): string {
  const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
  const name = (rec.soulName || 'friend').trim();
  const seats = Math.max(1, Number(rec.memberCount) || 1);
  const seatWord = seats === 1 ? '1 seat' : `${seats} seats`;

  const msg =
    rec.campus === 'sg'
      ? `Hi ${name}! 🎄✨\n\nWe’re so excited to see you *tomorrow* at our *Christmas Celebration Service*! ❤️\n\n📅 Saturday, 19 December 2026\n⏰ 6:00 PM\n📍 Yuanju Wellness, Singapore\n🎟️ Seats reserved: *${seatWord}*\n\nCan’t wait to celebrate together with you!`
      : `Hi ${name}! 🎄✨\n\nWe’re so excited to see you *tomorrow* at *Jesus, the King of Glory — Christmas Celebration*! ❤️\n\n📅 Thursday, 24 December 2026\n⏰ 7:30 PM (Doors open 7:00 PM)\n📍 Menara Zurich, Level 8, Auditorium 3, JB\n🎟️ Seats reserved: *${seatWord}*\n\nCan’t wait to celebrate together with you!`;

  return buildWaLink(digits, msg);
}

/**
 * 1-tap "Thank you for joining us!" post-event message for guests who attended on Christmas Eve.
 */
export function buildThankYouAttendedWaUrl(rec: AdminUnifiedRecord): string {
  const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
  const name = (rec.soulName || 'friend').trim();

  const msg =
    rec.campus === 'sg'
      ? `Hi ${name}! 💛🎄\n\nThank you so much for joining us at our *Christmas Celebration Service*! It was truly a joy having you with us.\n\nWe pray this Christmas brings peace, joy, and blessings to you and your loved ones. We’d love to welcome you back anytime! ❤️`
      : `Hi ${name}! 💛🎄\n\nThank you so much for joining us at *Jesus, the King of Glory — Christmas Celebration*! It was truly a joy having you with us.\n\nWe pray this Christmas brings peace, joy, and blessings to you and your loved ones. We’d love to welcome you back anytime! ❤️`;

  return buildWaLink(digits, msg);
}
