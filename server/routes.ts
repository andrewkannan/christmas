import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { TeamSessionUser } from '../src/types.ts';
import type { ArcadeDatabase } from './db.ts';
import {
  clearTeamSessionCookie,
  getConfiguredSgAdminPin,
  getRequestCookiePayload,
  setTeamSessionCookie,
  SlidingWindowRateLimiter,
  verifySgAdminPin,
  verifyTeamPin,
} from './auth.ts';
import { buildGoogleCalendarUrl, buildIcsContent } from './calendar.ts';
import { HockeyRoomManager } from './hockeyRooms.ts';
import { normalizePhoneForWhatsApp } from './phone.ts';
import {
  buildAdminVcardExport,
  type VcardAttendanceFilter,
  type VcardRoleFilter,
} from './vcard.ts';
import { convertXlsxBufferToCsv } from './xlsxReader.ts';
import { KING_OF_GLORY_INVITE } from '../src/invite/kingOfGloryInvite.ts';
import { buildSgIcsContent } from '../src/invite/singaporeInvite.ts';

const GameIdEnum = z.enum([
  'gift-breaker',
  'present-drop',
  'ice-hockey',
  'claw-machine',
  'santa-dash',
  'gift-tetris',
  'gift-slash',
  'candy-match',
  'gift-rush',
  'tap-duel',
  'starlight-drop',
]);

const LeadSubmissionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Please enter your name.')
    .max(80, 'Name must be 80 characters or fewer.'),
  phone: z.string().trim().min(5, 'Please enter your mobile number.').max(30),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+?\d{1,4}$/, 'Invalid country code.')
    .default('60'),
  gamePlayed: GameIdEnum,
  score: z.number().int().min(0).max(9999),
  targetScore: z.number().int().min(1).max(9999).default(15),
  volunteerName: z.string().trim().max(40).default(''),
  clientRequestId: z.string().trim().min(6).max(80),
  visitorId: z.string().trim().max(80).optional(),
});

const TrackEventSchema = z.object({
  visitorId: z.string().trim().min(3).max(80),
  claimToken: z.string().trim().max(80).optional(),
  eventType: z.enum([
    'page_view',
    'game_start',
    'game_complete',
    'e_invite_view',
    'ticket_download',
    'invite_share_whatsapp',
    'calendar_google',
    'calendar_ics',
    'maps_click',
    'waze_click',
  ]),
  gameId: GameIdEnum.optional(),
  score: z.number().int().min(0).max(9999).optional(),
  isPostInteraction: z.boolean().optional(),
  volunteerName: z.string().trim().max(40).optional(),
});

const ActivityLogCategoryEnum = z.enum([
  'all',
  'page_views',
  'return_views',
  'games_started',
  'games_after',
  'registered_contacts',
  'physical_gifts',
  'viral_actions',
  'directions',
  'maps_only',
  'waze_only',
  'invite_views',
  'shares',
  'tickets',
  'calendar',
  'team_whatsapp',
]);

const ActivityLogQuerySchema = z.object({
  category: ActivityLogCategoryEnum.optional().default('all'),
  gameId: z.string().trim().max(40).optional(),
  leadId: z.coerce.number().int().positive().optional(),
  volunteer: z.string().trim().max(60).optional(),
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional().default(250),
});

const CampaignTargetsSchema = z.object({
  pageViews: z.number().int().min(1).max(1_000_000).default(1500),
  gamesStarted: z.number().int().min(1).max(1_000_000).default(500),
  leads: z.number().int().min(1).max(1_000_000).default(500),
  giftsHandedOut: z.number().int().min(1).max(1_000_000).default(500),
  gamesAfter: z.number().int().min(1).max(1_000_000).default(100),
  viralActions: z.number().int().min(1).max(1_000_000).default(100),
});

const SettingsSchema = z.object({
  churchName: z.string().trim().min(1).max(80),
  eventTitle: z.string().trim().min(1).max(100),
  eventSubtitle: z.string().trim().max(180),
  eventDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  timezoneOffset: z.string().regex(/^[+-]\d{2}:\d{2}$/),
  durationMinutes: z.number().int().min(15).max(720),
  venueName: z.string().trim().min(1).max(120),
  venueAddress: z.string().trim().max(200),
  mapsUrl: z.string().trim().max(300),
  wazeUrl: z.string().trim().max(300).optional().default(''),
  defaultCountryCode: z.string().regex(/^\d{1,4}$/),
  giftDescription: z.string().trim().min(1).max(100),
  whatsappTemplate: z.string().trim().min(10).max(1000),
  reminderTemplate: z.string().trim().max(1000).optional(),
  campaignTargets: CampaignTargetsSchema.optional(),
  crownTargetSouls: z.number().int().min(1).max(100000).optional(),
  crownCountArcadeLeads: z.boolean().optional(),
  churchZones: z.array(z.string().trim().min(1).max(80)).min(1).max(40).optional(),
});

const LeadPatchSchema = z.object({
  giftClaimed: z.boolean().optional(),
  whatsappSent: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
  followUpStatus: z.enum(['new', 'contacted', 'replied', 'confirmed', 'not_free']).optional(),
  volunteerName: z.string().trim().max(40).optional(),
  attended: z.boolean().optional(),
  needsTransport: z.boolean().optional(),
  pickupArea: z.string().trim().max(200).optional(),
  isChurchMember: z.boolean().optional(),
});

const CreateTeamUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Please enter the team member name.')
    .max(60, 'Name must be 60 characters or fewer.'),
  passcode: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9]{4,24}$/,
      'Passcode must be 4–24 letters or numbers with no spaces (e.g. AK2708).'
    ),
  role: z.enum(['admin', 'member', 'sg_admin', 'followup']).optional().default('member'),
});

const PatchTeamUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Please enter the team member name.')
    .max(60, 'Name must be 60 characters or fewer.')
    .optional(),
  role: z.enum(['admin', 'member', 'sg_admin', 'followup']).optional(),
  active: z.boolean().optional(),
  passcode: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9]{4,24}$/,
      'Passcode must be 4–24 letters or numbers with no spaces (e.g. AK2708).'
    )
    .optional(),
});

const ActiveGameIdEnum = z.enum([
  'gift-breaker',
  'santa-dash',
  'present-drop',
  'gift-slash',
  'candy-match',
]);

const RunStartSchema = z.object({
  gameId: ActiveGameIdEnum,
  visitorId: z.string().trim().min(3).max(80),
  claimToken: z.string().trim().max(80).optional(),
  volunteerName: z.string().trim().max(40).optional(),
});

const RunFinishSchema = z.object({
  visitorId: z.string().trim().min(3).max(80),
  score: z.number().int().min(0).max(100000),
  endReason: z.enum(['time', 'lives', 'moves', 'knockout']),
});

const CreateVersusRoomSchema = z.object({
  hostName: z.string().trim().max(32).optional().default('Player 1'),
});

const JoinVersusRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Enter the 4-digit room code (1000–9999).'),
  joinerName: z.string().trim().max(32).optional().default('Challenger'),
});

const VersusInputSchema = z.object({
  token: z.string().trim().min(16).max(80),
  x: z.number().finite().min(-50).max(410),
  y: z.number().finite().min(400).max(950),
});

const VersusLeaveSchema = z.object({
  token: z.string().trim().min(16).max(80),
});

const ClaimTokenQuerySchema = z.string().trim().min(10).max(80).optional();

const BoothGameIdEnum = z.enum([
  'star-plinko',
  'wise-gifts',
  'blessing-basket',
  'tree-light',
]);

const BoothRelationshipEnum = z
  .string()
  .trim()
  .transform((val): 'Friend' | 'Family' | 'Colleague' | 'Neighbor' => {
    const lower = val.toLowerCase();
    if (lower === 'family') return 'Family';
    if (lower === 'colleague') return 'Colleague';
    if (lower === 'neighbor' || lower === 'neighbour') return 'Neighbor';
    return 'Friend';
  });

const BoothWinnerSubmissionSchema = z.object({
  memberName: z
    .string()
    .trim()
    .min(2, 'Please enter your name (at least 2 characters).')
    .max(80, 'Name must be 80 characters or fewer.'),
  memberPhone: z.string().trim().min(5, 'Please enter your mobile number.').max(30),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+?\d{1,4}$/, 'Invalid country code.')
    .default('60'),
  friendName: z
    .string()
    .trim()
    .min(2, "Please enter the friend or family member's name you are inviting.")
    .max(80, 'Friend name must be 80 characters or fewer.'),
  relationship: BoothRelationshipEnum.default('Friend'),
  seatsReserved: z.number().int().min(1).max(10).default(1),
  friendPhone: z.string().trim().max(30).optional().default(''),
  gamePlayed: BoothGameIdEnum,
  score: z.number().int().min(0).max(99999),
  clientRequestId: z
    .string()
    .trim()
    .min(6)
    .max(80)
    .optional()
    .default(() => `booth-${Math.random().toString(36).slice(2, 12)}-${Date.now()}`),
});

const BoothPublicPatchSchema = z.object({
  tokenHandedOut: z.boolean().optional(),
  tokenCollected: z.boolean().optional(),
  whatsappSent: z.boolean().optional(),
  inviteSent: z.boolean().optional(),
  friendOpened: z.boolean().optional(),
});

const BoothTeamPatchSchema = z.object({
  tokenHandedOut: z.boolean().optional(),
  whatsappSent: z.boolean().optional(),
  friendOpened: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
  seatsReserved: z.number().int().min(1).max(10).optional(),
});

const SoulRegistrationSchema = z.object({
  memberName: z
    .string()
    .trim()
    .min(2, 'Please enter the church member name.')
    .max(80, 'Church member name must be 80 characters or fewer.'),
  memberPhone: z
    .string()
    .trim()
    .min(5, 'Please enter the church member phone number.')
    .max(30),
  churchZone: z
    .string()
    .trim()
    .min(1, 'Please select your Home Church Zone.')
    .max(80),
  soulName: z
    .string()
    .trim()
    .min(2, "Please enter the New Soul's name.")
    .max(80, 'New Soul name must be 80 characters or fewer.'),
  memberCount: z
    .number()
    .int()
    .min(1, 'Number of members must be at least 1.')
    .max(50, 'Number of members must be 50 or fewer.')
    .default(1),
  soulPhone: z
    .string()
    .trim()
    .min(5, "Please enter the New Soul's phone number.")
    .max(30),
  address: z.string().trim().max(400).optional().default(''),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+?\d{1,4}$/, 'Invalid country code.')
    .optional()
    .default('60'),
  clientRequestId: z
    .string()
    .trim()
    .min(6)
    .max(80)
    .optional()
    .default(() => `soul-${Math.random().toString(36).slice(2, 12)}-${Date.now()}`),
});

const GuestSignupSchema = z.object({
  guestName: z
    .string()
    .trim()
    .min(2, 'Please enter your name (at least 2 characters).')
    .max(80, 'Name must be 80 characters or fewer.'),
  guestPhone: z
    .string()
    .trim()
    .min(5, 'Please enter your mobile / WhatsApp number.')
    .max(30, 'Phone number is too long.'),
  seats: z.coerce
    .number()
    .int('Number of seats must be a whole number.')
    .min(1, 'Please reserve at least 1 seat.')
    .max(
      KING_OF_GLORY_INVITE.maxSeatsPerRegistration,
      `You can reserve up to ${KING_OF_GLORY_INVITE.maxSeatsPerRegistration} seats per registration.`
    ),
  invitedBy: z.string().trim().max(80, 'Name must be 80 characters or fewer.').optional().default(''),
  needsTransport: z.boolean().optional().default(false),
  pickupArea: z.string().trim().max(200, 'Pickup area must be 200 characters or fewer.').optional().default(''),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+?\d{1,4}$/, 'Invalid country code.')
    .optional(),
  campus: z.enum(['jb', 'sg']).optional().default('jb'),
  clientRequestId: z.string().trim().min(6).max(80).optional(),
});

const MemberReserveSoulSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Please enter each friend or soul's name (at least 2 characters).")
    .max(80, 'Name must be 80 characters or fewer.'),
  phone: z
    .string()
    .trim()
    .min(5, "Please enter each friend or soul's WhatsApp / mobile number.")
    .max(30, 'Phone number is too long.'),
  seats: z.coerce
    .number()
    .int('Seats must be a whole number.')
    .min(1, 'Each guest must have at least 1 seat.')
    .max(
      KING_OF_GLORY_INVITE.maxSeatsPerRegistration,
      `Up to ${KING_OF_GLORY_INVITE.maxSeatsPerRegistration} seats per guest.`
    )
    .optional()
    .default(1),
});

const MemberReserveSchema = z
  .object({
    memberName: z
      .string()
      .trim()
      .min(2, 'Please enter your name (at least 2 characters).')
      .max(80, 'Name must be 80 characters or fewer.'),
    memberPhone: z
      .string()
      .trim()
      .min(5, 'Please enter your WhatsApp / mobile number.')
      .max(30, 'Phone number is too long.'),
    churchZone: z
      .string()
      .trim()
      .max(80, 'Church zone must be 80 characters or fewer.')
      .optional()
      .default('Johor Bahru'),
    includeSelf: z.boolean().default(true),
    memberSeats: z.coerce
      .number()
      .int('Number of seats must be a whole number.')
      .min(1, 'Please reserve at least 1 seat for yourself.')
      .max(
        KING_OF_GLORY_INVITE.maxSeatsPerRegistration,
        `Up to ${KING_OF_GLORY_INVITE.maxSeatsPerRegistration} seats for yourself.`
      )
      .optional()
      .default(1),
    souls: z
      .array(MemberReserveSoulSchema)
      .max(20, 'You can add up to 20 souls or friends per submission.')
      .default([]),
    countryCode: z
      .string()
      .trim()
      .regex(/^\+?\d{1,4}$/, 'Invalid country code.')
      .optional()
      .default('60'),
    clientRequestId: z.string().trim().min(6).max(64).optional(),
  })
  .refine((data) => data.includeSelf || data.souls.length > 0, {
    message: 'Please reserve your own seat or add at least one soul / friend.',
  });

const SoulRegistrationPatchSchema = z.object({
  attended: z.boolean().optional(),
  whatsappSent: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
  memberCount: z.number().int().min(1).max(50).optional(),
  churchZone: z.string().trim().min(1).max(80).optional(),
  address: z.string().trim().max(400).optional(),
  personType: z.enum(['church_member', 'invited_guest', 'direct_guest']).optional(),
  needsTransport: z.boolean().optional(),
  pickupArea: z.string().trim().max(200).optional(),
});

const CrownSettingsPatchSchema = z.object({
  crownTargetSouls: z.number().int().min(1).max(100000).optional(),
  crownCountArcadeLeads: z.boolean().optional(),
  churchZones: z.array(z.string().trim().min(1).max(80)).min(1).max(40).optional(),
});

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getPublicBaseUrl(req: Request): string {
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string' &&
      req.headers['x-forwarded-proto'].split(',')[0].trim()) ||
    req.protocol ||
    'http';
  const host = req.get('host') || 'localhost:5173';
  return `${proto}://${host}`;
}

export function sanitizeCsvCell(raw: string | number | boolean): string {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function asyncHandler(
  fn: (req: Request, res: express.Response, next: express.NextFunction) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function createApiRouter(db: ArcadeDatabase, options: { now?: () => number } = {}) {
  const router = express.Router();
  const hockeyRooms = new HockeyRoomManager(options);
  const pinLimiter = new SlidingWindowRateLimiter(5, 15 * 60 * 1000);
  const leadLimiter = new SlidingWindowRateLimiter(45, 5 * 60 * 1000);
  const memberLookupLimiter = new SlidingWindowRateLimiter(12, 5 * 60 * 1000);
  const telemetryLimiter = new SlidingWindowRateLimiter(240, 5 * 60 * 1000);
  const roomActionLimiter = new SlidingWindowRateLimiter(80, 5 * 60 * 1000);
  const versusInputLimiter = new SlidingWindowRateLimiter(5000, 60 * 1000);

  router.get('/health', (_req, res) => {
    const status = db.getStorageStatus();
    res.json({
      ok: true,
      storageEngine: status.engine,
      persistent: status.persistent,
    });
  });

  router.get('/public/config', (_req, res) => {
    const settings = db.getSettings();
    res.json({
      settings,
      googleCalendarUrl: buildGoogleCalendarUrl(settings),
    });
  });

  router.get('/calendar.ics', (req, res) => {
    const campus = String(req.query.campus || '').trim().toLowerCase();
    if (campus === 'sg') {
      const ics = buildSgIcsContent('sg-christmas');
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', 'inline; filename="sg-christmas-invitation.ics"');
      res.send(ics);
      return;
    }
    const settings = db.getSettings();
    const ics = buildIcsContent(settings, getPublicBaseUrl(req));
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="christmas-invitation.ics"');
    res.send(ics);
  });

  router.post(
    '/events',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }

      const parsed = TrackEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid telemetry payload.' });
        return;
      }

      db.recordAnalyticsEvent(parsed.data);
      await db.flushPersistence();

      // If linked to a saved pass, return refreshed pass stats so client high scores stay in sync
      const refreshedPass = parsed.data.claimToken
        ? db.getPassByClaimToken(parsed.data.claimToken)
        : null;

      res.status(201).json({ ok: true, claim: refreshedPass });
    })
  );

  router.post(
    '/runs',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = RunStartSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid round payload.' });
        return;
      }
      const runId = db.startRun(parsed.data);
      await db.flushPersistence();
      res.status(201).json({ runId });
    })
  );

  router.post(
    '/runs/:runId/finish',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }
      const runId = String(req.params.runId || '').trim();
      const parsed = RunFinishSchema.safeParse(req.body);
      if (runId.length < 10 || runId.length > 80 || !parsed.success) {
        res.status(400).json({ error: 'Invalid round result.' });
        return;
      }
      const outcome = db.finishRun({ runId, ...parsed.data });
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      await db.flushPersistence();
      res.json(outcome.result);
    })
  );

  router.get('/leaderboard', (req, res) => {
    const token = ClaimTokenQuerySchema.safeParse(
      typeof req.query.claimToken === 'string' && req.query.claimToken ? req.query.claimToken : undefined
    );
    if (!token.success) {
      res.status(400).json({ error: 'Invalid pass token.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ games: db.getLeaderboards(token.data) });
  });

  router.get('/leaderboard/:gameId', (req, res) => {
    const gameParsed = ActiveGameIdEnum.safeParse(req.params.gameId);
    if (!gameParsed.success) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const token = ClaimTokenQuerySchema.safeParse(
      typeof req.query.claimToken === 'string' && req.query.claimToken ? req.query.claimToken : undefined
    );
    if (!token.success) {
      res.status(400).json({ error: 'Invalid pass token.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getFullGameLeaderboard(gameParsed.data, token.data));
  });

  router.get('/public/pass/:claimToken', (req, res) => {
    const token = String(req.params.claimToken || '').trim();
    if (token.length < 10 || token.length > 80) {
      res.status(400).json({ error: 'Invalid pass token.' });
      return;
    }
    const pass = db.getPassByClaimToken(token);
    if (!pass) {
      res.status(404).json({ error: 'Saved pass not found.' });
      return;
    }
    res.json({ claim: pass });
  });

  // --- Church Member Booth (/winners) Public Endpoints ---

  router.get('/public/booth-summary', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getBoothPublicSummary());
  });

  router.get('/public/booth-winners/:voucherCode', (req, res) => {
    const voucherCode = String(req.params.voucherCode || '').trim();
    if (voucherCode.length < 4 || voucherCode.length > 24) {
      res.status(400).json({ error: 'Invalid booth voucher code.' });
      return;
    }
    const winner = db.getBoothWinnerByVoucher(voucherCode, getPublicBaseUrl(req));
    if (!winner) {
      res.status(404).json({ error: 'Booth voucher not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ winner });
  });

  router.post(
    '/public/booth-winners',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many submissions right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = BoothWinnerSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message || 'Please check your details.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const outcome = db.createBoothWinner(parsed.data, getPublicBaseUrl(req));
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(outcome.created ? 201 : 200).json({ winner: outcome.winner });
    })
  );

  router.patch(
    '/public/booth-winners/:voucherCode',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }

      const voucherCode = String(req.params.voucherCode || '').trim();
      const parsed = BoothPublicPatchSchema.safeParse(req.body ?? {});
      if (voucherCode.length < 4 || voucherCode.length > 24 || !parsed.success) {
        res.status(400).json({ error: 'Invalid booth update payload.' });
        return;
      }

      const updated = db.patchBoothWinnerByVoucher(
        voucherCode,
        {
          tokenHandedOut: parsed.data.tokenHandedOut ?? parsed.data.tokenCollected,
          whatsappSent: parsed.data.whatsappSent ?? parsed.data.inviteSent,
          friendOpened: parsed.data.friendOpened,
        },
        getPublicBaseUrl(req)
      );
      if (!updated) {
        res.status(404).json({ error: 'Booth voucher not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ winner: updated });
    })
  );

  // --- /register (Church Member Soul Registration) & /present (King of Glory Crown) Public Endpoints ---

  router.get('/public/crown-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getCrownStatus());
  });

  router.post(
    '/public/register-soul',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many submissions right now. Please wait a moment and try again.',
        });
        return;
      }

      const rawBody = req.body ?? {};
      const normalizedBody = {
        ...rawBody,
        memberCount:
          rawBody.memberCount !== undefined ? Number(rawBody.memberCount) : 1,
      };

      const parsed = SoulRegistrationSchema.safeParse(normalizedBody);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message || 'Please check your registration details.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const outcome = db.createSoulRegistration(parsed.data, getPublicBaseUrl(req));
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(outcome.created ? 201 : 200).json({
        registration: outcome.registration,
        crownStatus: outcome.crownStatus,
      });
    })
  );

  // --- /invite/:code Personalized Bilingual VIP Pass & 1-Tap RSVP Confirmation ---
  const PersonalInviteRsvpSchema = z.object({
    status: z.enum(['confirmed', 'declined']),
    seats: z.coerce.number().int().min(1).max(20).optional(),
  });

  router.get('/public/invite/:code', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const invite = db.getPersonalInviteByCode(String(req.params.code || ''));
    if (!invite) {
      res.status(404).json({ error: 'Invitation not found. Please check your invitation link.' });
      return;
    }
    res.json({ invite });
  });

  router.post(
    '/public/invite/:code/rsvp',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many requests right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = PersonalInviteRsvpSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid RSVP response.' });
        return;
      }

      const updated = db.submitPersonalInviteRsvp(String(req.params.code || ''), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Invitation not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ invite: updated });
    })
  );

  // --- /register Guest Self Sign-up (physical "Jesus, the King of Glory" invitation card) ---
  router.post(
    '/public/guest-signup',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many sign-ups right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = GuestSignupSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message || 'Please check your details.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const outcome = db.createGuestSignup(parsed.data, getPublicBaseUrl(req));
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      // Only the guest-facing summary is returned publicly (no admin/WhatsApp internals).
      res.status(outcome.created ? 201 : 200).json({ guest: outcome.guest });
    })
  );

  // --- /reserve Church Member Seat + Souls/Friends Batch Reservation ---
  router.post(
    '/public/member-reserve',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many reservations right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = MemberReserveSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message || 'Please check your reservation details.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const outcome = db.createMemberReservation(parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(outcome.created ? 201 : 200).json({
        reservation: outcome.reservation,
        crownStatus: outcome.crownStatus,
      });
    })
  );

  // --- /reserve Privacy-Preserving Exact-Phone Autofill Lookup ---
  router.post('/public/member-lookup', (req, res) => {
    const ip = getClientIp(req);
    if (!memberLookupLimiter.isAllowed(ip)) {
      res.status(429).json({
        error: 'Too many lookups right now. You can still type your name directly.',
      });
      return;
    }

    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';
    const countryCode =
      typeof req.body?.countryCode === 'string' && /^\+?\d{1,4}$/.test(req.body.countryCode.trim())
        ? req.body.countryCode.trim()
        : undefined;

    res.setHeader('Cache-Control', 'no-store');
    if (rawPhone.replace(/\D/g, '').length < 8) {
      res.json({ matched: false });
      return;
    }

    const result = db.lookupMemberByPhone(rawPhone, countryCode);
    res.json(result);
  });

  // --- Public Lightweight Page Visit Counter (displayed on /admin) ---
  router.post(
    '/public/page-visit',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }

      const rawPath = typeof req.body?.path === 'string' ? req.body.path.trim().slice(0, 120) : '';
      const rawVisitorId =
        typeof req.body?.visitorId === 'string' ? req.body.visitorId.trim().slice(0, 80) : '';

      res.setHeader('Cache-Control', 'no-store');
      const outcome = db.recordPageVisit(rawPath, rawVisitorId);
      if (!outcome.recorded) {
        res.status(400).json({ error: 'Unknown page path.' });
        return;
      }
      await db.flushPersistence();
      res.status(201).json({ ok: true, pagePath: outcome.pagePath });
    })
  );

  router.post(
    '/leads',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many submissions right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = LeadSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message || 'Please check your details.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      const data = parsed.data;
      const phoneCheck = normalizePhoneForWhatsApp(data.phone, data.countryCode);
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error || 'Invalid mobile number.' });
        return;
      }

      const result = db.createOrGetLead({
        clientRequestId: data.clientRequestId,
        visitorId: data.visitorId,
        name: data.name,
        rawPhone: data.phone,
        normalizedPhone: phoneCheck.normalizedPhone,
        gamePlayed: data.gamePlayed,
        score: data.score,
        targetScore: data.targetScore,
        volunteerName: data.volunteerName,
      });
      await db.flushPersistence();

      res.status(201).json({ claim: result });
    })
  );

  router.post(
    '/public/claim/:claimToken',
    asyncHandler(async (req, res) => {
      const token = String(req.params.claimToken || '').trim();
      if (token.length < 10 || token.length > 80) {
        res.status(400).json({ error: 'Invalid claim token.' });
        return;
      }
      const updated = db.markGiftClaimedByToken(token);
      if (!updated) {
        res.status(404).json({ error: 'Winner pass not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ claim: updated });
    })
  );

  // --- Team Passcode / Master PIN Auth & Protected Organizer Endpoints ---

  const resolveTeamSessionUser = (req: Request): TeamSessionUser | null => {
    const payload = getRequestCookiePayload(req);
    if (!payload) return null;
    if (payload.authMethod === 'master_pin') {
      return {
        id: null,
        name: 'Team Admin',
        role: 'admin',
        authMethod: 'master_pin',
      };
    }
    if (payload.authMethod === 'sg_pin') {
      if (!getConfiguredSgAdminPin()) return null;
      return {
        id: null,
        name: 'Singapore Admin',
        role: 'sg_admin',
        authMethod: 'sg_pin',
      };
    }
    if (payload.authMethod === 'passcode' && payload.memberId !== null) {
      const member = db.getTeamUserById(payload.memberId);
      if (!member || !member.active) return null;
      return {
        id: member.id,
        name: member.name,
        role: member.role,
        authMethod: 'passcode',
      };
    }
    return null;
  };

  const requireActiveTeamAuth = (req: Request, res: Response, next: NextFunction): void => {
    const user = resolveTeamSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Team passcode or PIN session required.' });
      return;
    }
    res.locals.teamUser = user;
    next();
  };

  /** Blocks campus-scoped Singapore Admins from accessing Johor Bahru or full-campaign APIs. */
  const requireFullCampusAuth = (req: Request, res: Response, next: NextFunction): void => {
    const user = resolveTeamSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Team passcode or PIN session required.' });
      return;
    }
    if (user.role === 'sg_admin') {
      res.status(403).json({
        error: 'Singapore Admin access is limited to Singapore registrations only.',
      });
      return;
    }
    if (user.role === 'followup') {
      res.status(403).json({
        error: 'Follow-Up Team access is limited to assigned follow-up guests only.',
      });
      return;
    }
    res.locals.teamUser = user;
    next();
  };

  const requireTeamAdmin = (req: Request, res: Response, next: NextFunction): void => {
    const user = resolveTeamSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Team passcode or PIN session required.' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Team Leader / Admin permission required.' });
      return;
    }
    res.locals.teamUser = user;
    next();
  };

  router.get('/team/session', (req, res) => {
    const user = resolveTeamSessionUser(req);
    res.json({ authenticated: Boolean(user), user });
  });

  router.post(
    '/team/login',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!pinLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many incorrect passcode or PIN attempts. Please wait 15 minutes before retrying.',
        });
        return;
      }

      const rawCode =
        typeof req.body?.passcode === 'string' && req.body.passcode.trim()
          ? req.body.passcode.trim()
          : typeof req.body?.pin === 'string'
            ? req.body.pin.trim()
            : '';

      if (!rawCode) {
        res.status(401).json({ error: 'Incorrect passcode or Team PIN.' });
        return;
      }

      if (verifyTeamPin(rawCode)) {
        const masterAdmin: TeamSessionUser = {
          id: null,
          name: 'Team Admin',
          role: 'admin',
          authMethod: 'master_pin',
        };
        pinLimiter.reset(ip);
        setTeamSessionCookie(req, res, masterAdmin);
        res.json({ authenticated: true, user: masterAdmin });
        return;
      }

      if (verifySgAdminPin(rawCode)) {
        const sgAdmin: TeamSessionUser = {
          id: null,
          name: 'Singapore Admin',
          role: 'sg_admin',
          authMethod: 'sg_pin',
        };
        pinLimiter.reset(ip);
        setTeamSessionCookie(req, res, sgAdmin);
        res.json({ authenticated: true, user: sgAdmin });
        return;
      }

      const memberUser = db.authenticateTeamUserByPasscode(rawCode);
      if (!memberUser) {
        res.status(401).json({ error: 'Incorrect passcode or Team PIN.' });
        return;
      }

      await db.flushPersistence();
      pinLimiter.reset(ip);
      setTeamSessionCookie(req, res, memberUser);
      res.json({ authenticated: true, user: memberUser });
    })
  );

  router.post('/team/logout', (req, res) => {
    clearTeamSessionCookie(req, res);
    res.json({ authenticated: false, user: null });
  });

  router.get('/team/users', requireFullCampusAuth, (_req, res) => {
    res.json({ users: db.listTeamUsers() });
  });

  router.post(
    '/team/users',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const parsed = CreateTeamUserSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Please check the member name and passcode.';
        res.status(400).json({ error: msg });
        return;
      }

      const outcome = db.createTeamUser(parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(201).json({ user: outcome.user });
    })
  );

  router.patch(
    '/team/users/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }

      const parsed = PatchTeamUserSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid team member update payload.';
        res.status(400).json({ error: msg });
        return;
      }

      const actor = resolveTeamSessionUser(req);
      if (actor && actor.id === id) {
        if (parsed.data.active === false) {
          res.status(400).json({ error: 'You cannot pause your own active account.' });
          return;
        }
        if (parsed.data.role && parsed.data.role !== 'admin') {
          res.status(400).json({
            error: 'You cannot remove your own Team Leader / Admin role while signed in.',
          });
          return;
        }
      }

      const outcome = db.updateTeamUser(id, parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.json({ user: outcome.user });
    })
  );

  router.delete(
    '/team/users/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }

      const actor = resolveTeamSessionUser(req);
      if (actor && actor.id === id) {
        res.status(400).json({ error: 'You cannot remove your own active account.' });
        return;
      }

      const deleted = db.deleteTeamUser(id);
      if (!deleted) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ ok: true });
    })
  );

  router.get('/team/master-stats', requireFullCampusAuth, (_req, res) => {
    res.json(db.getMasterAnalytics());
  });

  router.get('/team/activity-log', requireFullCampusAuth, (req, res) => {
    const parsed = ActivityLogQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid activity log filter parameters.' });
      return;
    }
    res.json(db.listActivityLogs(parsed.data));
  });

  router.get('/team/leads', requireFullCampusAuth, (req, res) => {
    const payload = db.listTeamLeads(getPublicBaseUrl(req));
    res.json(payload);
  });

  router.patch(
    '/team/leads/:id',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid lead ID.' });
        return;
      }
      const parsed = LeadPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid update payload.' });
        return;
      }

      const actor = res.locals.teamUser as TeamSessionUser | undefined;
      if (actor?.role === 'followup') {
        res.status(403).json({
          error: 'Use the follow-up update endpoint to update your assigned guests.',
        });
        return;
      }
      let patchPayload = parsed.data;
      if (actor?.role === 'sg_admin') {
        const campus = db.getLeadCampus(id);
        if (!campus) {
          res.status(404).json({ error: 'Contact not found.' });
          return;
        }
        if (campus !== 'sg') {
          res.status(403).json({
            error: 'Singapore Admin access is limited to Singapore registrations only.',
          });
          return;
        }
        // Restrict SG Admin mutations to attendance check-in, WhatsApp status, and notes
        patchPayload = {
          attended: parsed.data.attended,
          whatsappSent: parsed.data.whatsappSent,
          notes: parsed.data.notes,
        };
      }

      const updated = db.updateLeadStatus(id, patchPayload, getPublicBaseUrl(req));
      if (!updated) {
        res.status(404).json({ error: 'Contact not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ lead: updated });
    })
  );

  router.get('/team/leads/export.csv', requireFullCampusAuth, (req, res) => {
    const { leads } = db.listTeamLeads(getPublicBaseUrl(req));
    const headers = [
      'ID',
      'Redemption Code',
      'Name',
      'WhatsApp Number',
      'Volunteer',
      'Follow-Up Status',
      'Engagement Tier',
      'Gift Claimed',
      'WhatsApp Sent',
      'Remarks',
      'Remarks Updated At',
      'First Game',
      'First Score',
      'Total Games Played',
      'Games Played After Interaction',
      'Invitations Shared',
      'E-Tickets Downloaded',
      'Calendar Adds',
      'E-Invite Views',
      'Google Maps Clicks',
      'Waze Clicks',
      'Created At',
      'Last Active At',
    ];
    const rows = leads.map((l) => {
      const engagementTier =
        l.calendarAdds > 0 || l.inviteShares > 0 || l.gamesAfterInteraction >= 2
          ? 'Hot'
          : l.gamesAfterInteraction === 1 ||
              l.ticketDownloads > 0 ||
              l.directionsClicks > 0 ||
              l.eInviteViews > 1
            ? 'Warm'
            : 'Street';
      return [
        l.id,
        l.redemptionCode,
        l.name,
        l.normalizedPhone,
        l.volunteerName || 'General',
        l.followUpStatus,
        engagementTier,
        l.giftClaimed ? 'Yes' : 'No',
        l.whatsappSent ? 'Yes' : 'No',
        l.notes,
        l.notesUpdatedAt,
        l.gamePlayed,
        l.score,
        l.totalGamesPlayed,
        l.gamesAfterInteraction,
        l.inviteShares,
        l.ticketDownloads,
        l.calendarAdds,
        l.eInviteViews,
        l.googleMapsClicks,
        l.wazeClicks,
        l.createdAt,
        l.lastActiveAt,
      ]
        .map(sanitizeCsvCell)
        .join(',');
    });

    const csv = `\uFEFF${headers.join(',')}\r\n${rows.join('\r\n')}\r\n`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="christmas-outreach-contacts.csv"');
    res.send(csv);
  });

  // --- Church Member Booth (/winners) Team Management ---

  router.get('/team/booth-winners', requireFullCampusAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.listBoothWinners(getPublicBaseUrl(req)));
  });

  router.patch(
    '/team/booth-winners/:id',
    requireFullCampusAuth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid booth winner ID.' });
        return;
      }

      const parsed = BoothTeamPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid booth winner update payload.';
        res.status(400).json({ error: msg });
        return;
      }

      const updated = db.patchBoothWinnerById(id, parsed.data, getPublicBaseUrl(req));
      if (!updated) {
        res.status(404).json({ error: 'Booth winner record not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ winner: updated });
    })
  );

  // --- /admin Unified Registration, Attendance & Crown Goal Console Endpoints ---

  router.get('/team/admin-overview', requireActiveTeamAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = res.locals.teamUser as TeamSessionUser | undefined;
    const scope = actor?.role === 'sg_admin' ? 'sg' : 'all';
    res.json(db.getAdminOverview(getPublicBaseUrl(req), scope, actor));
  });

  const FollowupAssignSchema = z.object({
    records: z
      .array(
        z.object({
          source: z.enum(['register', 'arcade']),
          recordId: z.number().int().positive(),
        })
      )
      .min(1)
      .max(250),
    assigneeId: z.number().int().positive().nullable(),
  });

  const FollowupAutoSplitSchema = z.object({
    guestsOnly: z.boolean().optional().default(true),
  });

  const FollowupActionSchema = z.object({
    source: z.enum(['register', 'arcade']),
    recordId: z.number().int().positive(),
    actionType: z.enum(['card_wa_click', 'wa_text_click', 'send_reminder_click', 'send_wishes_click']),
    detail: z.string().trim().max(220).optional().default(''),
  });

  const FollowupRecordPatchSchema = z.object({
    notes: z.string().max(500).optional(),
    followupOutcome: z
      .enum([
        'pending',
        'sent_no_reply',
        'will_come',
        'needs_transport',
        'no_whatsapp',
        'not_reachable',
        'declined',
      ])
      .optional(),
    seats: z.number().int().min(1).max(50).optional(),
    invitedBy: z.string().max(100).optional(),
    needsTransport: z.boolean().optional(),
    pickupArea: z.string().max(120).optional(),
    transportPickupTime: z.string().max(60).optional(),
    transportDriver: z.string().max(100).optional(),
    transportStatus: z.enum(['pending', 'arranged', 'confirmed', 'picked_up']).optional(),
  });

  router.post(
    '/team/followup-assign',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const parsed = FollowupAssignSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid follow-up assignment payload.' });
        return;
      }
      const actor = res.locals.teamUser as TeamSessionUser;
      const result = db.assignAdminRecords(parsed.data.records, parsed.data.assigneeId, actor);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.json(result);
    })
  );

  router.post(
    '/team/followup-auto-split',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const parsed = FollowupAutoSplitSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid auto-split request.' });
        return;
      }
      const actor = res.locals.teamUser as TeamSessionUser;
      const result = db.autoSplitUnassignedFollowup(
        getPublicBaseUrl(req),
        actor,
        parsed.data.guestsOnly
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.json(result);
    })
  );

  router.post(
    '/team/followup-action',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const parsed = FollowupActionSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid follow-up action payload.' });
        return;
      }
      const actor = res.locals.teamUser as TeamSessionUser;
      if (actor.role === 'sg_admin') {
        const campus =
          parsed.data.source === 'register'
            ? db.getSoulRegistrationCampus(parsed.data.recordId)
            : db.getLeadCampus(parsed.data.recordId);
        if (campus && campus !== 'sg') {
          res.status(403).json({
            error: 'Singapore Admin access is limited to Singapore registrations only.',
          });
          return;
        }
      }
      const result = db.recordFollowupAction(
        parsed.data.source,
        parsed.data.recordId,
        parsed.data.actionType,
        parsed.data.detail,
        actor
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.json({ ok: true });
    })
  );

  router.patch(
    '/team/followup-record/:source/:id',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const rawSource = req.params.source;
      if (rawSource !== 'register' && rawSource !== 'arcade') {
        res.status(400).json({ error: 'Invalid record source.' });
        return;
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid record ID.' });
        return;
      }
      const parsed = FollowupRecordPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid follow-up update payload.' });
        return;
      }
      const actor = res.locals.teamUser as TeamSessionUser;
      if (actor.role === 'sg_admin') {
        const campus =
          rawSource === 'register' ? db.getSoulRegistrationCampus(id) : db.getLeadCampus(id);
        if (campus && campus !== 'sg') {
          res.status(403).json({
            error: 'Singapore Admin access is limited to Singapore registrations only.',
          });
          return;
        }
      }
      const result = db.updateFollowupRecord(rawSource, id, parsed.data, actor);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.json({ ok: true });
    })
  );

  // --- /come JB Christmas Eve Door Check-In & Walk-In Crew Station ---

  const GuestCategorySchema = z.string().trim().max(240).optional();

  const ComeWalkInSchema = z.object({
    name: z.string().trim().min(2, 'Please enter a name (at least 2 characters).').max(80),
    phone: z.string().trim().min(6, 'Please enter a valid mobile number.').max(30),
    seats: z.coerce.number().int().min(1).max(50).default(1),
    location: z.string().trim().max(180).optional(),
    invitedBy: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional(),
    category: GuestCategorySchema,
    attended: z.boolean().optional(),
  });

  const ComeRecordPatchSchema = z.object({
    attended: z.boolean().optional(),
    seats: z.coerce.number().int().min(1).max(50).optional(),
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    location: z.string().trim().max(180).optional(),
    invitedBy: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional(),
    category: GuestCategorySchema,
  });

  router.get('/team/come/overview', requireActiveTeamAuth, (req, res) => {
    const actor = res.locals.teamUser as TeamSessionUser;
    if (actor.role === 'sg_admin') {
      res.status(403).json({ error: 'Door check-in (/come) is for Johor Bahru crew only.' });
      return;
    }
    const overview = db.getComeOverview(getPublicBaseUrl(req));
    res.json(overview);
  });

  router.post(
    '/team/come/walkin',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const actor = res.locals.teamUser as TeamSessionUser;
      if (actor.role === 'sg_admin') {
        res.status(403).json({ error: 'Door check-in (/come) is for Johor Bahru crew only.' });
        return;
      }
      const parsed = ComeWalkInSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid walk-in data.' });
        return;
      }
      const result = db.createComeWalkIn(parsed.data, getPublicBaseUrl(req), actor);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.status(result.created ? 201 : 200).json({
        ok: true,
        record: result.record,
        created: result.created,
        overview: result.overview,
      });
    })
  );

  router.patch(
    '/team/come/:source/:id',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const actor = res.locals.teamUser as TeamSessionUser;
      if (actor.role === 'sg_admin') {
        res.status(403).json({ error: 'Door check-in (/come) is for Johor Bahru crew only.' });
        return;
      }
      const rawSource = req.params.source;
      if (rawSource !== 'register' && rawSource !== 'arcade') {
        res.status(400).json({ error: 'Invalid record source.' });
        return;
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid record ID.' });
        return;
      }
      const parsed = ComeRecordPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
        return;
      }
      const result = db.updateComeRecord(rawSource, id, parsed.data, getPublicBaseUrl(req), actor);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      await db.flushPersistence();
      res.json({ ok: true, record: result.record, overview: result.overview });
    })
  );

  router.patch(
    '/team/soul-registrations/:id',
    requireActiveTeamAuth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid soul registration ID.' });
        return;
      }

      const parsed = SoulRegistrationPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid soul registration update payload.' });
        return;
      }

      const actor = res.locals.teamUser as TeamSessionUser | undefined;
      if (actor?.role === 'followup') {
        res.status(403).json({
          error: 'Use the follow-up update endpoint to update your assigned guests.',
        });
        return;
      }
      let patchPayload = parsed.data;
      if (actor?.role === 'sg_admin') {
        const campus = db.getSoulRegistrationCampus(id);
        if (!campus) {
          res.status(404).json({ error: 'Soul registration record not found.' });
          return;
        }
        if (campus !== 'sg') {
          res.status(403).json({
            error: 'Singapore Admin access is limited to Singapore registrations only.',
          });
          return;
        }
        // Restrict SG Admin mutations to attendance check-in, WhatsApp status, and notes
        patchPayload = {
          attended: parsed.data.attended,
          whatsappSent: parsed.data.whatsappSent,
          notes: parsed.data.notes,
        };
      }

      const updated = db.patchSoulRegistrationById(id, patchPayload, getPublicBaseUrl(req));
      if (!updated) {
        res.status(404).json({ error: 'Soul registration record not found.' });
        return;
      }

      await db.flushPersistence();
      const baseUrl = getPublicBaseUrl(req);
      res.json({
        registration: updated,
        crownStatus:
          actor?.role === 'sg_admin'
            ? db.getAdminOverview(baseUrl, 'sg').crownStatus
            : db.getCrownStatus(),
      });
    })
  );

  const verifyAdminDeletePassword = (req: Request, res: Response): boolean => {
    const ip = getClientIp(req);
    if (!pinLimiter.isAllowed(ip)) {
      res.status(429).json({
        error: 'Too many incorrect delete password attempts. Please wait 15 minutes before retrying.',
      });
      return false;
    }

    const rawCode =
      typeof req.body?.passcode === 'string' && req.body.passcode.trim()
        ? req.body.passcode.trim()
        : typeof req.body?.password === 'string' && req.body.password.trim()
          ? req.body.password.trim()
          : '';

    if (!rawCode) {
      res.status(403).json({
        error: 'Please enter the admin password / PIN to confirm permanent deletion.',
      });
      return false;
    }

    const envDeleteCode = (process.env.ADMIN_DELETE_PASSCODE || '').trim();
    if (envDeleteCode) {
      const a = Buffer.from(rawCode, 'utf8');
      const b = Buffer.from(envDeleteCode, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        pinLimiter.reset(ip);
        return true;
      }
    }

    if (verifyTeamPin(rawCode)) {
      pinLimiter.reset(ip);
      return true;
    }

    const adminMatch = db.authenticateTeamUserByPasscode(rawCode);
    if (adminMatch && adminMatch.role === 'admin') {
      pinLimiter.reset(ip);
      return true;
    }

    res.status(403).json({
      error: 'Incorrect admin password / PIN. Entry was not deleted.',
    });
    return false;
  };

  router.delete(
    '/team/soul-registrations/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid registration ID.' });
        return;
      }
      if (!verifyAdminDeletePassword(req, res)) {
        return;
      }
      const deletedBy = res.locals.teamUser?.name || 'Team Admin';
      const deleted = db.deleteSoulRegistrationById(id, deletedBy);
      if (!deleted) {
        res.status(404).json({ error: 'Registration record not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ deleted: true, id, crownStatus: db.getCrownStatus() });
    })
  );

  router.delete(
    '/team/leads/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid guest record ID.' });
        return;
      }
      if (!verifyAdminDeletePassword(req, res)) {
        return;
      }
      const deletedBy = res.locals.teamUser?.name || 'Team Admin';
      const deleted = db.deleteLeadById(id, deletedBy);
      if (!deleted) {
        res.status(404).json({ error: 'Guest record not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ deleted: true, id, crownStatus: db.getCrownStatus() });
    })
  );

  router.post(
    '/team/reset-visits-and-arcade',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      if (!verifyAdminDeletePassword(req, res)) {
        return;
      }
      const summary = db.resetVisitsAndArcadeCounts();
      await db.flushPersistence();
      res.json({ ok: true, ...summary });
    })
  );

  router.patch(
    '/team/crown-settings',
    requireFullCampusAuth,
    asyncHandler(async (req, res) => {
      const parsed = CrownSettingsPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid crown target settings.';
        res.status(400).json({ error: msg });
        return;
      }

      const updatedSettings = db.patchCrownSettings(parsed.data);
      await db.flushPersistence();
      res.json({
        settings: updatedSettings,
        crownStatus: db.getCrownStatus(),
      });
    })
  );

  router.get('/team/admin-export.csv', requireActiveTeamAuth, (req, res) => {
    const actor = res.locals.teamUser as TeamSessionUser | undefined;
    if (actor?.role === 'followup') {
      res.status(403).json({ error: 'Follow-Up Team accounts cannot export full CSV.' });
      return;
    }
    const isSgOnly = actor?.role === 'sg_admin';
    const csv = db.exportAdminUnifiedCsv(getPublicBaseUrl(req), isSgOnly ? 'sg' : 'all');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      isSgOnly
        ? 'attachment; filename="singapore-christmas-registrations.csv"'
        : 'attachment; filename="christmas-unified-souls-attendance.csv"'
    );
    res.send(csv);
  });

  router.get('/team/admin-export.vcf', requireActiveTeamAuth, (req, res) => {
    const actor = res.locals.teamUser as TeamSessionUser | undefined;
    const isSgOnly = actor?.role === 'sg_admin';
    const rawCampus = typeof req.query.campus === 'string' ? req.query.campus.toLowerCase() : 'all';
    const campus: 'all' | 'jb' | 'sg' = isSgOnly
      ? 'sg'
      : rawCampus === 'jb' || rawCampus === 'sg'
        ? rawCampus
        : 'all';

    const validRoles = new Set<VcardRoleFilter>([
      'all',
      'church_member',
      'invited_guest',
      'direct_no_inviter',
      'direct_invited',
      'direct_guest',
      'arcade_guest',
      'new_guests',
      'needs_transport',
    ]);
    const rawRole = typeof req.query.role === 'string' ? req.query.role : 'all';
    const role: VcardRoleFilter = validRoles.has(rawRole as VcardRoleFilter)
      ? (rawRole as VcardRoleFilter)
      : 'all';

    const validAttendance = new Set<VcardAttendanceFilter>([
      'all',
      'attended',
      'pending',
      'rsvp_confirmed',
      'rsvp_declined',
      'no_whatsapp',
      'not_reachable',
      'rsvp_unconfirmed',
    ]);
    const rawAttendance = typeof req.query.attendance === 'string' ? req.query.attendance : 'all';
    const attendance: VcardAttendanceFilter = validAttendance.has(
      rawAttendance as VcardAttendanceFilter
    )
      ? (rawAttendance as VcardAttendanceFilter)
      : 'all';

    const zone = typeof req.query.zone === 'string' ? req.query.zone.slice(0, 80) : 'ALL';
    const assignee =
      actor?.role === 'followup'
        ? 'ALL'
        : typeof req.query.assignee === 'string'
          ? req.query.assignee.slice(0, 40)
          : 'ALL';
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';

    const overview = db.getAdminOverview(getPublicBaseUrl(req), isSgOnly ? 'sg' : 'all', actor);
    const isFollowupWorker = actor?.role === 'followup';
    const isRoshanWorker = isFollowupWorker && db.isTransportCoordinator(actor);
    const strictlyScopedRecords = isFollowupWorker
      ? overview.records.filter(
          (r) =>
            r.campus === 'jb' &&
            ((actor?.id !== null &&
              actor?.id !== undefined &&
              r.assignedToMemberId === actor.id) ||
              (isRoshanWorker && Boolean(r.needsTransport)))
        )
      : overview.records;
    const exported = buildAdminVcardExport(strictlyScopedRecords, {
      campus: isFollowupWorker ? 'jb' : campus,
      role: isFollowupWorker ? (role === 'needs_transport' ? 'needs_transport' : 'all') : role,
      attendance: isFollowupWorker ? 'all' : attendance,
      zone: isFollowupWorker ? 'ALL' : zone,
      assignee,
      q: isFollowupWorker ? '' : q,
    });

    const campusSlug =
      actor?.role === 'followup'
        ? `followup-${(actor.name || 'team').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        : campus === 'sg'
          ? 'cccsg'
          : campus === 'jb'
            ? 'cccjb'
            : 'ccc';
    const roleSlug =
      role === 'all'
        ? 'contacts'
        : role === 'new_guests'
          ? 'guests-only'
          : role.replace(/_/g, '-');
    const filename = `${campusSlug}-christmas-2026-${roleSlug}.vcf`;

    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Exported-Contacts', String(exported.count));
    res.send(exported.vcf);
  });

  router.put(
    '/team/settings',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const parsed = SettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid event settings.';
        res.status(400).json({ error: msg });
        return;
      }
      const updated = db.updateSettings(parsed.data);
      await db.flushPersistence();
      res.json({
        settings: updated,
        googleCalendarUrl: buildGoogleCalendarUrl(updated),
      });
    })
  );

  // --- Admin-only Private Past Member Directory (for /reserve phone-first autofill) ---
  router.get('/team/member-directory/status', requireTeamAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: db.getMemberDirectoryStatus() });
  });

  router.post(
    '/team/member-directory/import',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      let csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
      const xlsxBase64 = typeof req.body?.xlsxBase64 === 'string' ? req.body.xlsxBase64.trim() : '';

      if (xlsxBase64) {
        try {
          const buf = Buffer.from(xlsxBase64, 'base64');
          csvText = convertXlsxBufferToCsv(buf);
        } catch (err) {
          res.status(400).json({
            error:
              err instanceof Error && err.message
                ? err.message
                : 'Could not read that .xlsx Excel file. Try exporting as CSV.',
          });
          return;
        }
      }

      if (csvText.trim().length < 5) {
        res.status(400).json({
          error: 'Please upload an Excel (.xlsx) or CSV (.csv) file containing Name and Phone columns.',
        });
        return;
      }
      const locationFilter =
        typeof req.body?.locationFilter === 'string' ? req.body.locationFilter.trim() : 'JOHOR_BAHRU';
      const result = db.importMemberDirectoryCsv(csvText, locationFilter);
      await db.flushPersistence();
      res.json({
        result,
        status: db.getMemberDirectoryStatus(),
      });
    })
  );

  router.delete(
    '/team/member-directory',
    requireTeamAdmin,
    asyncHandler(async (_req, res) => {
      db.clearMemberDirectory();
      await db.flushPersistence();
      res.json({ status: db.getMemberDirectoryStatus() });
    })
  );

  router.get('/team/qr.svg', requireFullCampusAuth, async (req, res) => {
    const targetUrl = String(req.query.url || '').trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl) || targetUrl.length > 500) {
      res.status(400).json({ error: 'Valid http(s) URL required.' });
      return;
    }
    try {
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        margin: 2,
        width: 360,
        color: {
          dark: '#0b1914',
          light: '#ffffff',
        },
      });
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.send(svg);
    } catch {
      res.status(500).json({ error: 'Failed to generate QR code.' });
    }
  });

  // --- 2-Phone Live Versus Rooms (Starlight Air Hockey) ---

  router.post('/versus/rooms', (req, res) => {
    const ip = getClientIp(req);
    if (!roomActionLimiter.isAllowed(ip)) {
      res.status(429).json({ error: 'Too many room requests. Please wait a moment.' });
      return;
    }
    const parsed = CreateVersusRoomSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid room setup.' });
      return;
    }
    const outcome = hockeyRooms.createRoom(parsed.data.hostName);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(outcome.data);
  });

  router.post('/versus/rooms/join', (req, res) => {
    const ip = getClientIp(req);
    if (!roomActionLimiter.isAllowed(ip)) {
      res.status(429).json({ error: 'Too many join attempts. Please wait a moment.' });
      return;
    }
    const parsed = JoinVersusRoomSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Enter a valid 4-digit room code.';
      res.status(400).json({ error: msg });
      return;
    }
    const outcome = hockeyRooms.joinRoom(parsed.data.code, parsed.data.joinerName);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(outcome.data);
  });

  router.get('/versus/rooms/:code/stream', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const err = hockeyRooms.attachStream(req.params.code, token, res);
    if (err) {
      res.status(err.status).json({ error: err.error });
    }
  });

  router.get('/versus/rooms/:code', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const outcome = hockeyRooms.getSnapshot(req.params.code, token);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ snapshot: outcome.snapshot });
  });

  router.post('/versus/rooms/:code/input', (req, res) => {
    const ip = getClientIp(req);
    if (!versusInputLimiter.isAllowed(ip)) {
      res.status(429).json({ error: 'Input rate limit exceeded.' });
      return;
    }
    const parsed = VersusInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid striker input.' });
      return;
    }
    const outcome = hockeyRooms.updateInput(
      req.params.code,
      parsed.data.token,
      parsed.data.x,
      parsed.data.y
    );
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ snapshot: outcome.snapshot });
  });

  router.post('/versus/rooms/:code/leave', (req, res) => {
    const parsed = VersusLeaveSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid leave payload.' });
      return;
    }
    const outcome = hockeyRooms.leaveRoom(req.params.code, parsed.data.token);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // Christmas Evangelism (/evangelism) — Public & Team Admin Routes
  // =========================================================================

  const EvangelismSignupSchema = z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Please enter your full name (at least 2 characters).')
      .max(80, 'Name must be 80 characters or fewer.'),
    phone: z
      .string()
      .trim()
      .min(5, 'Please enter your WhatsApp / mobile number.')
      .max(30, 'Phone number is too long.'),
    slotIds: z
      .array(z.coerce.number().int().positive())
      .min(1, 'Please select at least one evangelism slot.')
      .max(30, 'Too many slots selected.'),
    needsTransport: z.boolean().optional(),
    transportMode: z.enum(['own', 'need_ride', 'can_drive']).optional(),
    pickupArea: z.string().trim().max(120).optional().default(''),
    notes: z.string().trim().max(240).optional().default(''),
    countryCode: z.string().trim().max(6).optional(),
  });

  const EvangelismSlotSchema = z.object({
    dayDate: z.string().trim().min(4, 'Date is required.').max(20),
    dayLabel: z.string().trim().min(2, 'Day label is required.').max(60),
    location: z.string().trim().min(2, 'Location is required.').max(100),
    timeLabel: z.string().trim().min(1, 'Time is required.').max(40),
    leaderName: z.string().trim().min(1, 'Leader is required.').max(80),
    meetingPoint: z.string().trim().max(120).optional(),
    cardsPlanted: z.coerce.number().int().min(0).max(50000).optional(),
    highlightNote: z.string().trim().max(240).optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  });

  const EvangelismSlotPatchSchema = EvangelismSlotSchema.partial();

  router.get('/public/evangelism/slots', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ slots: db.listPublicEvangelismSlots() });
  });

  router.post(
    '/public/evangelism/signup',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many sign-ups right now. Please wait a moment and try again.',
        });
        return;
      }

      const parsed = EvangelismSignupSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please check your sign-up details.',
        });
        return;
      }

      const outcome = db.signupForEvangelism(parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(201).json({
        result: outcome.result,
        slots: db.listPublicEvangelismSlots(),
      });
    })
  );

  router.get('/team/evangelism', requireFullCampusAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getEvangelismAdminOverview(getPublicBaseUrl(req)));
  });

  router.post(
    '/team/evangelism/slots',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const parsed = EvangelismSlotSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please check slot details.',
        });
        return;
      }

      const slot = db.createEvangelismSlot(parsed.data);
      await db.flushPersistence();
      res.status(201).json({ slot, overview: db.getEvangelismAdminOverview(getPublicBaseUrl(req)) });
    })
  );

  router.patch(
    '/team/evangelism/slots/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid slot ID.' });
        return;
      }

      const parsed = EvangelismSlotPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please check slot update details.',
        });
        return;
      }

      const slot = db.updateEvangelismSlot(id, parsed.data);
      if (!slot) {
        res.status(404).json({ error: 'Evangelism slot not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ slot, overview: db.getEvangelismAdminOverview(getPublicBaseUrl(req)) });
    })
  );

  router.delete(
    '/team/evangelism/slots/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid slot ID.' });
        return;
      }

      const deleted = db.deleteEvangelismSlot(id);
      if (!deleted) {
        res.status(404).json({ error: 'Evangelism slot not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ deleted: true, overview: db.getEvangelismAdminOverview(getPublicBaseUrl(req)) });
    })
  );

  router.delete(
    '/team/evangelism/signups/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid sign-up ID.' });
        return;
      }

      const deleted = db.deleteEvangelismSignup(id);
      if (!deleted) {
        res.status(404).json({ error: 'Volunteer sign-up not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ deleted: true, overview: db.getEvangelismAdminOverview(getPublicBaseUrl(req)) });
    })
  );

  // =========================================================================
  // /homechurchselesajaya — Christmas @ Home Church Newcomer Sign-Up
  // =========================================================================

  const HomeChurchNewcomerSchema = z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Please enter the newcomer’s full name (at least 2 characters).')
      .max(80, 'Name must be 80 characters or fewer.'),
    phone: z
      .string()
      .trim()
      .min(5, 'Please enter a valid mobile / WhatsApp number.')
      .max(32, 'Phone number is too long.'),
    invitedBy: z
      .string()
      .trim()
      .min(2, 'Please enter who brought / invited them.')
      .max(80, 'Brought by name must be 80 characters or fewer.'),
    countryCode: z.string().regex(/^\d{1,4}$/).optional(),
  });

  router.get('/public/home-church/:slug/summary', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getHomeChurchPublicSummary(req.params.slug));
  });

  router.post(
    '/public/home-church/:slug/signup',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many sign-ups from this device right now. Please wait a minute and try again.',
        });
        return;
      }

      const parsed = HomeChurchNewcomerSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please check the newcomer’s details.',
        });
        return;
      }

      const outcome = db.submitHomeChurchNewcomer(req.params.slug, parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      await db.flushPersistence();
      res.status(201).json({
        result: outcome.result,
        totalCount: outcome.totalCount,
      });
    })
  );

  router.get('/team/home-church/:slug', requireFullCampusAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getHomeChurchAdminOverview(req.params.slug));
  });

  router.delete(
    '/team/home-church/newcomers/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid newcomer ID.' });
        return;
      }

      const outcome = db.deleteHomeChurchNewcomer(id);
      if (!outcome.deleted) {
        res.status(404).json({ error: 'Home church newcomer not found.' });
        return;
      }

      await db.flushPersistence();
      res.json({ deleted: true, overview: db.getHomeChurchAdminOverview(outcome.groupSlug) });
    })
  );

  /* ==========================================================================
     Christmas @ Shane Home — Isolated Home Party Arcade, TV & Host Admin APIs
     ========================================================================== */

  const ShaneRegisterSchema = z.object({
    name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).').max(80),
    phone: z.string().trim().min(5, 'Please enter your mobile number.').max(30),
  });

  const ShaneRunStartSchema = z.object({
    gameId: ActiveGameIdEnum,
    playerToken: z.string().trim().min(10).max(80),
  });

  const ShaneRunFinishSchema = z.object({
    playerToken: z.string().trim().min(10).max(80),
    score: z.number().int().min(0).max(100000),
    endReason: z.enum(['time', 'lives', 'moves', 'knockout']),
  });

  const ShaneAdminPatchSchema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    notes: z.string().max(500).optional(),
  });

  router.post(
    '/shane/register',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!leadLimiter.isAllowed(ip)) {
        res.status(429).json({
          error: 'Too many check-ins right now. Please wait a moment and try again.',
        });
        return;
      }
      const parsed = ShaneRegisterSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please check your name and phone number.',
        });
        return;
      }
      const outcome = db.registerOrResumeShanePlayer(parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      await db.flushPersistence();
      res.status(outcome.created ? 201 : 200).json({
        created: outcome.created,
        player: outcome.player,
      });
    })
  );

  router.get('/shane/player/:playerToken', (req, res) => {
    const token = String(req.params.playerToken || '').trim();
    if (token.length < 10 || token.length > 80) {
      res.status(400).json({ error: 'Invalid player token.' });
      return;
    }
    const player = db.getShanePlayerByToken(token);
    if (!player) {
      res.status(404).json({ error: 'Player session not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ player });
  });

  router.post(
    '/shane/runs/start',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = ShaneRunStartSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid game start request.' });
        return;
      }
      const outcome = db.startShaneRun(parsed.data);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      await db.flushPersistence();
      res.status(201).json({ runId: outcome.runId });
    })
  );

  router.post(
    '/shane/runs/:runId/finish',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      if (!telemetryLimiter.isAllowed(ip)) {
        res.status(429).json({ error: 'Rate limit exceeded.' });
        return;
      }
      const runId = String(req.params.runId || '').trim();
      const parsed = ShaneRunFinishSchema.safeParse(req.body ?? {});
      if (runId.length < 10 || runId.length > 80 || !parsed.success) {
        res.status(400).json({ error: 'Invalid round result.' });
        return;
      }
      const outcome = db.finishShaneRun({ runId, ...parsed.data });
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      await db.flushPersistence();
      res.json({ ...outcome.result, player: outcome.player });
    })
  );

  router.get('/shane/present', (req, res) => {
    const token =
      typeof req.query.playerToken === 'string' ? req.query.playerToken.trim() : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getShaneOverviewPublic(getPublicBaseUrl(req), token));
  });

  router.get('/shane/leaderboard/:gameId', (req, res) => {
    const gameParsed = ActiveGameIdEnum.safeParse(req.params.gameId);
    if (!gameParsed.success) {
      res.status(400).json({ error: 'Invalid game ID.' });
      return;
    }
    const token =
      typeof req.query.playerToken === 'string' ? req.query.playerToken.trim() : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getShaneFullGameLeaderboard(gameParsed.data, token));
  });

  router.get('/shane/admin/overview', requireTeamAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getShaneAdminOverview());
  });

  router.patch(
    '/shane/admin/players/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid player ID.' });
        return;
      }
      const parsed = ShaneAdminPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid player update.',
        });
        return;
      }
      const updated = db.updateShanePlayerAdmin(id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Player not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ player: updated });
    })
  );

  router.delete(
    '/shane/admin/players/:id',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid player ID.' });
        return;
      }
      const deleted = db.deleteShanePlayerAdmin(id);
      if (!deleted) {
        res.status(404).json({ error: 'Player not found.' });
        return;
      }
      await db.flushPersistence();
      res.json({ deleted: true });
    })
  );

  router.post(
    '/shane/admin/reset',
    requireTeamAdmin,
    asyncHandler(async (req, res) => {
      const mode =
        req.body && req.body.mode === 'scores_only' ? 'scores_only' : 'all';
      db.resetShaneData(mode);
      await db.flushPersistence();
      res.json({ reset: true, overview: db.getShaneAdminOverview() });
    })
  );

  router.get('/shane/admin/export.csv', requireTeamAdmin, (_req, res) => {
    const csv = db.buildShaneCsvExport();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shane-christmas-players.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });

  router.get('/shane/admin/export.vcf', requireTeamAdmin, (_req, res) => {
    const { vcf } = db.buildShaneVcardExport();
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shane-christmas-contacts.vcf"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(vcf);
  });

  return router;
}
