/**
 * Single source of truth for the Singapore "A Christmas Celebration · Jesus, the King of Glory"
 * outreach pages (/sggame, /sgregister, /sggame/poster) AND server WhatsApp / calendar builders.
 *
 * Venue: Yuanju Wellness, 12 Arumugam Road, #01-01A, Singapore 409958 (LTC Building B)
 * Nearest MRT: MacPherson MRT Station (CC10 / DT26 · Exit B · ~200 m walk)
 * Contacts: +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin)
 */

import type { EventSettings } from '../types.ts';
import type { Landmark, MapCamera } from './kingOfGloryInvite.ts';

export interface SgContactPerson {
  name: string;
  phoneDisplay: string;
  waDigits: string;
}

export const SINGAPORE_INVITE = {
  churchShortName: 'CCC SG Bilingual',
  churchFullName: 'JESUS THE KING OF GLORY',
  tagline: 'A Christmas Celebration · Singapore',
  title: 'Jesus, the King of Glory',
  heroHeadline: 'Singapore, Christmas is calling!',
  heroLead:
    'This Christmas, we’re gathering to celebrate the One who deserves all the glory. Jesus, the King of Glory, has come — join us for a special Christmas Celebration Service!',
  verse: {
    text: 'Who is this King of glory? The Lord of hosts, He is the King of glory. Selah.',
    reference: 'Psalms 24:10',
  },

  /** ISO-8601 start with explicit Singapore (+08:00) offset so calendars convert accurately. */
  startIso: '2026-12-19T18:00:00+08:00',
  eventDateIsoLocal: '2026-12-19T18:00',
  durationMinutes: 150,
  dateLabel: 'Saturday, 19 December 2026',
  cardDateLabel: '19th December 2026',
  shortDateLabel: 'Sat, 19 Dec',
  timeLabel: '6:00 PM',
  arriveByLabel: '5:45 PM',

  venue: {
    building: 'Yuanju Wellness',
    unit: '#01-01A',
    street: '12 Arumugam Road, #01-01A',
    area: 'Singapore 409958',
    nearestMrt: 'MacPherson MRT Station (200 m)',
    nearestMrtDetail: 'MacPherson MRT (CC10 / DT26 · Exit B · 200 m walk)',
    /** OneMap Singapore coordinates for 12 Arumugam Road, Singapore 409958 (LTC Building B). */
    lat: 1.3250073,
    lng: 103.8912116,
  },

  contacts: [
    { name: 'Daniel', phoneDisplay: '+65 8999 2682', waDigits: '6589992682' },
    { name: 'Sherrin', phoneDisplay: '+65 9133 6046', waDigits: '6591336046' },
  ] as readonly SgContactPerson[],

  maxSeatsPerRegistration: 20,
} as const;

export const SG_VENUE_FULL_LABEL = `${SINGAPORE_INVITE.venue.building}, Singapore`;
export const SG_VENUE_ADDRESS_LABEL = `${SINGAPORE_INVITE.venue.street}, ${SINGAPORE_INVITE.venue.area}`;

const SG_NAV_QUERY = 'Yuanju Wellness, 12 Arumugam Road, Singapore 409958';

export const SG_VENUE_NAV_LINKS = {
  googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(SG_NAV_QUERY)}`,
  waze: `https://waze.com/ul?ll=${SINGAPORE_INVITE.venue.lat},${SINGAPORE_INVITE.venue.lng}&navigate=yes&zoom=17`,
  appleMaps: `https://maps.apple.com/?daddr=${SINGAPORE_INVITE.venue.lat},${SINGAPORE_INVITE.venue.lng}&q=${encodeURIComponent(SINGAPORE_INVITE.venue.building)}`,
} as const;

export const SG_VENUE_CENTER: [number, number] = [
  SINGAPORE_INVITE.venue.lng,
  SINGAPORE_INVITE.venue.lat,
];

/** Approximate building footprint around 12 Arumugam Road (LTC Building B), [lng, lat]. */
export const SG_VENUE_FOOTPRINT: ReadonlyArray<[number, number]> = [
  [103.89103, 1.32516],
  [103.89139, 1.32516],
  [103.89139, 1.32485],
  [103.89103, 1.32485],
  [103.89103, 1.32516],
];

/** 200 m walking route from MacPherson MRT Station Exit B down Arumugam Road to 12 Arumugam Rd. */
export const SG_WALK_ROUTE: ReadonlyArray<[number, number]> = [
  [103.89108, 1.32585], // MacPherson MRT Exit B
  [103.89098, 1.32562], // Stepping onto Arumugam Road walkway
  [103.89099, 1.32534], // Walking straight along Arumugam Road
  [103.89104, 1.32510], // Reaching 12 Arumugam Road entrance
  [103.89116, 1.32501], // Yuanju Wellness, #01-01A
];

/** MacPherson MRT Exit B coordinate. */
export const SG_MRT_EXIT_LNG_LAT: [number, number] = [103.89108, 1.32585];

export const SG_NEARBY_LANDMARKS: readonly Landmark[] = [
  { name: 'MacPherson MRT (Exit B)', lng: 103.89108, lat: 1.32585 },
  { name: 'MacPherson MRT (Exit A)', lng: 103.88999, lat: 1.32671 },
  { name: 'Paya Lebar Rd', lng: 103.88965, lat: 1.32545 },
];

export interface SgArrivalStop {
  id: 'mrt' | 'walk' | 'arrive';
  label: string;
  title: string;
  detail: string;
  callout: string;
  camera: MapCamera;
}

export const SG_ARRIVAL_TOUR: readonly SgArrivalStop[] = [
  {
    id: 'mrt',
    label: 'MacPherson MRT',
    title: 'Alight at MacPherson MRT (CC10 / DT26) · Exit B',
    detail:
      'Take the Circle Line (CC10) or Downtown Line (DT26) to MacPherson MRT Station and head out via Exit B — Yuanju Wellness is just 200 m away.',
    callout: 'Circle Line (CC10) or Downtown Line (DT26) → Exit B at MacPherson MRT',
    camera: { center: [103.89095, 1.32565], zoom: 16.5, pitch: 44, bearing: 155 },
  },
  {
    id: 'walk',
    label: '200m Walk',
    title: 'Walk 200 m along Arumugam Road (2–3 mins)',
    detail:
      'From Exit B, walk straight along Arumugam Road for ~200 m toward 12 Arumugam Road. Coming by Grab or car? Set drop-off to “12 Arumugam Road, Singapore 409958”.',
    callout: 'Walk 200 m straight down Arumugam Road · Grab drop-off at 12 Arumugam Rd',
    camera: { center: [103.89112, 1.32535], zoom: 17.55, pitch: 60, bearing: 162 },
  },
  {
    id: 'arrive',
    label: 'Unit #01-01A',
    title: 'Arrive at Yuanju Wellness · #01-01A (Ground Floor)',
    detail:
      'Look for Yuanju Wellness at ground floor unit #01-01A, 12 Arumugam Road. Doors open before 6:00 PM — need help? Call or WhatsApp Daniel (+65 8999 2682) or Sherrin (+65 9133 6046).',
    callout: 'Yuanju Wellness · 12 Arumugam Road, #01-01A · Ground Floor · Welcome!',
    camera: { center: SG_VENUE_CENTER, zoom: 18.15, pitch: 68, bearing: -25 },
  },
];

export const SINGAPORE_ARCADE_SETTINGS: EventSettings = {
  churchName: SINGAPORE_INVITE.churchShortName,
  eventTitle: 'A Christmas Celebration · Jesus, the King of Glory',
  eventSubtitle: SINGAPORE_INVITE.heroLead,
  eventDateIso: SINGAPORE_INVITE.eventDateIsoLocal,
  timezoneOffset: '+08:00',
  durationMinutes: SINGAPORE_INVITE.durationMinutes,
  venueName: SG_VENUE_FULL_LABEL,
  venueAddress: `${SG_VENUE_ADDRESS_LABEL} · Nearest MRT: ${SINGAPORE_INVITE.venue.nearestMrt}`,
  mapsUrl: SG_VENUE_NAV_LINKS.googleMaps,
  wazeUrl: SG_VENUE_NAV_LINKS.waze,
  defaultCountryCode: '65',
  giftDescription: 'Christmas Blessing Gift',
  whatsappTemplate:
    'Hey {name}! 🎄❤️ So fun playing the Christmas Arcade with you in Singapore!\n\nHere is your personal invite to *A Christmas Celebration — Jesus, the King of Glory*:\n📅 Saturday, 19 December 2026 · 6:00 PM\n📍 Yuanju Wellness\n12 Arumugam Road, #01-01A, Singapore 409958\n🚇 Nearest MRT: MacPherson MRT Station (200 m)\n\n📞 Info: +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin)\n🎟 Open your VIP Invitation anytime: {inviteUrl}\n\nSee you there! ❤️',
};

function toUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function getSgEventStartEnd(): { start: Date; end: Date } {
  const start = new Date(SINGAPORE_INVITE.startIso);
  const end = new Date(start.getTime() + SINGAPORE_INVITE.durationMinutes * 60_000);
  return { start, end };
}

export function buildSgGoogleCalendarUrl(): string {
  const { start, end } = getSgEventStartEnd();
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `A Christmas Celebration — ${SINGAPORE_INVITE.title} (Singapore)`,
    dates: `${toUtcStamp(start)}/${toUtcStamp(end)}`,
    location: `${SINGAPORE_INVITE.venue.building}, ${SG_VENUE_ADDRESS_LABEL}`,
    details:
      `${SINGAPORE_INVITE.heroLead}\n\n` +
      `“${SINGAPORE_INVITE.verse.text}” — ${SINGAPORE_INVITE.verse.reference}\n\n` +
      `Venue: ${SINGAPORE_INVITE.venue.building}, ${SG_VENUE_ADDRESS_LABEL}\n` +
      `Nearest MRT: ${SINGAPORE_INVITE.venue.nearestMrtDetail}\n` +
      `Directions: ${SG_VENUE_NAV_LINKS.googleMaps}\n` +
      `For further information, contact +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin).`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function buildSgIcsContent(uidPrefix = 'sg-christmas', nowMs = Date.now()): string {
  const { start, end } = getSgEventStartEnd();
  const uid = `${uidPrefix.toLowerCase()}-king-of-glory-sg@thisiscccbilingual`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CCC SG Bilingual//King of Glory Christmas//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toUtcStamp(new Date(nowMs))}`,
    `DTSTART:${toUtcStamp(start)}`,
    `DTEND:${toUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(`A Christmas Celebration — ${SINGAPORE_INVITE.title} (Singapore)`)}`,
    `LOCATION:${escapeIcsText(`${SINGAPORE_INVITE.venue.building}, ${SG_VENUE_ADDRESS_LABEL}`)}`,
    `DESCRIPTION:${escapeIcsText(
      `${SINGAPORE_INVITE.heroLead}\nNearest MRT: ${SINGAPORE_INVITE.venue.nearestMrtDetail}\nDirections: ${SG_VENUE_NAV_LINKS.googleMaps}\nContact: +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin)`
    )}`,
    `GEO:${SINGAPORE_INVITE.venue.lat};${SINGAPORE_INVITE.venue.lng}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`A Christmas Celebration starts at ${SINGAPORE_INVITE.timeLabel} at ${SINGAPORE_INVITE.venue.building}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}

export function buildSgGuestConfirmationMessage(args: {
  guestName: string;
  seats: number;
  confirmationCode: string;
}): string {
  const seatsLabel = args.seats === 1 ? '1 seat' : `${args.seats} seats`;
  return (
    `Hi ${args.guestName}! 🎄❤️\n\n` +
    `Thank you for registering for *A Christmas Celebration — ${SINGAPORE_INVITE.title}* (Singapore)!\n\n` +
    `🎟️ *Reserved:* ${seatsLabel}\n` +
    `🔖 *Confirmation code:* ${args.confirmationCode}\n` +
    `📅 *When:* ${SINGAPORE_INVITE.dateLabel}, ${SINGAPORE_INVITE.timeLabel}\n` +
    `📍 *Where:* ${SINGAPORE_INVITE.venue.building}\n${SG_VENUE_ADDRESS_LABEL}\n` +
    `🚇 *Nearest MRT:* ${SINGAPORE_INVITE.venue.nearestMrt}\n\n` +
    `🗺️ Directions: ${SG_VENUE_NAV_LINKS.googleMaps}\n\n` +
    `📞 For further info, contact +65 8999 2682 (Daniel) / +65 9133 6046 (Sherrin). See you there! ❤️`
  );
}
