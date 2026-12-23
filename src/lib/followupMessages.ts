import type { AdminUnifiedRecord } from '../types.ts';
import { normalizeDialDigits } from './phoneFormat.ts';

export const JB_MAPS_URL = 'https://maps.app.goo.gl/brF9Ecxo2kBUiTPM9';
export const JB_WAZE_URL = 'https://waze.com/ul/hw23b3j6fw';
export const REMIND_TMR_IMAGE_PATH = '/remind-tomorrow-card.jpg';

function buildWaLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Exciting, short "TOMORROW IS THE NIGHT!" reminder text:
 * - Transport guests: warm "we're coming to pick you up!" + pickup details (NO parking instructions)
 * - Driving / self-transport guests: Google Maps + Waze + parking instructions + Doors open 7:15 PM
 */
export function buildTomorrowReminderText(rec: AdminUnifiedRecord): string {
  const name = (rec.soulName || 'friend').trim();
  const seats = Math.max(1, Number(rec.memberCount) || 1);
  const seatWord = seats === 1 ? '1 seat' : `${seats} seats`;

  if (rec.campus === 'sg') {
    return [
      `Hi ${name}! *TOMORROW IS THE NIGHT!* 🎄🔥`,
      ``,
      `We’ve saved *${seatWord}* just for you at *Jesus, the King of Glory — Christmas Celebration!* ❤️✨`,
      ``,
      `📅 Saturday, 19 December 2026`,
      `⏰ *6:00 PM*`,
      `📍 Yuanju Wellness, Singapore`,
      ``,
      `Can’t wait to celebrate together with you! 🙌✨`,
    ].join('\n');
  }

  if (rec.needsTransport) {
    const area = (rec.pickupArea || rec.address || '').trim();
    const time = (rec.transportPickupTime || '').trim();
    const driver = (rec.transportDriver || '').trim();
    const pickupParts = [
      area || 'Location TBC',
      time ? `⏰ ${time}` : '',
      driver ? `🚗 ${driver}` : '',
    ].filter(Boolean);

    return [
      `Hi ${name}! *TOMORROW IS THE NIGHT!* 🎄🔥`,
      ``,
      `We’ve saved *${seatWord}* just for you — and *we’re coming to pick you up* to celebrate Christmas together! 🚐❤️✨`,
      ``,
      `📅 Thu, 24 Dec 2026`,
      `⏰ *7:30 PM* (Doors open *7:15 PM*)`,
      `📍 Menara Zurich, Level 8, Auditorium 3, JB`,
      `🚐 *Pickup:* ${pickupParts.join(' · ')}`,
      `_(Be ready 5 mins earlier — we’ll bring you right there!)_`,
      ``,
      `See you tomorrow night! 🙌✨`,
    ].join('\n');
  }

  return [
    `Hi ${name}! *TOMORROW IS THE NIGHT!* 🎄🔥`,
    ``,
    `We’ve saved *${seatWord}* just for you at *Jesus, the King of Glory* — come ready for joy, music, drama & an unforgettable Christmas Eve! ❤️✨`,
    ``,
    `📅 Thu, 24 Dec 2026`,
    `⏰ *7:30 PM* (Doors open *7:15 PM*)`,
    `📍 Menara Zurich, Level 8, Auditorium 3, JB`,
    `🅿️ *Parking:* Park at *Menara Zurich* basement / nearby street lots & take the lift to *Level 8*.`,
    ``,
    `🗺️ Google Maps: ${JB_MAPS_URL}`,
    `🚗 Waze: ${JB_WAZE_URL}`,
    ``,
    `See you tomorrow night! 🙌✨`,
  ].join('\n');
}

export function buildTomorrowReminderWaUrl(rec: AdminUnifiedRecord): string {
  const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
  return buildWaLink(digits, buildTomorrowReminderText(rec));
}

/**
 * Shares the exciting TOMORROW! Christmas Eve poster image + personalized reminder text directly
 * into WhatsApp on supported phones (iOS / Android), and gracefully falls back to wa.me link.
 */
export async function shareTomorrowReminderWithImage(rec: AdminUnifiedRecord): Promise<'shared' | 'wa_opened'> {
  const text = buildTomorrowReminderText(rec);
  const waUrl = buildTomorrowReminderWaUrl(rec);

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && rec.campus !== 'sg') {
      const res = await fetch(REMIND_TMR_IMAGE_PATH);
      if (res.ok) {
        const blob = await res.blob();
        const file = new File([blob], 'see-you-tomorrow-christmas-eve.jpg', {
          type: blob.type || 'image/jpeg',
        });
        const shareData: ShareData = { files: [file], text };
        if (typeof navigator.canShare === 'function' && navigator.canShare(shareData)) {
          await navigator.share(shareData);
          return 'shared';
        }
      }
    }
  } catch (err) {
    // If user cancelled native share sheet, don't force-open WhatsApp fallback
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }

  if (waUrl) {
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }
  return 'wa_opened';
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
