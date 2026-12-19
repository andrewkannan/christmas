/**
 * Single source of truth for the "Jesus, the King of Glory" physical invitation card
 * (Canva design) — used by the /register guest sign-up page AND by the server when it
 * builds the guest's WhatsApp confirmation message, so both always show identical details.
 *
 * ⚠️ Edit event / venue / arrival-guide copy HERE only.
 */

export interface ArrivalGuideStep {
  title: string;
  detail: string;
}

export const KING_OF_GLORY_INVITE = {
  churchShortName: 'CCCJB Bilingual',
  churchFullName: 'JESUS THE KING OF GLORY',
  tagline: 'A Bilingual Christmas Celebration',
  title: 'Jesus, the King of Glory',
  verse: {
    text: 'Who is this King of glory? The Lord of hosts, He is the King of glory. Selah.',
    reference: 'Psalms 24:10',
  },

  /** ISO-8601 start with explicit Malaysia offset so calendars convert correctly. */
  startIso: '2026-12-24T19:30:00+08:00',
  durationMinutes: 120,
  dateLabel: 'Thursday, 24 December 2026',
  cardDateLabel: '24th December',
  shortDateLabel: 'Thu, 24 Dec',
  timeLabel: '7:30 PM',
  arriveByLabel: '7:15 PM',

  venue: {
    building: 'Menara Zurich',
    floor: 'Level 8',
    room: 'Auditorium 3',
    street: '15, Jalan Dato Abdullah Tahir',
    area: 'Taman Abad, 80300 Johor Bahru, Johor',
    /** OpenStreetMap building centroid for Menara Zurich (way 369332662). */
    lat: 1.4795313,
    lng: 103.7593321,
  },

  maxSeatsPerRegistration: 20,
} as const;

export const VENUE_FULL_LABEL = `${KING_OF_GLORY_INVITE.venue.building}, ${KING_OF_GLORY_INVITE.venue.floor} (${KING_OF_GLORY_INVITE.venue.room})`;

export const VENUE_ADDRESS_LABEL = `${KING_OF_GLORY_INVITE.venue.street}, ${KING_OF_GLORY_INVITE.venue.area}`;

const NAV_QUERY = `${KING_OF_GLORY_INVITE.venue.building}, Jalan Dato Abdullah Tahir, Johor Bahru`;

/** Turn-by-turn directions links (open the native app on mobile when installed). */
export const VENUE_NAV_LINKS = {
  googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(NAV_QUERY)}&travelmode=driving`,
  waze: `https://waze.com/ul?ll=${KING_OF_GLORY_INVITE.venue.lat},${KING_OF_GLORY_INVITE.venue.lng}&navigate=yes&zoom=17`,
  appleMaps: `https://maps.apple.com/?daddr=${KING_OF_GLORY_INVITE.venue.lat},${KING_OF_GLORY_INVITE.venue.lng}&q=${encodeURIComponent(KING_OF_GLORY_INVITE.venue.building)}`,
} as const;

export interface MapCamera {
  center: [number, number]; // [lng, lat]
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface ArrivalStop extends ArrivalGuideStep {
  id: 'area' | 'drive-in' | 'parking' | 'level8';
  label: string;
  callout: string;
  camera: MapCamera;
}

export interface Landmark {
  name: string;
  lng: number;
  lat: number;
}

const VENUE_CENTER: [number, number] = [KING_OF_GLORY_INVITE.venue.lng, KING_OF_GLORY_INVITE.venue.lat];

/** Driving route along Jalan Dato Abdullah Tahir turning left into Menara Zurich driveway. */
export const VENUE_DRIVE_ROUTE: ReadonlyArray<[number, number]> = [
  [103.75674, 1.48009], // Jalan Dato Abdullah Tahir (from Jalan Dato Sulaiman junction)
  [103.75758, 1.47979], // Passing DNP Plaza
  [103.75842, 1.47949], // Passing Banafee Village
  [103.75912, 1.47924], // Menara Zurich driveway turn-in on Jalan Dato Abdullah Tahir
  [103.75928, 1.47946], // Turning inside Menara Zurich Car Park entrance
];

/** Driveway turn-in coordinate on Jalan Dato Abdullah Tahir frontage. */
export const VENUE_ENTRANCE_LNG_LAT: [number, number] = [103.75915, 1.47931];

/** Menara Zurich building outline from OpenStreetMap (way 369332662), [lng, lat]. */
export const VENUE_FOOTPRINT: ReadonlyArray<[number, number]> = [
  [103.7593156, 1.4797011],
  [103.7597384, 1.4795529],
  [103.7596348, 1.4792573],
  [103.7595022, 1.4793038],
  [103.7594986, 1.4792935],
  [103.7593582, 1.4793427],
  [103.759363, 1.4793565],
  [103.7592132, 1.479409],
  [103.7589257, 1.4795097],
  [103.7590281, 1.4798018],
  [103.7593156, 1.4797011],
];

/** Well-known places nearby (OpenStreetMap) so guests can orient themselves on the map. */
export const NEARBY_LANDMARKS: readonly Landmark[] = [
  { name: 'KSL City Mall', lng: 103.7623222, lat: 1.4853626 },
  { name: 'Grand Paragon Hotel', lng: 103.7614847, lat: 1.4817995 },
  { name: 'DNP Plaza', lng: 103.7573941, lat: 1.4788761 },
];

/**
 * Guided 4-step arrival tour shown on /register, /reserve, and VIP Pass.
 * Each step moves the 3D camera, updates building floor highlights, and shows special directions.
 */
export const ARRIVAL_TOUR: readonly ArrivalStop[] = [
  {
    id: 'area',
    label: 'The road in',
    title: 'Drive along Jalan Dato Abdullah Tahir',
    detail:
      'Menara Zurich is in Taman Abad, Johor Bahru — less than 1 km from KSL City Mall. Follow Jalan Dato Abdullah Tahir past DNP Plaza & Banafee Village.',
    callout: 'Follow the highlighted road past DNP Plaza & Banafee Village toward Menara Zurich',
    camera: { center: [103.75825, 1.47975], zoom: 15.85, pitch: 44, bearing: 110 },
  },
  {
    id: 'drive-in',
    label: 'Drive in',
    title: 'Turn into Menara Zurich car park',
    detail:
      'Turn in at the Menara Zurich main driveway right off Jalan Dato Abdullah Tahir. Coming by Grab? Set drop-off to “Menara Zurich Main Lobby”.',
    callout: 'Turn into Menara Zurich driveway · Grab drop-off at Main Lobby',
    camera: { center: [103.75898, 1.47938], zoom: 17.55, pitch: 65, bearing: 118 },
  },
  {
    id: 'parking',
    label: 'Park after Lvl 3',
    title: 'Drive past Level 3 · Park at Level 4 & above',
    detail:
      'Drive up the spiral car park ramp past Level 3 and park on Level 4 or higher (highlighted in green on the 3D tower).',
    callout: 'Drive past Levels 1–3 → Park at Level 4 & above (green deck)',
    camera: { center: VENUE_CENTER, zoom: 17.85, pitch: 68, bearing: 32 },
  },
  {
    id: 'level8',
    label: 'Lift to Level 8',
    title: `Car park lift up to ${KING_OF_GLORY_INVITE.venue.floor}, ${KING_OF_GLORY_INVITE.venue.room}`,
    detail: `From the car park, take the parking lift straight to ${KING_OF_GLORY_INVITE.venue.floor} and follow our Christmas signs to ${KING_OF_GLORY_INVITE.venue.room}. Please arrive by ${KING_OF_GLORY_INVITE.arriveByLabel}!`,
    callout: `Take the car park lift → Press ${KING_OF_GLORY_INVITE.venue.floor} → Follow signs to ${KING_OF_GLORY_INVITE.venue.room}`,
    camera: { center: VENUE_CENTER, zoom: 18.15, pitch: 72, bearing: -44 },
  },
];

function toUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function getEventStartEnd(): { start: Date; end: Date } {
  const start = new Date(KING_OF_GLORY_INVITE.startIso);
  const end = new Date(start.getTime() + KING_OF_GLORY_INVITE.durationMinutes * 60_000);
  return { start, end };
}

export function buildInviteGoogleCalendarUrl(): string {
  const { start, end } = getEventStartEnd();
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${KING_OF_GLORY_INVITE.title} — ${KING_OF_GLORY_INVITE.tagline}`,
    dates: `${toUtcStamp(start)}/${toUtcStamp(end)}`,
    location: `${VENUE_FULL_LABEL}, ${VENUE_ADDRESS_LABEL}`,
    details: `${KING_OF_GLORY_INVITE.churchShortName} · ${KING_OF_GLORY_INVITE.churchFullName}\nArrival & Parking: Drive into ${KING_OF_GLORY_INVITE.venue.building}, park after Level 3 (Level 4 & above), then take the car park lift to ${KING_OF_GLORY_INVITE.venue.floor} and follow our Christmas signs to ${KING_OF_GLORY_INVITE.venue.room}.\nDirections: ${VENUE_NAV_LINKS.googleMaps}`,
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

/** RFC 5545 calendar file content for Apple Calendar / Outlook. */
export function buildInviteIcsContent(confirmationCode: string, nowMs = Date.now()): string {
  const { start, end } = getEventStartEnd();
  const uid = `${confirmationCode.toLowerCase()}-king-of-glory@cccjb-bilingual`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CCCJB Bilingual//King of Glory Christmas//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toUtcStamp(new Date(nowMs))}`,
    `DTSTART:${toUtcStamp(start)}`,
    `DTEND:${toUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(`${KING_OF_GLORY_INVITE.title} — ${KING_OF_GLORY_INVITE.tagline}`)}`,
    `LOCATION:${escapeIcsText(`${VENUE_FULL_LABEL}, ${VENUE_ADDRESS_LABEL}`)}`,
    `DESCRIPTION:${escapeIcsText(
      `Arrival & Parking: Drive into ${KING_OF_GLORY_INVITE.venue.building}, park after Level 3 (Level 4 & above), then take the car park lift to ${KING_OF_GLORY_INVITE.venue.floor} and follow our Christmas signs to ${KING_OF_GLORY_INVITE.venue.room}.\nDirections: ${VENUE_NAV_LINKS.googleMaps}`
    )}`,
    `GEO:${KING_OF_GLORY_INVITE.venue.lat};${KING_OF_GLORY_INVITE.venue.lng}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${KING_OF_GLORY_INVITE.title} starts at ${KING_OF_GLORY_INVITE.timeLabel}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/** WhatsApp confirmation text the church team can send to a guest who signed up. */
export function buildGuestConfirmationMessage(args: {
  guestName: string;
  seats: number;
  confirmationCode: string;
}): string {
  const seatsLabel = args.seats === 1 ? '1 seat' : `${args.seats} seats`;
  return (
    `Hi ${args.guestName}! 🎄\n\n` +
    `Thank you for registering for *${KING_OF_GLORY_INVITE.title}* — ${KING_OF_GLORY_INVITE.tagline} by ${KING_OF_GLORY_INVITE.churchShortName}.\n\n` +
    `🎟️ *Reserved:* ${seatsLabel}\n` +
    `🔖 *Confirmation code:* ${args.confirmationCode}\n` +
    `📅 *When:* ${KING_OF_GLORY_INVITE.dateLabel}, ${KING_OF_GLORY_INVITE.timeLabel}\n` +
    `📍 *Where:* ${VENUE_FULL_LABEL}\n${VENUE_ADDRESS_LABEL}\n\n` +
    `🗺️ Directions: ${VENUE_NAV_LINKS.googleMaps}\n\n` +
    `🅿️ *Parking & Lift:* Drive into ${KING_OF_GLORY_INVITE.venue.building}, park after Level 3 (Level 4 & above), then take the car park lift to ${KING_OF_GLORY_INVITE.venue.floor} and follow the Christmas signs to ${KING_OF_GLORY_INVITE.venue.room}. See you there!`
  );
}

/** Personal WhatsApp invitation a church member can send directly to a friend/soul they reserved seats for. */
export function buildMemberFriendInviteMessage(args: {
  friendName: string;
  memberName: string;
  seats: number;
}): string {
  const seatsLabel = args.seats === 1 ? 'a seat' : `${args.seats} seats`;
  return (
    `Hi ${args.friendName}! 🎄✨\n\n` +
    `I’ve reserved ${seatsLabel} for you at our Christmas Celebration — *${KING_OF_GLORY_INVITE.title}* (${KING_OF_GLORY_INVITE.churchShortName})!\n\n` +
    `📅 *When:* ${KING_OF_GLORY_INVITE.dateLabel}, ${KING_OF_GLORY_INVITE.timeLabel} (arrive by ${KING_OF_GLORY_INVITE.arriveByLabel})\n` +
    `📍 *Where:* ${VENUE_FULL_LABEL}\n${VENUE_ADDRESS_LABEL}\n\n` +
    `🗺️ Directions: ${VENUE_NAV_LINKS.googleMaps}\n\n` +
    `🅿️ *Parking & Lift:* Drive into ${KING_OF_GLORY_INVITE.venue.building}, park after Level 3 (Level 4 & above), then take the car park lift to ${KING_OF_GLORY_INVITE.venue.floor} and follow the Christmas signs to ${KING_OF_GLORY_INVITE.venue.room}. Can’t wait to celebrate together! — ${args.memberName}`
  );
}

export type FollowUpMessageStage = 'invite' | 'confirm' | 'event_day' | 'transport';

/**
 * Builds a bilingual (English + தமிழ்) WhatsApp follow-up message personalized with
 * the guest's name, reserved seats, and their 1-tap "Yes, I'm Coming!" /invite/<code> link.
 */
export function buildBilingualFollowUpMessage(args: {
  stage: FollowUpMessageStage;
  guestName: string;
  seats: number;
  inviteUrl: string;
  campus?: 'jb' | 'sg';
  pickupArea?: string;
}): string {
  const name = args.guestName.trim() || 'Friend';
  const seats = Math.max(1, Math.round(args.seats || 1));
  const seatEn = seats === 1 ? '1 seat' : `${seats} seats`;
  const seatTa = seats === 1 ? '1 இருக்கை' : `${seats} இருக்கைகள்`;
  const isSg = args.campus === 'sg';

  if (isSg) {
    if (args.stage === 'event_day') {
      return (
        `Hi ${name}! 🎄✨ Tonight is our *Christmas Celebration Service*!\n` +
        `வணக்கம் ${name}! இன்றைய கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு உங்களை அன்புடன் வரவேற்கிறோம்!\n\n` +
        `🎟️ *Reserved:* ${seatEn} (${seatTa})\n` +
        `📅 *Today · 19 Dec · 6:00 PM* (Arrive by 5:45 PM)\n` +
        `📍 *Yuanju Wellness* — 12 Arumugam Road, #01-01A, Singapore 409958 (MacPherson MRT Exit B, 200 m)\n\n` +
        `✅ *Tap to confirm “Yes, I’m Coming!” & view map:*\n${args.inviteUrl}\n\n` +
        `See you tonight! ❤️`
      );
    }
    if (args.stage === 'confirm') {
      return (
        `Hi ${name}! 🎄 Just checking in to confirm your *${seatEn}* for our Christmas Celebration!\n` +
        `வணக்கம் ${name}! உங்களுக்காக ஒதுக்கப்பட்ட *${seatTa}* உறுதி செய்ய கீழே உள்ள இணைப்பைத் தட்டவும்:\n\n` +
        `✅ *Tap “Yes, I’m Coming!” (ஆம், நான் வருகிறேன்!):*\n${args.inviteUrl}\n\n` +
        `📅 Sat, 19 Dec 2026 · 6:00 PM\n` +
        `📍 Yuanju Wellness, 12 Arumugam Rd #01-01A (MacPherson MRT)\n\n` +
        `Looking forward to celebrating with you! ✨`
      );
    }
    return (
      `Hi ${name}! 🎄✨\n` +
      `Here is your personal invitation to *A Christmas Celebration* — CCC SG Bilingual!\n` +
      `வணக்கம் ${name}! கிறிஸ்துமஸ் கொண்டாட்டத்திற்கான உங்கள் சிறப்பு அழைப்பிதழ்!\n\n` +
      `🎟️ *Reserved:* ${seatEn} (${seatTa})\n` +
      `📅 *Sat, 19 December 2026 · 6:00 PM*\n` +
      `📍 *Yuanju Wellness, Singapore* (12 Arumugam Road, #01-01A · MacPherson MRT)\n\n` +
      `✅ *Tap here to confirm “Yes, I’m Coming!” & open directions:*\n${args.inviteUrl}\n\n` +
      `See you there! ❤️`
    );
  }

  // Johor Bahru (Thu 24 Dec 2026 · 7:30 PM · Menara Zurich Level 8)
  if (args.stage === 'confirm') {
    return (
      `Hi ${name}! 🎄✨\n` +
      `We’re so excited for this *Thursday, 24 Dec*! Just confirming your *${seatEn}* for *Jesus, the King of Glory* Christmas Celebration.\n\n` +
      `வணக்கம் ${name}! இந்த வியாழன் (டிச 24) நடைபெறும் *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்தில் உங்களுக்கான *${seatTa}* முன்பதிவு செய்யப்பட்டுள்ளன.\n\n` +
      `✅ *Tap to confirm “Yes, I’m Coming!” / “ஆம், நான் வருகிறேன்!”:*\n${args.inviteUrl}\n\n` +
      `📅 *Thu, 24 Dec 2026 · 7:30 PM* (Arrive 7:15 PM)\n` +
      `📍 *Menara Zurich, Level 8 · Auditorium 3*\n` +
      `Let us know if you’re bringing more family or friends! ❤️`
    );
  }

  if (args.stage === 'event_day') {
    return (
      `Hi ${name}! 🎄✨ *TONIGHT’S THE NIGHT!*\n` +
      `வணக்கம் ${name}! இன்று மாலை *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்தில் உங்களை சந்திக்க ஆவலாக இருக்கிறோம்!\n\n` +
      `🎟️ *Your Seats:* ${seatEn} (${seatTa})\n` +
      `⏰ *Doors Open 7:15 PM · Starts 7:30 PM*\n` +
      `📍 *Menara Zurich, Level 8 · Auditorium 3*, JB\n\n` +
      `🅿️ *Easy Parking & Lift:* Drive in, park at *Level 4 & above*, then take the car park lift to *Level 8*.\n` +
      `(நிலை 4-க்கு மேல் பார்க் செய்து → லிஃப்ட் மூலம் நிலை 8 செல்லவும்)\n\n` +
      `🗺️ *Google Maps:* ${VENUE_NAV_LINKS.googleMaps}\n` +
      `🚗 *Waze:* ${VENUE_NAV_LINKS.waze}\n\n` +
      `✅ *Your VIP Pass & 3D Map:*\n${args.inviteUrl}\n\n` +
      `Message us when you reach — our team will welcome you at Level 8! ❤️`
    );
  }

  if (args.stage === 'transport') {
    const areaLine = args.pickupArea?.trim()
      ? `\n📍 *Pickup Area:* ${args.pickupArea.trim()}`
      : '';
    return (
      `Hi ${name}! 🚐🎄\n` +
      `We’re arranging transport for you (${seatEn}) to our *Jesus, the King of Glory* Christmas Celebration on *Thu, 24 Dec (7:30 PM)* at Menara Zurich!${areaLine}\n\n` +
      `வணக்கம் ${name}! டிச 24 கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு உங்கள் போக்குவரத்து (Transport) ஏற்பாடு செய்கிறோம்.\n\n` +
      `Could you confirm your exact pickup location & confirm you’re coming here?\n` +
      `✅ *Tap “Yes, I’m Coming!”:*\n${args.inviteUrl}\n\n` +
      `See you soon! ✨`
    );
  }

  // Default stage: 'invite' (Warm Bilingual Invitation + 1-Tap "Yes, I'm Coming!" Link)
  return (
    `Hi ${name}! 🎄✨\n` +
    `Thank you for registering! Here is your personal invitation to *${KING_OF_GLORY_INVITE.title}* — ${KING_OF_GLORY_INVITE.tagline} (${KING_OF_GLORY_INVITE.churchShortName}).\n\n` +
    `வணக்கம் ${name}! *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு உங்களை அன்புடன் அழைக்கிறோம்!\n\n` +
    `🎟️ *Reserved:* ${seatEn} (${seatTa})\n` +
    `📅 *Thu, 24 Dec 2026 · 7:30 PM* (வியாழன், 24 டிச · மாலை 7:30)\n` +
    `📍 *Menara Zurich, Level 8 · Auditorium 3*, JB\n` +
    `🅿️ Park at Level 4+ → Car Park Lift to Level 8\n\n` +
    `✅ *Tap here to view your invite & confirm “Yes, I’m Coming!” (ஆம், நான் வருகிறேன்!):*\n${args.inviteUrl}\n\n` +
    `Let us know if you need transport or directions — can’t wait to see you! ❤️`
  );
}

/**
 * Bilingual (English + தமிழ்) WhatsApp reminder sent to a Church Member reminding them
 * to bring their invited guest(s) (listing each guest's name & seats) and giving them
 * the /reserve link to add even more guests before Thursday 24 Dec.
 */
export function buildChurchMemberReminderMessage(args: {
  stage: FollowUpMessageStage;
  memberName: string;
  familySeats: number;
  invitedGuests: ReadonlyArray<{ name: string; seats: number }>;
  reserveUrl: string;
}): string {
  const name = args.memberName.trim() || 'Church Family';
  const famSeats = Math.max(1, Math.round(args.familySeats || 1));
  const totalGuestSeats = args.invitedGuests.reduce((sum, g) => sum + Math.max(1, g.seats || 1), 0);
  const guestListLines = args.invitedGuests
    .map((g) => `• *${g.name.trim()}* (${g.seats} ${g.seats === 1 ? 'seat' : 'seats'})`)
    .join('\n');

  if (args.invitedGuests.length > 0) {
    if (args.stage === 'event_day') {
      return (
        `Hi ${name}! 🎄✨ *TONIGHT’S THE NIGHT!*\n` +
        `வணக்கம் ${name}! இன்று மாலை *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு உங்கள் குடும்பம் & விருந்தினர்களை அழைத்து வர மறவாதீர்கள்!\n\n` +
        `⛪ *Your Family:* ${famSeats} ${famSeats === 1 ? 'seat' : 'seats'}\n` +
        `✨ *Guests You’re Bringing (${totalGuestSeats} ${totalGuestSeats === 1 ? 'seat' : 'seats'}):*\n${guestListLines}\n\n` +
        `⏰ *Doors Open 7:15 PM · Starts 7:30 PM*\n` +
        `📍 *Menara Zurich, Level 8 · Auditorium 3*\n` +
        `🅿️ Park at Level 4+ → Car Park Lift to Level 8\n\n` +
        `➕ *Bringing anyone else tonight? Add them here (10 secs):*\n${args.reserveUrl}\n\n` +
        `Let’s celebrate Jesus together tonight! ❤️`
      );
    }
    return (
      `Hi ${name}! 🎄✨\n` +
      `Thank you for inviting your loved ones to *${KING_OF_GLORY_INVITE.title}* this *Thursday, 24 Dec (7:30 PM)*!\n` +
      `வணக்கம் ${name}! இந்த வியாழன் (டிச 24) நடைபெறும் *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு உங்கள் விருந்தினர்களை அன்புடன் அழைத்து வர நினைவூட்டுகிறோம்!\n\n` +
      `⛪ *Your Family Seats:* ${famSeats}\n` +
      `✨ *Your Invited Guests (${totalGuestSeats} ${totalGuestSeats === 1 ? 'seat' : 'seats'}):*\n${guestListLines}\n\n` +
      `💬 *Quick reminder:* Send them a warm message today to confirm & come together at *7:15 PM*!\n` +
      `📍 *Menara Zurich, Level 8 · Auditorium 3* (Park Level 4+ → Lift Level 8)\n\n` +
      `➕ *Want to add more guests? Tap here (your details auto-fill!):*\n${args.reserveUrl}\n\n` +
      `Can’t wait to celebrate together! ❤️`
    );
  }

  // Church member with family seats only (0 guests added yet)
  return (
    `Hi ${name}! 🎄✨\n` +
    `We can’t wait to celebrate *${KING_OF_GLORY_INVITE.title}* with you & your family (${famSeats} ${famSeats === 1 ? 'seat' : 'seats'} reserved) this *Thursday, 24 Dec at 7:30 PM*!\n\n` +
    `வணக்கம் ${name}! இந்த வியாழன் (டிச 24, மாலை 7:30) நடைபெறும் *இயேசு, மகிமையின் ராஜா* கிறிஸ்துமஸ் கொண்டாட்டத்தில் உங்களுடன் கொண்டாட ஆவலாக இருக்கிறோம்!\n\n` +
    `✨ *Who’s one friend, neighbour, or colleague you can bring along?* One warm invite can brighten someone’s Christmas forever!\n` +
    `ஒரு நண்பர் அல்லது அண்டை வீட்டாரை உங்களுடன் அழைத்து வாருங்கள்!\n\n` +
    `➕ *Add a guest in 10 seconds here (your details auto-fill!):*\n${args.reserveUrl}\n\n` +
    `📍 *Menara Zurich, Level 8 · Auditorium 3* (Doors 7:15 PM · Park Level 4+ → Lift Level 8) ❤️`
  );
}

/**
 * Bilingual WhatsApp message sent to the inviting Church Member along with their guest's
 * personalized bilingual invitation card PNG — so the member can easily forward it to their guest
 * and also add more guests via /reserve.
 */
export function buildForwardGuestCardToMemberMessage(args: {
  memberName: string;
  guestName: string;
  guestSeats: number;
  guestInviteUrl: string;
  reserveUrl: string;
}): string {
  const mName = args.memberName.trim() || 'Friend';
  const gName = args.guestName.trim() || 'your guest';
  const seats = Math.max(1, Math.round(args.guestSeats || 1));
  return (
    `Hi ${mName}! 🎄✨\n` +
    `Here is the personalized Christmas invitation card for *${gName}* (${seats} ${seats === 1 ? 'seat' : 'seats'}) — please forward this card & link to them so they can confirm!\n\n` +
    `வணக்கம் ${mName}! *${gName}* அவர்களுக்கான சிறப்பு கிறிஸ்துமஸ் அழைப்பிதழ் இதோ — இதனை அவர்களுக்கு அனுப்பி வியாழன் (டிச 24, மாலை 7:30) உங்களுடன் அழைத்து வாருங்கள்!\n\n` +
    `🎟️ *${gName}’s Invitation & “Yes, I’m Coming!” Link:*\n${args.guestInviteUrl}\n\n` +
    `➕ *Want to add more guests? Tap here:*\n${args.reserveUrl}`
  );
}
