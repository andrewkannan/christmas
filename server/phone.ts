import type { EventSettings } from '../src/types.ts';

export interface PhoneValidationResult {
  valid: boolean;
  normalizedPhone: string;
  error?: string;
}

export function stripInvisibleChars(raw: string): string {
  return raw.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

/**
 * Normalizes local or international mobile numbers into clean E.164 digits (without '+')
 * suitable for https://wa.me/<digits>.
 */
export function normalizePhoneForWhatsApp(
  rawPhone: string,
  countryCodeInput: string
): PhoneValidationResult {
  let trimmed = stripInvisibleChars(rawPhone).trim();
  const cleanCountry = countryCodeInput.replace(/\D/g, '') || '60';

  if (!trimmed) {
    return { valid: false, normalizedPhone: '', error: 'Please enter your mobile number.' };
  }

  // Handle Excel numeric scientific notation (e.g. 1.11145E+09)
  if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      trimmed = String(Math.round(num));
    }
  }

  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');

  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      normalizedPhone: '',
      error: 'Please enter a valid mobile number (7 to 15 digits).',
    };
  }

  // Reject all-identical dummy digits like 00000000 or 11111111
  if (/^(\d)\1{6,}$/.test(digits)) {
    return {
      valid: false,
      normalizedPhone: '',
      error: 'Please enter a real mobile number so you can receive your e-invitation.',
    };
  }

  if (hasExplicitPlus) {
    // Fix common Malaysian typo "+6816..." -> "+6016..." (no +68 country code exists)
    if (cleanCountry === '60' && digits.startsWith('68') && digits.length === 11 && digits[2] === '1') {
      digits = '60' + digits.slice(2);
    } else if (digits.startsWith(`${cleanCountry}0`)) {
      digits = cleanCountry + digits.slice(cleanCountry.length + 1);
    }
    return { valid: true, normalizedPhone: digits };
  }

  if (digits.startsWith('00') && digits.length > 9) {
    return { valid: true, normalizedPhone: digits.slice(2) };
  }

  if (digits.startsWith('0')) {
    if (cleanCountry === '65' && digits.startsWith('01') && digits.length >= 10 && digits.length <= 11) {
      // Malaysian mobile entered on Singapore form without +60 (SG numbers never start with 01)
      digits = '60' + digits.slice(1);
    } else {
      digits = cleanCountry + digits.slice(1);
    }
  } else if (cleanCountry === '60' && (digits.startsWith('8') || digits.startsWith('9')) && digits.length === 8) {
    // 8-digit Singapore mobile entered without +65
    digits = '65' + digits;
  } else if (cleanCountry === '60' && digits.startsWith('65') && digits.length === 10) {
    // 10-digit Singapore mobile with 65 prefix (missing '+')
  } else if (
    cleanCountry === '60' &&
    /^[7-9]\d{9}$/.test(digits) &&
    !digits.startsWith('60')
  ) {
    // 10-digit Indian mobile entered without +91
    digits = '91' + digits;
  } else if (!digits.startsWith(cleanCountry) || digits.length <= 9) {
    // Malaysian mobile missing +60 / leading 0 (e.g. 105087004 -> 60105087004, 1111453807 -> 601111453807)
    digits = cleanCountry + digits;
  }

  if (digits.length < 8 || digits.length > 15) {
    return {
      valid: false,
      normalizedPhone: '',
      error: 'Please check your mobile number digits.',
    };
  }

  return { valid: true, normalizedPhone: digits };
}

export function formatReadableEventDate(eventDateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(eventDateIso);
  if (!match) return eventDateIso;
  const [, year, month, day, hourStr, minStr] = match;
  const dateObj = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const monthName = dateObj.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const hour24 = Number(hourStr);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${weekday}, ${Number(day)} ${monthName} ${year} · ${hour12}:${minStr} ${period}`;
}

export const DEFAULT_REMINDER_TEMPLATE =
  'Hi {name}! 🎄 Friendly reminder from {volunteer} ({churchName}) — our *{eventTitle}* Celebration Service is coming up!\n\n📅 {eventDate}\n📍 {venueName} ({venueAddress})\n\n🎟 Your VIP Invitation & directions: {inviteUrl}\n\nLet me know if you are coming with friends or need directions—see you there! ✨';

export function buildPersonalPassUrl(publicBaseUrl: string, claimToken?: string): string {
  return claimToken
    ? `${publicBaseUrl.replace(/\/+$/, '')}/?pass=${encodeURIComponent(claimToken)}`
    : publicBaseUrl;
}

function renderWhatsAppTemplate(
  template: string,
  params: {
    guestName: string;
    volunteerName: string;
    claimToken?: string;
    settings: EventSettings;
    publicBaseUrl: string;
  }
): string {
  const { guestName, volunteerName, claimToken, settings, publicBaseUrl } = params;
  const firstName = guestName.trim().split(/\s+/)[0] || guestName.trim();
  const volunteerText = volunteerName.trim() || settings.churchName;
  const formattedDate = formatReadableEventDate(settings.eventDateIso);
  const personalUrl = buildPersonalPassUrl(publicBaseUrl, claimToken);

  return template
    .replaceAll('{name}', firstName)
    .replaceAll('{volunteer}', volunteerText)
    .replaceAll('{churchName}', settings.churchName)
    .replaceAll('{eventTitle}', settings.eventTitle)
    .replaceAll('{eventDate}', formattedDate)
    .replaceAll('{venueName}', settings.venueName)
    .replaceAll('{venueAddress}', settings.venueAddress)
    .replaceAll('{mapsUrl}', settings.mapsUrl || '')
    .replaceAll('{inviteUrl}', personalUrl)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildPersonalWhatsAppUrl(params: {
  normalizedPhone: string;
  guestName: string;
  volunteerName: string;
  claimToken?: string;
  settings: EventSettings;
  publicBaseUrl: string;
}): string {
  const message = renderWhatsAppTemplate(params.settings.whatsappTemplate, params);
  return `https://wa.me/${params.normalizedPhone}?text=${encodeURIComponent(message)}`;
}

export function buildReminderWhatsAppUrl(params: {
  normalizedPhone: string;
  guestName: string;
  volunteerName: string;
  claimToken?: string;
  settings: EventSettings;
  publicBaseUrl: string;
}): string {
  const tpl = params.settings.reminderTemplate?.trim() || DEFAULT_REMINDER_TEMPLATE;
  const message = renderWhatsAppTemplate(tpl, params);
  return `https://wa.me/${params.normalizedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Neutralizes spreadsheet formula injection characters (=, +, -, @, tab, CR) at the start of a CSV cell.
 */
export function sanitizeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

