import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_CAMPAIGN_TARGETS,
  DEFAULT_CHURCH_ZONES,
  GAME_LABELS_MAP,
  parseGuestCategories,
  type ActiveGameId,
  type ActivityLogCategory,
  type ActivityLogEntry,
  type ActivityLogResponse,
  type AdminOverviewResponse,
  type AdminUnifiedRecord,
  type AnalyticsEventType,
  type BoothGameId,
  type BoothPublicSummaryResponse,
  type BoothRelationship,
  type BoothWinnerPatchInput,
  type BoothWinnerRecord,
  type BoothWinnersResponse,
  type BoothWinnerSubmissionInput,
  type BoothWinnersStats,
  type CampaignTargets,
  type ComeAttendeeRecord,
  type ComeOverviewResponse,
  type ComeOverviewStats,
  type ComeRecordPatchInput,
  type ComeWalkInInput,
  type CrownFeedItem,
  type CrownSettingsPatchInput,
  type CrownStatusResponse,
  type CrownZoneStat,
  type DeletedRecordBackup,
  type EvangelismAdminResponse,
  type EvangelismMemberBadge,
  type EvangelismOutreachGuestRecord,
  type EvangelismSignupInput,
  type EvangelismSignupRecord,
  type EvangelismSignupResult,
  type EvangelismSlotAdmin,
  type EvangelismSlotMutationInput,
  type EvangelismSlotPublic,
  type EvangelismTransportMode,
  type EventSettings,
  type FollowUpStatus,
  type FollowupActionLogEntry,
  type FollowupActionType,
  type FollowupAssigneeOption,
  type FollowupMonitorSummary,
  type FollowupWorkerStat,
  type FullGameLeaderboard,
  type GameAnalyticsRow,
  type GameId,
  type GameLeaderboard,
  type GuestFollowupOutcome,
  type GuestRsvpStatus,
  type PersonalInviteRecord,
  type GuestSignupInput,
  type GuestSignupResult,
  type HomeChurchAdminResponse,
  type HomeChurchNewcomerInput,
  type HomeChurchNewcomerRecord,
  type HomeChurchSignupResult,
  type LeadPatchInput,
  type MasterAnalyticsResponse,
  type MemberDirectoryImportResult,
  type MemberDirectoryStatus,
  type MemberLookupResult,
  type MemberReserveInput,
  type MemberReserveResult,
  type MemberReservedEntry,
  type PageVisitRow,
  type PageVisitSummary,
  type PublicClaimResult,
  type RecentActivityItem,
  type RunFinishResult,
  type ShaneAdminOverviewResponse,
  type ShaneOverallEntry,
  type ShanePlayerProfile,
  type ShanePresentResponse,
  type ShaneRecentRunEntry,
  type SoulPersonType,
  type SoulRegistrationInput,
  type SoulRegistrationPatchInput,
  type SoulRegistrationRecord,
  type StorageStatusInfo,
  type TeamDashboardStats,
  type TeamLeadRecord,
  type TeamMemberRecord,
  type TeamSessionUser,
  type TeamUserRole,
  type TvBoardData,
  type TvDirectGuestBadge,
  type TvGoldMemberCard,
  type TvRedMemberCard,
  type TrackedPagePath,
  type TrackEventInput,
  type TransportArrangementStatus,
  type VolunteerAnalyticsRow,
  TRACKED_PAGES,
  GUEST_SIGNUP_DEFAULT_INVITER,
  GUEST_SIGNUP_ZONE,
  SG_GUEST_SIGNUP_ZONE,
  MEMBER_RESERVE_DEFAULT_ZONE,
  MEMBER_SELF_NOTE,
  MEMBER_SOUL_NOTE,
} from '../src/types.ts';
import {
  KING_OF_GLORY_INVITE,
  VENUE_ADDRESS_LABEL,
  VENUE_FULL_LABEL,
  VENUE_NAV_LINKS,
  buildGuestConfirmationMessage,
  buildMemberFriendInviteMessage,
} from '../src/invite/kingOfGloryInvite.ts';
import {
  SINGAPORE_ARCADE_SETTINGS,
  buildSgGuestConfirmationMessage,
} from '../src/invite/singaporeInvite.ts';
import { RUN_EXPIRY_MS, isPlausibleScore, type RoundEndReason } from '../src/games/rules.ts';
import { formatBoardName } from '../src/games/boardName.ts';
import {
  computePasscodeDigest,
  hashPasscodeScrypt,
  isValidPasscodeFormat,
  normalizePasscode,
  verifyPasscodeScrypt,
  verifySgAdminPin,
  verifyTeamPin,
} from './auth.ts';
import {
  DEFAULT_REMINDER_TEMPLATE,
  buildPersonalPassUrl,
  buildPersonalWhatsAppUrl,
  buildReminderWhatsAppUrl,
  formatReadableEventDate,
  normalizePhoneForWhatsApp,
  sanitizeCsvCell,
} from './phone.ts';
import { parseMemberDirectoryCsv } from './memberDirectory.ts';
import type {
  PersistedAnalyticsEventRow,
  PersistedBoothWinnerRow,
  PersistedDeletedRecordBackupRow,
  PersistedEvangelismSignupRow,
  PersistedEvangelismSlotRow,
  PersistedFollowupActionLogRow,
  PersistedHomeChurchNewcomerRow,
  PersistedGameRunRow,
  PersistedLeadRow,
  PersistedMemberDirectoryRow,
  PersistedPageVisitRow,
  PersistedShanePlayerRow,
  PersistedShaneRunRow,
  PersistedSoulRegistrationRow,
  PersistedTeamUserRow,
  RemotePersistenceAdapter,
} from './postgres.ts';

const ACTIVE_GAMES: ActiveGameId[] = [
  'gift-breaker',
  'santa-dash',
  'present-drop',
  'gift-slash',
  'candy-match',
];
const DEFAULT_FOLLOWUP_HASH_CACHE = new Map<string, string>();
const LEGACY_GAMES: GameId[] = [
  'gift-tetris',
  'ice-hockey',
  'claw-machine',
  'gift-rush',
  'tap-duel',
  'starlight-drop',
];

export const DEFAULT_EVENT_SETTINGS: EventSettings = {
  churchName: 'CCC JB Bilingual',
  eventTitle: 'Jesus, the King of Glory · Christmas Celebration',
  eventSubtitle: 'You’re warmly invited to a Christmas Celebration evening with us.',
  eventDateIso: '2026-12-24T19:30',
  timezoneOffset: '+08:00',
  durationMinutes: 120,
  venueName: VENUE_FULL_LABEL,
  venueAddress: VENUE_ADDRESS_LABEL,
  mapsUrl: VENUE_NAV_LINKS.googleMaps,
  wazeUrl: VENUE_NAV_LINKS.waze,
  defaultCountryCode: '60',
  giftDescription: 'Christmas Blessing Gift',
  whatsappTemplate:
    'Hey {name}! 🎄 So fun playing the Christmas Arcade with you earlier ({volunteer} here!).\n\nHere is your personal invite to *{eventTitle}*:\n📅 {eventDate} (Please arrive by 7:15 PM)\n📍 {venueName}\n{venueAddress}\n\n🎟 Open your VIP Invitation & Menara Zurich route guide anytime: {inviteUrl}\n\nBring your loved ones along—we would love to host you! ✨',
  reminderTemplate: DEFAULT_REMINDER_TEMPLATE,
  campaignTargets: { ...DEFAULT_CAMPAIGN_TARGETS },
  crownTargetSouls: 500,
  crownCountArcadeLeads: true,
  churchZones: [...DEFAULT_CHURCH_ZONES],
};

interface RawLeadRow {
  id: number;
  client_request_id: string;
  visitor_id: string;
  redemption_code: string;
  claim_token: string;
  name: string;
  raw_phone: string;
  normalized_phone: string;
  game_played: GameId;
  score: number;
  target_score: number;
  volunteer_name: string;
  gift_claimed: number;
  whatsapp_sent: number;
  followup_status: FollowUpStatus;
  notes: string;
  notes_updated_at: string;
  created_at: string;
  attended?: number;
  attended_at?: string;
  needs_transport?: number;
  pickup_area?: string;
  is_church_member?: number;
  rsvp_status?: string;
  rsvp_confirmed_at?: string;
  assigned_to_member_id?: number | null;
  assigned_to_name?: string;
  followup_outcome?: string;
  card_wa_clicks?: number;
  card_wa_last_at?: string;
  card_wa_last_by?: string;
  wa_text_clicks?: number;
  wa_text_last_at?: string;
  wa_text_last_by?: string;
  notes_updated_by?: string;
  transport_pickup_time?: string;
  transport_driver?: string;
  transport_status?: string;
  member_count?: number;
  guest_category?: string;
  checked_in_by?: string;
}

interface LeadEventAggRow {
  lead_id: number;
  total_games: number;
  after_games: number;
  shares: number;
  downloads: number;
  calendar_adds: number;
  invite_views: number;
  maps_clicks: number;
  waze_clicks: number;
  last_active_at: string | null;
}

function formatVisitorTag(visitorId: string): string {
  const clean = (visitorId || '').replace(/[^a-zA-Z0-9]/g, '');
  if (!clean) return '#anon';
  return `#${clean.slice(-6).toLowerCase()}`;
}

export class ArcadeDatabase {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  private remote: RemotePersistenceAdapter | null = null;
  private syncChain: Promise<void> = Promise.resolve();
  private lastSyncError: string | null = null;
  private startupWarning: string | null = null;

  constructor(dbPath: string, options: { now?: () => number } = {}) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.now = options.now ?? Date.now;
    this.init();
  }

  setStartupWarning(warning: string | null): void {
    this.startupWarning = warning;
  }

  getStorageStatus(): StorageStatusInfo {
    if (this.remote) {
      return {
        engine: 'postgres',
        persistent: this.lastSyncError === null,
        warning: this.lastSyncError
          ? 'PostgreSQL write warning — check your Railway Postgres service health.'
          : null,
      };
    }

    if (this.startupWarning) {
      return {
        engine: 'sqlite',
        persistent: false,
        warning: this.startupWarning,
      };
    }

    const isCloudContainer = Boolean(
      process.env.RAILWAY_ENVIRONMENT ||
        process.env.RAILWAY_PROJECT_ID ||
        process.env.RAILWAY_SERVICE_ID ||
        process.env.NODE_ENV === 'production'
    );
    const hasMountedVolume = Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH);

    if (isCloudContainer && !hasMountedVolume) {
      return {
        engine: 'sqlite',
        persistent: false,
        warning:
          'DATABASE_URL is not linked to this web service yet — contacts are stored in temporary container SQLite and will reset on git push. In Railway, open your Web App service → Variables → + New Variable → Add Reference → select DATABASE_URL from Postgres.',
      };
    }

    return {
      engine: 'sqlite',
      persistent: true,
      warning: null,
    };
  }

  /**
   * Attaches a remote PostgreSQL adapter:
   * - If PostgreSQL already holds campaign data, hydrates local SQLite from PostgreSQL so every
   *   contact, remark, RSVP stage, game score, and setting survives container redeploys.
   * - If PostgreSQL is brand-new/empty, seeds it from the current SQLite state.
   */
  async attachRemoteAdapter(adapter: RemotePersistenceAdapter): Promise<{
    hydratedLeads: number;
    hydratedEvents: number;
    hydratedRuns: number;
    hydratedTeamUsers: number;
    hydratedBoothWinners: number;
    hydratedSoulRegistrations: number;
  }> {
    const snap = await adapter.loadSnapshot();
    const snapTeamUsers = snap.teamUsers ?? [];
    const snapBoothWinners = snap.boothWinners ?? [];
    const snapSoulRegistrations = snap.soulRegistrations ?? [];
    const snapMemberDirectory = snap.memberDirectory ?? [];
    const snapPageVisits = snap.pageVisits ?? [];
    const snapDeletedBackups = snap.deletedBackups ?? [];
    const snapEvangSlots = snap.evangelismSlots ?? [];
    const snapEvangSignups = snap.evangelismSignups ?? [];
    const snapHomeChurchNewcomers = snap.homeChurchNewcomers ?? [];
    const snapFollowupActionLogs = snap.followupActionLogs ?? [];
    const snapShanePlayers = snap.shanePlayers ?? [];
    const snapShaneRuns = snap.shaneRuns ?? [];
    const remoteHasData = Boolean(
      snap.settings ||
        snap.leads.length > 0 ||
        snap.events.length > 0 ||
        snap.runs.length > 0 ||
        snapTeamUsers.length > 0 ||
        snapBoothWinners.length > 0 ||
        snapSoulRegistrations.length > 0 ||
        snapMemberDirectory.length > 0 ||
        snapPageVisits.length > 0 ||
        snapDeletedBackups.length > 0 ||
        snapEvangSlots.length > 0 ||
        snapEvangSignups.length > 0 ||
        snapHomeChurchNewcomers.length > 0 ||
        snapFollowupActionLogs.length > 0 ||
        snapShanePlayers.length > 0 ||
        snapShaneRuns.length > 0
    );

    if (remoteHasData) {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        this.db.exec(`
          DELETE FROM game_runs;
          DELETE FROM analytics_events;
          DELETE FROM leads;
          DELETE FROM team_users;
          DELETE FROM booth_winners;
          DELETE FROM soul_registrations;
          DELETE FROM member_directory;
          DELETE FROM page_visits;
          DELETE FROM deleted_records_backup;
          DELETE FROM evangelism_signups;
          DELETE FROM evangelism_slots;
          DELETE FROM home_church_newcomers;
          DELETE FROM followup_action_logs;
          DELETE FROM shane_runs;
          DELETE FROM shane_players;
          DELETE FROM settings;
          DELETE FROM sqlite_sequence WHERE name IN ('leads', 'analytics_events', 'team_users', 'booth_winners', 'soul_registrations', 'page_visits', 'deleted_records_backup', 'evangelism_slots', 'evangelism_signups', 'home_church_newcomers', 'followup_action_logs', 'shane_players');
        `);

        if (snap.settings) {
          this.db
            .prepare('INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)')
            .run(snap.settings.json, snap.settings.updated_at);
        } else {
          this.db
            .prepare('INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)')
            .run(JSON.stringify(DEFAULT_EVENT_SETTINGS), new Date(this.now()).toISOString());
        }

        const insertLead = this.db.prepare(`
          INSERT INTO leads (
            id, client_request_id, visitor_id, redemption_code, claim_token,
            name, raw_phone, normalized_phone, game_played, score, target_score,
            volunteer_name, gift_claimed, whatsapp_sent, followup_status,
            notes, notes_updated_at, created_at, attended, attended_at,
            needs_transport, pickup_area, is_church_member, rsvp_status, rsvp_confirmed_at,
            assigned_to_member_id, assigned_to_name, followup_outcome,
            card_wa_clicks, card_wa_last_at, card_wa_last_by,
            wa_text_clicks, wa_text_last_at, wa_text_last_by, notes_updated_by,
            transport_pickup_time, transport_driver, transport_status, member_count, guest_category, checked_in_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of snap.leads) {
          insertLead.run(
            l.id,
            l.client_request_id,
            l.visitor_id,
            l.redemption_code,
            l.claim_token,
            l.name,
            l.raw_phone,
            l.normalized_phone,
            l.game_played,
            l.score,
            l.target_score,
            l.volunteer_name,
            l.gift_claimed ? 1 : 0,
            l.whatsapp_sent ? 1 : 0,
            l.followup_status || 'new',
            l.notes,
            l.notes_updated_at,
            l.created_at,
            l.attended ? 1 : 0,
            l.attended_at || '',
            l.needs_transport ? 1 : 0,
            l.pickup_area || '',
            l.is_church_member ? 1 : 0,
            l.rsvp_status || 'pending',
            l.rsvp_confirmed_at || '',
            l.assigned_to_member_id ?? null,
            l.assigned_to_name || '',
            l.followup_outcome || 'pending',
            l.card_wa_clicks ?? 0,
            l.card_wa_last_at || '',
            l.card_wa_last_by || '',
            l.wa_text_clicks ?? 0,
            l.wa_text_last_at || '',
            l.wa_text_last_by || '',
            l.notes_updated_by || '',
            l.transport_pickup_time || '',
            l.transport_driver || '',
            l.transport_status || 'pending',
            Math.max(1, Number(l.member_count ?? 1)),
            l.guest_category || '',
            l.checked_in_by || ''
          );
        }

        const insertEvent = this.db.prepare(`
          INSERT INTO analytics_events (
            id, visitor_id, lead_id, event_type, game_id,
            score, is_post_interaction, volunteer_name, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const ev of snap.events) {
          insertEvent.run(
            ev.id,
            ev.visitor_id,
            ev.lead_id,
            ev.event_type,
            ev.game_id,
            ev.score,
            ev.is_post_interaction ? 1 : 0,
            ev.volunteer_name,
            ev.created_at
          );
        }

        const insertRun = this.db.prepare(`
          INSERT INTO game_runs (
            id, visitor_id, lead_id, game_id, is_post_interaction,
            volunteer_name, status, score, end_reason, started_ms, finished_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const r of snap.runs) {
          insertRun.run(
            r.id,
            r.visitor_id,
            r.lead_id,
            r.game_id,
            r.is_post_interaction ? 1 : 0,
            r.volunteer_name,
            r.status,
            r.score,
            r.end_reason,
            r.started_ms,
            r.finished_ms
          );
        }

        const insertTeamUser = this.db.prepare(`
          INSERT INTO team_users (
            id, name, role, passcode_digest, passcode_hash,
            active, created_at, last_login_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const u of snapTeamUsers) {
          insertTeamUser.run(
            u.id,
            u.name,
            u.role === 'admin' ? 'admin' : 'member',
            u.passcode_digest,
            u.passcode_hash,
            u.active ? 1 : 0,
            u.created_at,
            u.last_login_at || ''
          );
        }

        const insertBoothWinner = this.db.prepare(`
          INSERT INTO booth_winners (
            id, client_request_id, voucher_code, member_name, member_phone,
            normalized_phone, friend_name, relationship, seats_reserved,
            friend_phone, game_played, score, token_handed_out,
            whatsapp_sent, friend_opened, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const bw of snapBoothWinners) {
          insertBoothWinner.run(
            bw.id,
            bw.client_request_id,
            bw.voucher_code,
            bw.member_name,
            bw.member_phone,
            bw.normalized_phone,
            bw.friend_name,
            bw.relationship || 'Friend',
            bw.seats_reserved || 1,
            bw.friend_phone || '',
            bw.game_played,
            bw.score || 0,
            bw.token_handed_out ? 1 : 0,
            bw.whatsapp_sent ? 1 : 0,
            bw.friend_opened ? 1 : 0,
            bw.notes || '',
            bw.created_at
          );
        }

        const insertSoulReg = this.db.prepare(`
          INSERT INTO soul_registrations (
            id, client_request_id, confirmation_code, person_type, member_name, member_phone,
            member_normalized_phone, church_zone, soul_name, member_count,
            soul_phone, soul_normalized_phone, address, needs_transport, pickup_area, attended,
            attended_at, rsvp_status, rsvp_confirmed_at, whatsapp_sent, notes, created_at,
            assigned_to_member_id, assigned_to_name, followup_outcome,
            card_wa_clicks, card_wa_last_at, card_wa_last_by,
            wa_text_clicks, wa_text_last_at, wa_text_last_by,
            notes_updated_at, notes_updated_by,
            transport_pickup_time, transport_driver, transport_status, guest_category, checked_in_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const sr of snapSoulRegistrations) {
          insertSoulReg.run(
            sr.id,
            sr.client_request_id,
            sr.confirmation_code,
            sr.person_type || '',
            sr.member_name,
            sr.member_phone,
            sr.member_normalized_phone,
            sr.church_zone,
            sr.soul_name,
            Math.max(1, sr.member_count || 1),
            sr.soul_phone,
            sr.soul_normalized_phone,
            sr.address || '',
            sr.needs_transport ? 1 : 0,
            sr.pickup_area || '',
            sr.attended ? 1 : 0,
            sr.attended_at || '',
            sr.rsvp_status || 'pending',
            sr.rsvp_confirmed_at || '',
            sr.whatsapp_sent ? 1 : 0,
            sr.notes || '',
            sr.created_at,
            sr.assigned_to_member_id ?? null,
            sr.assigned_to_name || '',
            sr.followup_outcome || 'pending',
            sr.card_wa_clicks ?? 0,
            sr.card_wa_last_at || '',
            sr.card_wa_last_by || '',
            sr.wa_text_clicks ?? 0,
            sr.wa_text_last_at || '',
            sr.wa_text_last_by || '',
            sr.notes_updated_at || '',
            sr.notes_updated_by || '',
            sr.transport_pickup_time || '',
            sr.transport_driver || '',
            sr.transport_status || 'pending',
            sr.guest_category || '',
            sr.checked_in_by || ''
          );
        }

        const insertDir = this.db.prepare(`
          INSERT INTO member_directory (normalized_phone, name, default_seats, shared, imported_at)
          VALUES (?, ?, ?, ?, ?)
        `);
        for (const md of snapMemberDirectory) {
          insertDir.run(
            md.normalized_phone,
            md.name,
            Math.max(1, Number(md.default_seats) || 1),
            md.shared ? 1 : 0,
            md.imported_at || ''
          );
        }

        const insertVisit = this.db.prepare(`
          INSERT INTO page_visits (id, page_path, visitor_id, created_at)
          VALUES (?, ?, ?, ?)
        `);
        for (const pv of snapPageVisits) {
          insertVisit.run(pv.id, pv.page_path, pv.visitor_id || '', pv.created_at || '');
        }

        const insertDeletedBackup = this.db.prepare(`
          INSERT INTO deleted_records_backup (
            id, source, original_id, person_type, code, soul_name, soul_phone,
            member_count, member_name, member_phone, church_zone, notes,
            raw_json, deleted_by, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const dbk of snapDeletedBackups) {
          insertDeletedBackup.run(
            dbk.id,
            dbk.source || 'register',
            dbk.original_id || 0,
            dbk.person_type || '',
            dbk.code || '',
            dbk.soul_name || '',
            dbk.soul_phone || '',
            Math.max(1, Number(dbk.member_count) || 1),
            dbk.member_name || '',
            dbk.member_phone || '',
            dbk.church_zone || '',
            dbk.notes || '',
            dbk.raw_json || '{}',
            dbk.deleted_by || '',
            dbk.deleted_at || ''
          );
        }

        const insertEvangSlot = this.db.prepare(`
          INSERT INTO evangelism_slots (
            id, day_date, day_label, location, time_label, leader_name,
            meeting_point, cards_planted, highlight_note,
            sort_order, is_active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const es of snapEvangSlots) {
          insertEvangSlot.run(
            es.id,
            es.day_date,
            es.day_label,
            es.location,
            es.time_label,
            es.leader_name,
            es.meeting_point || '',
            Math.max(0, Number(es.cards_planted ?? 0)),
            es.highlight_note || '',
            Number(es.sort_order) || 0,
            es.is_active ? 1 : 0,
            es.created_at || ''
          );
        }

        const insertEvangSignup = this.db.prepare(`
          INSERT INTO evangelism_signups (
            id, slot_id, volunteer_name, phone, normalized_phone,
            needs_transport, transport_mode, pickup_area, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const sg of snapEvangSignups) {
          insertEvangSignup.run(
            sg.id,
            sg.slot_id,
            sg.volunteer_name,
            sg.phone,
            sg.normalized_phone,
            sg.needs_transport ? 1 : 0,
            sg.transport_mode || (sg.needs_transport ? 'need_ride' : 'own'),
            sg.pickup_area || '',
            sg.notes || '',
            sg.created_at || ''
          );
        }

        const insertHcNewcomer = this.db.prepare(`
          INSERT INTO home_church_newcomers (
            id, group_slug, guest_name, phone, normalized_phone, invited_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        for (const hc of snapHomeChurchNewcomers) {
          insertHcNewcomer.run(
            hc.id,
            hc.group_slug || 'selesajaya',
            hc.guest_name,
            hc.phone,
            hc.normalized_phone,
            hc.invited_by,
            hc.created_at || ''
          );
        }

        const insertFollowupLog = this.db.prepare(`
          INSERT INTO followup_action_logs (
            id, actor_member_id, actor_name, record_source, record_id,
            guest_name, action_type, detail, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const fl of snapFollowupActionLogs) {
          insertFollowupLog.run(
            fl.id,
            fl.actor_member_id ?? null,
            fl.actor_name || '',
            fl.record_source || 'register',
            fl.record_id,
            fl.guest_name || '',
            fl.action_type || '',
            fl.detail || '',
            fl.created_at || ''
          );
        }

        const insertShanePlayer = this.db.prepare(`
          INSERT INTO shane_players (
            id, player_token, name, raw_phone, normalized_phone, notes, created_at, last_played_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const sp of snapShanePlayers) {
          insertShanePlayer.run(
            sp.id,
            sp.player_token,
            sp.name,
            sp.raw_phone,
            sp.normalized_phone,
            sp.notes || '',
            sp.created_at || '',
            sp.last_played_at || ''
          );
        }

        const insertShaneRun = this.db.prepare(`
          INSERT INTO shane_runs (
            id, player_id, game_id, status, score, end_reason, started_ms, finished_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const sr of snapShaneRuns) {
          insertShaneRun.run(
            sr.id,
            sr.player_id,
            sr.game_id,
            sr.status || 'started',
            sr.score ?? 0,
            sr.end_reason || '',
            sr.started_ms,
            sr.finished_ms ?? null
          );
        }

        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }

      // Re-verify any previously rejected runs (e.g. Gift Breaker / Candy Match high scores
      // caught by earlier tighter caps) now that score caps reflect multi-ball & combo scoring.
      this.reverifyPlausibleRejectedRuns();

      // If upgrading an existing Postgres DB that had no evangelism slots yet, seed defaults & sync up.
      // Also apply the idempotent Dec 14–18 confirmed schedule & team roster upgrade if still on v1 TBC placeholders.
      if (snapEvangSlots.length === 0) {
        this.seedDefaultEvangelismSlots();
      }
      const {
        changed: upgraded,
        deletedSlotIds,
        deletedSignupIds,
      } = this.upgradeEvangelismDec14To18Roster();
      if (deletedSlotIds.length > 0 && adapter.deleteEvangelismSlot) {
        for (const delId of deletedSlotIds) {
          await adapter.deleteEvangelismSlot(delId);
        }
      }
      if (deletedSignupIds.length > 0 && adapter.deleteEvangelismSignup) {
        for (const delId of deletedSignupIds) {
          await adapter.deleteEvangelismSignup(delId);
        }
      }
      if (snapEvangSlots.length === 0 || upgraded) {
        if (adapter.upsertEvangelismSlot) {
          const syncedSlots = this.db
            .prepare('SELECT * FROM evangelism_slots ORDER BY id ASC')
            .all() as unknown as PersistedEvangelismSlotRow[];
          for (const row of syncedSlots) {
            await adapter.upsertEvangelismSlot(row);
          }
        }
        if (adapter.upsertEvangelismSignup) {
          const syncedSignups = this.db
            .prepare('SELECT * FROM evangelism_signups ORDER BY id ASC')
            .all() as unknown as PersistedEvangelismSignupRow[];
          for (const row of syncedSignups) {
            await adapter.upsertEvangelismSignup(row);
          }
        }
      }

      // Ensure default follow-up team accounts exist on live Postgres DB too
      const newlySeededFollowups = this.ensureDefaultFollowupAccounts();
      if (typeof adapter.upsertTeamUser === 'function') {
        for (const fu of newlySeededFollowups) {
          await adapter.upsertTeamUser(fu);
        }
      }

      // Auto-assign any attended unassigned JB New Comers to Doro and persist to Postgres
      const doroBackfill = this.autoAssignAttendedNewcomersToDoro(false);
      if (typeof adapter.upsertSoulRegistration === 'function') {
        for (const sid of doroBackfill.soulIds) {
          const sr = this.db
            .prepare('SELECT * FROM soul_registrations WHERE id = ?')
            .get(sid) as unknown as PersistedSoulRegistrationRow | undefined;
          if (sr) await adapter.upsertSoulRegistration(sr);
        }
      }
      for (const lid of doroBackfill.leadIds) {
        const lr = this.db
          .prepare('SELECT * FROM leads WHERE id = ?')
          .get(lid) as unknown as PersistedLeadRow | undefined;
        if (lr) await adapter.upsertLead(lr);
      }
    } else {
      // Brand-new empty PostgreSQL database: push existing initial settings & any local rows
      const settingsRow = this.db
        .prepare('SELECT id, json, updated_at FROM settings WHERE id = 1')
        .get() as { id: number; json: string; updated_at: string } | undefined;
      if (settingsRow) {
        await adapter.upsertSettings(settingsRow);
      }
      const localLeads = this.db
        .prepare('SELECT * FROM leads ORDER BY id ASC')
        .all() as unknown as PersistedLeadRow[];
      for (const l of localLeads) {
        await adapter.upsertLead(l);
      }
      const localEvents = this.db
        .prepare('SELECT * FROM analytics_events ORDER BY id ASC')
        .all() as unknown as PersistedAnalyticsEventRow[];
      for (const ev of localEvents) {
        await adapter.upsertAnalyticsEvent(ev);
      }
      const localRuns = this.db
        .prepare('SELECT * FROM game_runs ORDER BY started_ms ASC')
        .all() as unknown as PersistedGameRunRow[];
      for (const r of localRuns) {
        await adapter.upsertGameRun(r);
      }
      const localTeamUsers = this.db
        .prepare('SELECT * FROM team_users ORDER BY id ASC')
        .all() as unknown as PersistedTeamUserRow[];
      for (const u of localTeamUsers) {
        await adapter.upsertTeamUser(u);
      }
      if (adapter.upsertBoothWinner) {
        const localBoothWinners = this.db
          .prepare('SELECT * FROM booth_winners ORDER BY id ASC')
          .all() as unknown as PersistedBoothWinnerRow[];
        for (const bw of localBoothWinners) {
          await adapter.upsertBoothWinner(bw);
        }
      }
      if (adapter.upsertSoulRegistration) {
        const localSoulRegs = this.db
          .prepare('SELECT * FROM soul_registrations ORDER BY id ASC')
          .all() as unknown as PersistedSoulRegistrationRow[];
        for (const sr of localSoulRegs) {
          await adapter.upsertSoulRegistration(sr);
        }
      }
      if (adapter.replaceMemberDirectory) {
        const localDir = this.db
          .prepare('SELECT * FROM member_directory ORDER BY normalized_phone ASC')
          .all() as unknown as PersistedMemberDirectoryRow[];
        if (localDir.length > 0) {
          await adapter.replaceMemberDirectory(localDir);
        }
      }
      if (adapter.upsertPageVisit) {
        const localVisits = this.db
          .prepare('SELECT * FROM page_visits ORDER BY id ASC')
          .all() as unknown as PersistedPageVisitRow[];
        for (const pv of localVisits) {
          await adapter.upsertPageVisit(pv);
        }
      }
      if (adapter.upsertDeletedRecordBackup) {
        const localBackups = this.db
          .prepare('SELECT * FROM deleted_records_backup ORDER BY id ASC')
          .all() as unknown as PersistedDeletedRecordBackupRow[];
        for (const dbk of localBackups) {
          await adapter.upsertDeletedRecordBackup(dbk);
        }
      }
      if (adapter.upsertEvangelismSlot) {
        const localEvangSlots = this.db
          .prepare('SELECT * FROM evangelism_slots ORDER BY id ASC')
          .all() as unknown as PersistedEvangelismSlotRow[];
        for (const es of localEvangSlots) {
          await adapter.upsertEvangelismSlot(es);
        }
      }
      if (adapter.upsertEvangelismSignup) {
        const localEvangSignups = this.db
          .prepare('SELECT * FROM evangelism_signups ORDER BY id ASC')
          .all() as unknown as PersistedEvangelismSignupRow[];
        for (const sg of localEvangSignups) {
          await adapter.upsertEvangelismSignup(sg);
        }
      }
      if (adapter.upsertHomeChurchNewcomer) {
        const localHcNewcomers = this.db
          .prepare('SELECT * FROM home_church_newcomers ORDER BY id ASC')
          .all() as unknown as PersistedHomeChurchNewcomerRow[];
        for (const hc of localHcNewcomers) {
          await adapter.upsertHomeChurchNewcomer(hc);
        }
      }
      if (adapter.upsertShanePlayer) {
        const localShanePlayers = this.db
          .prepare('SELECT * FROM shane_players ORDER BY id ASC')
          .all() as unknown as PersistedShanePlayerRow[];
        for (const sp of localShanePlayers) {
          await adapter.upsertShanePlayer(sp);
        }
      }
      if (adapter.upsertShaneRun) {
        const localShaneRuns = this.db
          .prepare('SELECT * FROM shane_runs ORDER BY started_ms ASC')
          .all() as unknown as PersistedShaneRunRow[];
        for (const sr of localShaneRuns) {
          await adapter.upsertShaneRun(sr);
        }
      }
    }

    this.remote = adapter;
    this.lastSyncError = null;
    this.startupWarning = null;
    return {
      hydratedLeads: snap.leads.length,
      hydratedEvents: snap.events.length,
      hydratedRuns: snap.runs.length,
      hydratedTeamUsers: snapTeamUsers.length,
      hydratedBoothWinners: snapBoothWinners.length,
      hydratedSoulRegistrations: snapSoulRegistrations.length,
    };
  }

  private enqueueRemote(task: (remote: RemotePersistenceAdapter) => Promise<void>): void {
    if (!this.remote) return;
    const remote = this.remote;
    this.syncChain = this.syncChain.then(async () => {
      try {
        await task(remote);
        this.lastSyncError = null;
      } catch {
        try {
          await task(remote);
          this.lastSyncError = null;
        } catch (retryErr) {
          const msg = retryErr instanceof Error ? retryErr.message : 'PostgreSQL sync error';
          this.lastSyncError = msg;
          console.error('[postgres-sync] Write-through failed:', msg);
        }
      }
    });
  }

  private syncEventById(eventId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM analytics_events WHERE id = ?')
      .get(eventId) as unknown as PersistedAnalyticsEventRow | undefined;
    if (row) {
      this.enqueueRemote((remote) => remote.upsertAnalyticsEvent(row));
    }
  }

  private syncLeadById(leadId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(leadId) as unknown as PersistedLeadRow | undefined;
    if (row) {
      this.enqueueRemote((remote) => remote.upsertLead(row));
    }
  }

  private syncRunById(runId: string): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM game_runs WHERE id = ?')
      .get(runId) as unknown as PersistedGameRunRow | undefined;
    if (row) {
      this.enqueueRemote((remote) => remote.upsertGameRun(row));
    }
  }

  private syncTeamUserById(userId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM team_users WHERE id = ?')
      .get(userId) as unknown as PersistedTeamUserRow | undefined;
    if (row) {
      this.enqueueRemote((remote) => remote.upsertTeamUser(row));
    }
  }

  private syncDeleteTeamUser(userId: number): void {
    if (!this.remote) return;
    this.enqueueRemote((remote) => remote.deleteTeamUser(userId));
  }

  private syncBoothWinnerById(winnerId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM booth_winners WHERE id = ?')
      .get(winnerId) as unknown as PersistedBoothWinnerRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertBoothWinner) {
          await remote.upsertBoothWinner(row);
        }
      });
    }
  }

  private syncSoulRegistrationById(regId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(regId) as unknown as PersistedSoulRegistrationRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertSoulRegistration) {
          await remote.upsertSoulRegistration(row);
        }
      });
    }
  }

  private syncDeleteSoulRegistration(regId: number): void {
    if (!this.remote) return;
    this.enqueueRemote(async (remote) => {
      if (remote.deleteSoulRegistration) {
        await remote.deleteSoulRegistration(regId);
      }
    });
  }

  private syncDeleteLead(leadId: number): void {
    if (!this.remote) return;
    this.enqueueRemote(async (remote) => {
      if (remote.deleteLead) {
        await remote.deleteLead(leadId);
      }
    });
  }

  private syncPageVisitById(visitId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM page_visits WHERE id = ?')
      .get(visitId) as unknown as PersistedPageVisitRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertPageVisit) {
          await remote.upsertPageVisit(row);
        }
      });
    }
  }

  private syncDeletedBackupById(backupId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM deleted_records_backup WHERE id = ?')
      .get(backupId) as unknown as PersistedDeletedRecordBackupRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertDeletedRecordBackup) {
          await remote.upsertDeletedRecordBackup(row);
        }
      });
    }
  }

  private syncEvangelismSlotById(slotId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM evangelism_slots WHERE id = ?')
      .get(slotId) as unknown as PersistedEvangelismSlotRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertEvangelismSlot) {
          await remote.upsertEvangelismSlot(row);
        }
      });
    }
  }

  private syncEvangelismSignupById(signupId: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM evangelism_signups WHERE id = ?')
      .get(signupId) as unknown as PersistedEvangelismSignupRow | undefined;
    if (row) {
      this.enqueueRemote(async (remote) => {
        if (remote.upsertEvangelismSignup) {
          await remote.upsertEvangelismSignup(row);
        }
      });
    }
  }

  async flushPersistence(): Promise<void> {
    await this.syncChain;
  }

  private init(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_request_id TEXT NOT NULL UNIQUE,
        visitor_id TEXT NOT NULL DEFAULT '',
        redemption_code TEXT NOT NULL UNIQUE,
        claim_token TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        raw_phone TEXT NOT NULL,
        normalized_phone TEXT NOT NULL,
        game_played TEXT NOT NULL,
        score INTEGER NOT NULL DEFAULT 0,
        target_score INTEGER NOT NULL DEFAULT 15,
        volunteer_name TEXT NOT NULL DEFAULT '',
        gift_claimed INTEGER NOT NULL DEFAULT 0,
        whatsapp_sent INTEGER NOT NULL DEFAULT 0,
        followup_status TEXT NOT NULL DEFAULT 'new',
        notes TEXT NOT NULL DEFAULT '',
        notes_updated_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        attended INTEGER NOT NULL DEFAULT 0,
        attended_at TEXT NOT NULL DEFAULT '',
        needs_transport INTEGER NOT NULL DEFAULT 0,
        pickup_area TEXT NOT NULL DEFAULT '',
        is_church_member INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_leads_volunteer ON leads(volunteer_name);

      CREATE TABLE IF NOT EXISTS analytics_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        visitor_id TEXT NOT NULL,
        lead_id INTEGER,
        event_type TEXT NOT NULL,
        game_id TEXT NOT NULL DEFAULT '',
        score INTEGER NOT NULL DEFAULT 0,
        is_post_interaction INTEGER NOT NULL DEFAULT 0,
        volunteer_name TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_events_type ON analytics_events(event_type);
      CREATE INDEX IF NOT EXISTS idx_events_lead_id ON analytics_events(lead_id);
      CREATE INDEX IF NOT EXISTS idx_events_visitor_id ON analytics_events(visitor_id);
      CREATE INDEX IF NOT EXISTS idx_events_created_at ON analytics_events(created_at DESC);

      -- One row per played round. Timing comes from the server clock, never the client.
      CREATE TABLE IF NOT EXISTS game_runs (
        id TEXT PRIMARY KEY,
        visitor_id TEXT NOT NULL,
        lead_id INTEGER,
        game_id TEXT NOT NULL,
        is_post_interaction INTEGER NOT NULL DEFAULT 0,
        volunteer_name TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'started',
        score INTEGER NOT NULL DEFAULT 0,
        end_reason TEXT NOT NULL DEFAULT '',
        started_ms INTEGER NOT NULL,
        finished_ms INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_runs_board ON game_runs(game_id, status, score DESC);
      CREATE INDEX IF NOT EXISTS idx_runs_visitor ON game_runs(visitor_id);
      CREATE INDEX IF NOT EXISTS idx_runs_lead ON game_runs(lead_id);

      CREATE TABLE IF NOT EXISTS team_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        passcode_digest TEXT NOT NULL UNIQUE,
        passcode_hash TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        last_login_at TEXT NOT NULL DEFAULT ''
      );

      CREATE INDEX IF NOT EXISTS idx_team_users_digest ON team_users(passcode_digest);

      CREATE TABLE IF NOT EXISTS booth_winners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_request_id TEXT NOT NULL UNIQUE,
        voucher_code TEXT NOT NULL UNIQUE,
        member_name TEXT NOT NULL,
        member_phone TEXT NOT NULL,
        normalized_phone TEXT NOT NULL,
        friend_name TEXT NOT NULL,
        relationship TEXT NOT NULL DEFAULT 'Friend',
        seats_reserved INTEGER NOT NULL DEFAULT 1,
        friend_phone TEXT NOT NULL DEFAULT '',
        game_played TEXT NOT NULL,
        score INTEGER NOT NULL DEFAULT 0,
        token_handed_out INTEGER NOT NULL DEFAULT 0,
        whatsapp_sent INTEGER NOT NULL DEFAULT 0,
        friend_opened INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_booth_winners_created_at ON booth_winners(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_booth_winners_voucher ON booth_winners(voucher_code);

      CREATE TABLE IF NOT EXISTS soul_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_request_id TEXT NOT NULL UNIQUE,
        confirmation_code TEXT NOT NULL UNIQUE,
        person_type TEXT NOT NULL DEFAULT '',
        member_name TEXT NOT NULL,
        member_phone TEXT NOT NULL,
        member_normalized_phone TEXT NOT NULL,
        church_zone TEXT NOT NULL,
        soul_name TEXT NOT NULL,
        member_count INTEGER NOT NULL DEFAULT 1,
        soul_phone TEXT NOT NULL,
        soul_normalized_phone TEXT NOT NULL,
        address TEXT NOT NULL DEFAULT '',
        needs_transport INTEGER NOT NULL DEFAULT 0,
        pickup_area TEXT NOT NULL DEFAULT '',
        attended INTEGER NOT NULL DEFAULT 0,
        attended_at TEXT NOT NULL DEFAULT '',
        whatsapp_sent INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_soul_registrations_created_at ON soul_registrations(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_soul_registrations_zone ON soul_registrations(church_zone);

      CREATE TABLE IF NOT EXISTS member_directory (
        normalized_phone TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        default_seats INTEGER NOT NULL DEFAULT 1,
        shared INTEGER NOT NULL DEFAULT 0,
        imported_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS page_visits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        page_path TEXT NOT NULL,
        visitor_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_page_visits_path ON page_visits(page_path);
      CREATE INDEX IF NOT EXISTS idx_page_visits_created_at ON page_visits(created_at DESC);

      CREATE TABLE IF NOT EXISTS deleted_records_backup (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        original_id INTEGER NOT NULL,
        person_type TEXT NOT NULL DEFAULT '',
        code TEXT NOT NULL DEFAULT '',
        soul_name TEXT NOT NULL DEFAULT '',
        soul_phone TEXT NOT NULL DEFAULT '',
        member_count INTEGER NOT NULL DEFAULT 1,
        member_name TEXT NOT NULL DEFAULT '',
        member_phone TEXT NOT NULL DEFAULT '',
        church_zone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        raw_json TEXT NOT NULL DEFAULT '{}',
        deleted_by TEXT NOT NULL DEFAULT '',
        deleted_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_deleted_backup_at ON deleted_records_backup(deleted_at DESC);

      CREATE TABLE IF NOT EXISTS evangelism_slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day_date TEXT NOT NULL,
        day_label TEXT NOT NULL,
        location TEXT NOT NULL,
        time_label TEXT NOT NULL,
        leader_name TEXT NOT NULL,
        meeting_point TEXT NOT NULL DEFAULT '',
        cards_planted INTEGER NOT NULL DEFAULT 0,
        highlight_note TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS evangelism_signups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slot_id INTEGER NOT NULL,
        volunteer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        normalized_phone TEXT NOT NULL,
        needs_transport INTEGER NOT NULL DEFAULT 0,
        transport_mode TEXT NOT NULL DEFAULT 'own',
        pickup_area TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE(slot_id, normalized_phone)
      );

      CREATE INDEX IF NOT EXISTS idx_evang_signups_slot ON evangelism_signups(slot_id);

      CREATE TABLE IF NOT EXISTS home_church_newcomers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_slug TEXT NOT NULL DEFAULT 'selesajaya',
        guest_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        normalized_phone TEXT NOT NULL,
        invited_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(group_slug, normalized_phone)
      );

      CREATE INDEX IF NOT EXISTS idx_hc_newcomers_slug ON home_church_newcomers(group_slug);

      CREATE TABLE IF NOT EXISTS followup_action_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_member_id INTEGER,
        actor_name TEXT NOT NULL DEFAULT '',
        record_source TEXT NOT NULL DEFAULT 'register',
        record_id INTEGER NOT NULL,
        guest_name TEXT NOT NULL DEFAULT '',
        action_type TEXT NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_followup_logs_created ON followup_action_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS shane_players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_token TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        raw_phone TEXT NOT NULL,
        normalized_phone TEXT NOT NULL UNIQUE,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        last_played_at TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS shane_runs (
        id TEXT PRIMARY KEY,
        player_id INTEGER NOT NULL,
        game_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'started',
        score INTEGER NOT NULL DEFAULT 0,
        end_reason TEXT NOT NULL DEFAULT '',
        started_ms INTEGER NOT NULL,
        finished_ms INTEGER,
        FOREIGN KEY (player_id) REFERENCES shane_players(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_shane_runs_game ON shane_runs(game_id, status, score DESC);
      CREATE INDEX IF NOT EXISTS idx_shane_runs_player ON shane_runs(player_id);
    `);

    const leadCols = this.db.prepare('PRAGMA table_info(leads)').all() as Array<{ name: string }>;
    if (!leadCols.some((c) => c.name === 'needs_transport')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN needs_transport INTEGER NOT NULL DEFAULT 0');
    }
    if (!leadCols.some((c) => c.name === 'pickup_area')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN pickup_area TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'is_church_member')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN is_church_member INTEGER NOT NULL DEFAULT 0');
    }
    if (!leadCols.some((c) => c.name === 'rsvp_status')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN rsvp_status TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!leadCols.some((c) => c.name === 'rsvp_confirmed_at')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN rsvp_confirmed_at TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'assigned_to_member_id')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN assigned_to_member_id INTEGER');
    }
    if (!leadCols.some((c) => c.name === 'assigned_to_name')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN assigned_to_name TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'followup_outcome')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN followup_outcome TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!leadCols.some((c) => c.name === 'card_wa_clicks')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN card_wa_clicks INTEGER NOT NULL DEFAULT 0');
    }
    if (!leadCols.some((c) => c.name === 'card_wa_last_at')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN card_wa_last_at TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'card_wa_last_by')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN card_wa_last_by TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'wa_text_clicks')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN wa_text_clicks INTEGER NOT NULL DEFAULT 0');
    }
    if (!leadCols.some((c) => c.name === 'wa_text_last_at')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN wa_text_last_at TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'wa_text_last_by')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN wa_text_last_by TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'notes_updated_by')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN notes_updated_by TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'transport_pickup_time')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN transport_pickup_time TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'transport_driver')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN transport_driver TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'transport_status')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN transport_status TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!leadCols.some((c) => c.name === 'guest_category')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN guest_category TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'checked_in_by')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN checked_in_by TEXT NOT NULL DEFAULT ''");
    }
    if (!leadCols.some((c) => c.name === 'member_count')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN member_count INTEGER NOT NULL DEFAULT 1');
    }

    const evangSlotCols = this.db.prepare('PRAGMA table_info(evangelism_slots)').all() as Array<{
      name: string;
    }>;
    if (!evangSlotCols.some((c) => c.name === 'meeting_point')) {
      this.db.exec("ALTER TABLE evangelism_slots ADD COLUMN meeting_point TEXT NOT NULL DEFAULT ''");
    }
    if (!evangSlotCols.some((c) => c.name === 'cards_planted')) {
      this.db.exec('ALTER TABLE evangelism_slots ADD COLUMN cards_planted INTEGER NOT NULL DEFAULT 0');
    }
    if (!evangSlotCols.some((c) => c.name === 'highlight_note')) {
      this.db.exec("ALTER TABLE evangelism_slots ADD COLUMN highlight_note TEXT NOT NULL DEFAULT ''");
    }

    const evangCols = this.db.prepare('PRAGMA table_info(evangelism_signups)').all() as Array<{
      name: string;
    }>;
    if (!evangCols.some((c) => c.name === 'needs_transport')) {
      this.db.exec('ALTER TABLE evangelism_signups ADD COLUMN needs_transport INTEGER NOT NULL DEFAULT 0');
    }
    if (!evangCols.some((c) => c.name === 'transport_mode')) {
      this.db.exec("ALTER TABLE evangelism_signups ADD COLUMN transport_mode TEXT NOT NULL DEFAULT 'own'");
    }
    if (!evangCols.some((c) => c.name === 'pickup_area')) {
      this.db.exec("ALTER TABLE evangelism_signups ADD COLUMN pickup_area TEXT NOT NULL DEFAULT ''");
    }

    this.seedDefaultEvangelismSlots();
    this.upgradeEvangelismDec14To18Roster();
    this.reverifyPlausibleRejectedRuns();

    const soulCols = this.db.prepare('PRAGMA table_info(soul_registrations)').all() as Array<{ name: string }>;
    if (!soulCols.some((c) => c.name === 'person_type')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN person_type TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'needs_transport')) {
      this.db.exec('ALTER TABLE soul_registrations ADD COLUMN needs_transport INTEGER NOT NULL DEFAULT 0');
    }
    if (!soulCols.some((c) => c.name === 'pickup_area')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN pickup_area TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'rsvp_status')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN rsvp_status TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!soulCols.some((c) => c.name === 'rsvp_confirmed_at')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN rsvp_confirmed_at TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'assigned_to_member_id')) {
      this.db.exec('ALTER TABLE soul_registrations ADD COLUMN assigned_to_member_id INTEGER');
    }
    if (!soulCols.some((c) => c.name === 'assigned_to_name')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN assigned_to_name TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'followup_outcome')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN followup_outcome TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!soulCols.some((c) => c.name === 'card_wa_clicks')) {
      this.db.exec('ALTER TABLE soul_registrations ADD COLUMN card_wa_clicks INTEGER NOT NULL DEFAULT 0');
    }
    if (!soulCols.some((c) => c.name === 'card_wa_last_at')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN card_wa_last_at TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'card_wa_last_by')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN card_wa_last_by TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'wa_text_clicks')) {
      this.db.exec('ALTER TABLE soul_registrations ADD COLUMN wa_text_clicks INTEGER NOT NULL DEFAULT 0');
    }
    if (!soulCols.some((c) => c.name === 'wa_text_last_at')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN wa_text_last_at TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'wa_text_last_by')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN wa_text_last_by TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'notes_updated_at')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN notes_updated_at TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'notes_updated_by')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN notes_updated_by TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'transport_pickup_time')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN transport_pickup_time TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'transport_driver')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN transport_driver TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'transport_status')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN transport_status TEXT NOT NULL DEFAULT 'pending'");
    }
    if (!soulCols.some((c) => c.name === 'guest_category')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN guest_category TEXT NOT NULL DEFAULT ''");
    }
    if (!soulCols.some((c) => c.name === 'checked_in_by')) {
      this.db.exec("ALTER TABLE soul_registrations ADD COLUMN checked_in_by TEXT NOT NULL DEFAULT ''");
    }

    this.ensureDefaultFollowupAccounts();

    const dirCols = this.db.prepare('PRAGMA table_info(member_directory)').all() as Array<{ name: string }>;
    if (!dirCols.some((c) => c.name === 'default_seats')) {
      this.db.exec('ALTER TABLE member_directory ADD COLUMN default_seats INTEGER NOT NULL DEFAULT 1');
    }

    // Safe backwards-compatible migrations for pre-existing leads tables
    const cols = this.db.prepare('PRAGMA table_info(leads)').all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'visitor_id')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN visitor_id TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.some((c) => c.name === 'followup_status')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN followup_status TEXT NOT NULL DEFAULT 'new'");
      this.db.exec(
        "UPDATE leads SET followup_status = 'contacted' WHERE whatsapp_sent = 1 AND followup_status = 'new'"
      );
    }
    if (!cols.some((c) => c.name === 'notes_updated_at')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN notes_updated_at TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.some((c) => c.name === 'attended')) {
      this.db.exec('ALTER TABLE leads ADD COLUMN attended INTEGER NOT NULL DEFAULT 0');
    }
    if (!cols.some((c) => c.name === 'attended_at')) {
      this.db.exec("ALTER TABLE leads ADD COLUMN attended_at TEXT NOT NULL DEFAULT ''");
    }

    const existing = this.db.prepare('SELECT json FROM settings WHERE id = 1').get() as
      | { json: string }
      | undefined;
    if (!existing) {
      this.db
        .prepare('INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)')
        .run(JSON.stringify(DEFAULT_EVENT_SETTINGS), new Date().toISOString());
    } else {
      try {
        const parsed = JSON.parse(existing.json) as Partial<EventSettings>;
        let changed = false;
        if (parsed.giftDescription === 'Christmas Blessing Gift Pack') {
          parsed.giftDescription = 'Christmas Blessing Gift';
          changed = true;
        }
        if (parsed.churchName === 'Hope Community') {
          parsed.churchName = 'CCC JB Bilingual';
          changed = true;
        }
        if (
          parsed.eventTitle === 'Christmas Night of Wonder' ||
          (parsed.eventSubtitle && /christmas\s+eve/i.test(parsed.eventSubtitle))
        ) {
          parsed.eventTitle = DEFAULT_EVENT_SETTINGS.eventTitle;
          parsed.eventSubtitle = DEFAULT_EVENT_SETTINGS.eventSubtitle;
          changed = true;
        }
        if (parsed.venueName === 'Starlight Atrium Hall, Level 3') {
          parsed.venueName = DEFAULT_EVENT_SETTINGS.venueName;
          parsed.venueAddress = DEFAULT_EVENT_SETTINGS.venueAddress;
          parsed.mapsUrl = DEFAULT_EVENT_SETTINGS.mapsUrl;
          parsed.wazeUrl = DEFAULT_EVENT_SETTINGS.wazeUrl;
          changed = true;
        }
        if (!parsed.campaignTargets) {
          parsed.campaignTargets = { ...DEFAULT_CAMPAIGN_TARGETS };
          changed = true;
        }
        if (changed) {
          this.db
            .prepare('UPDATE settings SET json = ?, updated_at = ? WHERE id = 1')
            .run(JSON.stringify({ ...DEFAULT_EVENT_SETTINGS, ...parsed }), new Date().toISOString());
        }
      } catch {
        // Leave corrupted row for getSettings() fallback
      }
    }

    this.autoAssignAttendedNewcomersToDoro(false);
  }

  getSettings(): EventSettings {
    const row = this.db.prepare('SELECT json FROM settings WHERE id = 1').get() as
      | { json: string }
      | undefined;
    if (!row) {
      return {
        ...DEFAULT_EVENT_SETTINGS,
        campaignTargets: { ...DEFAULT_CAMPAIGN_TARGETS },
        churchZones: [...DEFAULT_CHURCH_ZONES],
      };
    }
    try {
      const parsed = JSON.parse(row.json) as Partial<EventSettings>;
      if (parsed.eventSubtitle && /christmas\s+eve/i.test(parsed.eventSubtitle)) {
        parsed.eventSubtitle = parsed.eventSubtitle.replace(
          /christmas\s+eve/gi,
          'Christmas Celebration'
        );
      }
      const mergedTargets: CampaignTargets = {
        ...DEFAULT_CAMPAIGN_TARGETS,
        ...(parsed.campaignTargets ?? {}),
      };
      const mergedZones =
        Array.isArray(parsed.churchZones) && parsed.churchZones.length > 0
          ? parsed.churchZones
          : [...DEFAULT_CHURCH_ZONES];
      return {
        ...DEFAULT_EVENT_SETTINGS,
        ...parsed,
        campaignTargets: mergedTargets,
        crownTargetSouls:
          typeof parsed.crownTargetSouls === 'number' && parsed.crownTargetSouls >= 1
            ? Math.round(parsed.crownTargetSouls)
            : 500,
        crownCountArcadeLeads:
          typeof parsed.crownCountArcadeLeads === 'boolean' ? parsed.crownCountArcadeLeads : true,
        churchZones: mergedZones,
      };
    } catch {
      return {
        ...DEFAULT_EVENT_SETTINGS,
        campaignTargets: { ...DEFAULT_CAMPAIGN_TARGETS },
        churchZones: [...DEFAULT_CHURCH_ZONES],
      };
    }
  }

  updateSettings(nextSettings: EventSettings): EventSettings {
    const current = this.getSettings();
    const merged: EventSettings = {
      ...current,
      ...nextSettings,
      reminderTemplate: nextSettings.reminderTemplate ?? current.reminderTemplate ?? DEFAULT_REMINDER_TEMPLATE,
      campaignTargets: {
        ...DEFAULT_CAMPAIGN_TARGETS,
        ...(current.campaignTargets ?? {}),
        ...(nextSettings.campaignTargets ?? {}),
      },
      crownTargetSouls:
        typeof nextSettings.crownTargetSouls === 'number' && nextSettings.crownTargetSouls >= 1
          ? Math.round(nextSettings.crownTargetSouls)
          : current.crownTargetSouls ?? 500,
      crownCountArcadeLeads:
        typeof nextSettings.crownCountArcadeLeads === 'boolean'
          ? nextSettings.crownCountArcadeLeads
          : current.crownCountArcadeLeads ?? true,
      churchZones:
        Array.isArray(nextSettings.churchZones) && nextSettings.churchZones.length > 0
          ? nextSettings.churchZones.map((z) => z.trim()).filter(Boolean)
          : current.churchZones ?? [...DEFAULT_CHURCH_ZONES],
    };
    const updatedAt = new Date().toISOString();
    const json = JSON.stringify(merged);
    this.db
      .prepare('UPDATE settings SET json = ?, updated_at = ? WHERE id = 1')
      .run(json, updatedAt);
    this.enqueueRemote((remote) =>
      remote.upsertSettings({ id: 1, json, updated_at: updatedAt })
    );
    return this.getSettings();
  }

  private generateUniqueRedemptionCode(): string {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    for (let attempt = 0; attempt < 10; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) {
        suffix += alphabet[crypto.randomInt(0, alphabet.length)];
      }
      const candidate = `XMAS-${suffix}`;
      const clash = this.db
        .prepare('SELECT 1 FROM leads WHERE redemption_code = ?')
        .get(candidate);
      if (!clash) return candidate;
    }
    return `XMAS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  recordAnalyticsEvent(input: TrackEventInput): void {
    const cleanVisitorId = input.visitorId.trim().slice(0, 80);
    let resolvedLeadId: number | null = null;
    let resolvedVolunteer = (input.volunteerName || '').trim().slice(0, 40);

    if (input.claimToken) {
      const leadRow = this.db
        .prepare('SELECT id, volunteer_name FROM leads WHERE claim_token = ?')
        .get(input.claimToken.trim()) as { id: number; volunteer_name: string } | undefined;
      if (leadRow) {
        resolvedLeadId = leadRow.id;
        if (!resolvedVolunteer && leadRow.volunteer_name) {
          resolvedVolunteer = leadRow.volunteer_name;
        }
      }
    }

    if (resolvedLeadId === null && cleanVisitorId) {
      const byVisitor = this.db
        .prepare('SELECT id, volunteer_name FROM leads WHERE visitor_id = ? ORDER BY id DESC LIMIT 1')
        .get(cleanVisitorId) as { id: number; volunteer_name: string } | undefined;
      if (byVisitor) {
        resolvedLeadId = byVisitor.id;
        if (!resolvedVolunteer && byVisitor.volunteer_name) {
          resolvedVolunteer = byVisitor.volunteer_name;
        }
      }
    }

    const isPost = input.isPostInteraction ? 1 : 0;
    const scoreVal = typeof input.score === 'number' && Number.isFinite(input.score)
      ? Math.max(0, Math.min(9999, Math.round(input.score)))
      : 0;

    const info = this.db
      .prepare(
        `INSERT INTO analytics_events (
          visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanVisitorId || 'anon',
        resolvedLeadId,
        input.eventType,
        input.gameId || '',
        scoreVal,
        isPost,
        resolvedVolunteer,
        new Date().toISOString()
      );
    this.syncEventById(Number(info.lastInsertRowid));
  }

  createOrGetLead(params: {
    clientRequestId: string;
    visitorId?: string;
    name: string;
    rawPhone: string;
    normalizedPhone: string;
    gamePlayed: GameId;
    score: number;
    targetScore: number;
    volunteerName: string;
  }): PublicClaimResult {
    const existing = this.db
      .prepare('SELECT * FROM leads WHERE client_request_id = ?')
      .get(params.clientRequestId) as unknown as RawLeadRow | undefined;

    if (existing) {
      return this.toEnrichedPublicClaimResult(existing);
    }

    const redemptionCode = this.generateUniqueRedemptionCode();
    const claimToken = crypto.randomBytes(18).toString('base64url');
    const createdAt = new Date().toISOString();
    const cleanVisitorId = (params.visitorId || '').trim().slice(0, 80);

    this.db
      .prepare(
        `INSERT INTO leads (
          client_request_id, visitor_id, redemption_code, claim_token, name, raw_phone, normalized_phone,
          game_played, score, target_score, volunteer_name, gift_claimed, whatsapp_sent, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '', ?)`
      )
      .run(
        params.clientRequestId,
        cleanVisitorId,
        redemptionCode,
        claimToken,
        params.name.trim(),
        params.rawPhone.trim(),
        params.normalizedPhone,
        params.gamePlayed,
        Math.round(params.score),
        Math.round(params.targetScore),
        params.volunteerName.trim(),
        createdAt
      );

    const inserted = this.db
      .prepare('SELECT * FROM leads WHERE client_request_id = ?')
      .get(params.clientRequestId) as unknown as RawLeadRow;
    this.syncLeadById(inserted.id);

    // Retroactively link pre-registration street events and rounds from this phone's visitorId to this lead
    if (cleanVisitorId) {
      this.db
        .prepare('UPDATE analytics_events SET lead_id = ? WHERE visitor_id = ? AND lead_id IS NULL')
        .run(inserted.id, cleanVisitorId);
      this.db
        .prepare('UPDATE game_runs SET lead_id = ? WHERE visitor_id = ? AND lead_id IS NULL')
        .run(inserted.id, cleanVisitorId);
      this.enqueueRemote((remote) => remote.linkVisitorToLead(inserted.id, cleanVisitorId));
    }

    // Ensure at least one initial game_complete is recorded for this lead if client didn't emit one prior
    const priorGame = this.db
      .prepare("SELECT 1 FROM analytics_events WHERE lead_id = ? AND event_type = 'game_complete' LIMIT 1")
      .get(inserted.id);

    if (!priorGame) {
      const evInfo = this.db
        .prepare(
          `INSERT INTO analytics_events (
            visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
          ) VALUES (?, ?, 'game_complete', ?, ?, 0, ?, ?)`
        )
        .run(
          cleanVisitorId || `lead-${inserted.id}`,
          inserted.id,
          inserted.game_played,
          inserted.score,
          inserted.volunteer_name,
          createdAt
        );
      this.syncEventById(Number(evInfo.lastInsertRowid));
    }

    const regInfo = this.db
      .prepare(
        `INSERT INTO analytics_events (
          visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
        ) VALUES (?, ?, 'lead_registered', ?, ?, 0, ?, ?)`
      )
      .run(
        cleanVisitorId || `lead-${inserted.id}`,
        inserted.id,
        inserted.game_played,
        inserted.score,
        inserted.volunteer_name,
        createdAt
      );
    this.syncEventById(Number(regInfo.lastInsertRowid));

    return this.toEnrichedPublicClaimResult(inserted);
  }

  getPassByClaimToken(claimToken: string): PublicClaimResult | null {
    const row = this.db
      .prepare('SELECT * FROM leads WHERE claim_token = ?')
      .get(claimToken.trim()) as unknown as RawLeadRow | undefined;
    if (!row) return null;
    return this.toEnrichedPublicClaimResult(row);
  }

  markGiftClaimedByToken(claimToken: string): PublicClaimResult | null {
    const existing = this.db
      .prepare('SELECT * FROM leads WHERE claim_token = ?')
      .get(claimToken) as unknown as RawLeadRow | undefined;

    if (!existing) return null;

    this.db.prepare('UPDATE leads SET gift_claimed = 1 WHERE id = ?').run(existing.id);
    this.syncLeadById(existing.id);

    if (!existing.gift_claimed) {
      const giftInfo = this.db
        .prepare(
          `INSERT INTO analytics_events (
            visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
          ) VALUES (?, ?, 'gift_claimed', ?, ?, 0, ?, ?)`
        )
        .run(
          existing.visitor_id || `lead-${existing.id}`,
          existing.id,
          existing.game_played,
          existing.score,
          existing.volunteer_name,
          new Date(this.now()).toISOString()
        );
      this.syncEventById(Number(giftInfo.lastInsertRowid));
    }

    const updated = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(existing.id) as unknown as RawLeadRow;
    return this.toEnrichedPublicClaimResult(updated);
  }

  private getLeadAggregatesMap(): Map<number, LeadEventAggRow> {
    const rows = this.db
      .prepare(
        `SELECT
          lead_id,
          SUM(CASE WHEN event_type = 'game_complete' THEN 1 ELSE 0 END) AS total_games,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS after_games,
          SUM(CASE WHEN event_type = 'invite_share_whatsapp' THEN 1 ELSE 0 END) AS shares,
          SUM(CASE WHEN event_type = 'ticket_download' THEN 1 ELSE 0 END) AS downloads,
          SUM(CASE WHEN event_type IN ('calendar_google', 'calendar_ics') THEN 1 ELSE 0 END) AS calendar_adds,
          SUM(CASE WHEN event_type = 'e_invite_view' THEN 1 ELSE 0 END) AS invite_views,
          SUM(CASE WHEN event_type = 'maps_click' THEN 1 ELSE 0 END) AS maps_clicks,
          SUM(CASE WHEN event_type = 'waze_click' THEN 1 ELSE 0 END) AS waze_clicks,
          MAX(created_at) AS last_active_at
        FROM analytics_events
        WHERE lead_id IS NOT NULL
        GROUP BY lead_id`
      )
      .all() as unknown as LeadEventAggRow[];

    const map = new Map<number, LeadEventAggRow>();
    for (const r of rows) {
      map.set(r.lead_id, r);
    }
    return map;
  }

  listTeamLeads(publicBaseUrl: string): {
    leads: TeamLeadRecord[];
    stats: TeamDashboardStats;
  } {
    const settings = this.getSettings();
    const rows = this.db
      .prepare('SELECT * FROM leads ORDER BY id DESC LIMIT 1000')
      .all() as unknown as RawLeadRow[];
    const aggMap = this.getLeadAggregatesMap();

    const byVolunteer: Record<string, number> = {};
    let giftsClaimed = 0;
    let whatsappSentCount = 0;
    let withRemarksCount = 0;
    let confirmedRsvpCount = 0;
    let repliedCount = 0;
    let hotLeadsCount = 0;

    const leads: TeamLeadRecord[] = rows.map((row) => {
      const volKey = row.volunteer_name || 'Unassigned';
      byVolunteer[volKey] = (byVolunteer[volKey] || 0) + 1;
      if (row.gift_claimed) giftsClaimed += 1;
      if (row.whatsapp_sent) whatsappSentCount += 1;
      if (row.notes && row.notes.trim().length > 0) withRemarksCount += 1;
      const status: FollowUpStatus = row.followup_status || (row.whatsapp_sent ? 'contacted' : 'new');
      if (status === 'confirmed') confirmedRsvpCount += 1;
      if (status === 'replied' || status === 'confirmed') repliedCount += 1;

      const agg = aggMap.get(row.id);
      const afterGames = agg?.after_games ?? 0;
      const shares = agg?.shares ?? 0;
      const calendarAdds = agg?.calendar_adds ?? 0;
      const googleMapsClicks = agg?.maps_clicks ?? 0;
      const wazeClicks = agg?.waze_clicks ?? 0;
      const directionsClicks = googleMapsClicks + wazeClicks;
      if (calendarAdds > 0 || shares > 0 || afterGames >= 2) {
        hotLeadsCount += 1;
      }

      const isSgLead = /^singapore\b/i.test((row.volunteer_name || '').trim());
      const waBaseUrl = isSgLead
        ? `${publicBaseUrl.replace(/\/+$/, '')}/sggame`
        : publicBaseUrl;
      const waParams = {
        normalizedPhone: row.normalized_phone,
        guestName: row.name,
        volunteerName: row.volunteer_name,
        claimToken: row.claim_token,
        settings: isSgLead ? SINGAPORE_ARCADE_SETTINGS : settings,
        publicBaseUrl: waBaseUrl,
      };

      return {
        id: row.id,
        redemptionCode: row.redemption_code,
        name: row.name,
        rawPhone: row.raw_phone,
        normalizedPhone: row.normalized_phone,
        whatsappUrl: buildPersonalWhatsAppUrl(waParams),
        reminderWhatsappUrl: buildReminderWhatsAppUrl(waParams),
        personalInviteUrl: buildPersonalPassUrl(waBaseUrl, row.claim_token),
        gamePlayed: row.game_played,
        score: row.score,
        targetScore: row.target_score,
        volunteerName: row.volunteer_name,
        giftClaimed: Boolean(row.gift_claimed),
        whatsappSent: Boolean(row.whatsapp_sent),
        followUpStatus: status,
        notes: row.notes,
        notesUpdatedAt: row.notes_updated_at || '',
        createdAt: row.created_at,
        attended: Boolean(row.attended),
        attendedAt: row.attended_at || '',
        totalGamesPlayed: Math.max(1, agg?.total_games ?? 1),
        gamesAfterInteraction: afterGames,
        inviteShares: shares,
        ticketDownloads: agg?.downloads ?? 0,
        calendarAdds,
        eInviteViews: agg?.invite_views ?? 0,
        directionsClicks,
        googleMapsClicks,
        wazeClicks,
        lastActiveAt: agg?.last_active_at || row.created_at,
      };
    });

    return {
      leads,
      stats: {
        totalLeads: rows.length,
        giftsClaimed,
        whatsappSentCount,
        withRemarksCount,
        confirmedRsvpCount,
        repliedCount,
        hotLeadsCount,
        byVolunteer,
      },
    };
  }

  updateLeadStatus(
    id: number,
    patch: LeadPatchInput,
    publicBaseUrl: string
  ): TeamLeadRecord | null {
    const existing = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(id) as unknown as RawLeadRow | undefined;
    if (!existing) return null;

    const currentStatus: FollowUpStatus =
      existing.followup_status || (existing.whatsapp_sent ? 'contacted' : 'new');

    const nextGift =
      patch.giftClaimed !== undefined ? (patch.giftClaimed ? 1 : 0) : existing.gift_claimed;

    let nextWa =
      patch.whatsappSent !== undefined ? (patch.whatsappSent ? 1 : 0) : existing.whatsapp_sent;
    let nextStatus: FollowUpStatus = currentStatus;

    if (patch.followUpStatus !== undefined) {
      nextStatus = patch.followUpStatus;
      if (
        patch.whatsappSent === undefined &&
        (nextStatus === 'contacted' || nextStatus === 'replied' || nextStatus === 'confirmed') &&
        !existing.whatsapp_sent
      ) {
        nextWa = 1;
      }
      if (patch.whatsappSent === undefined && nextStatus === 'new') {
        nextWa = 0;
      }
    } else if (patch.whatsappSent === true && currentStatus === 'new') {
      nextStatus = 'contacted';
    } else if (patch.whatsappSent === false && currentStatus === 'contacted') {
      nextStatus = 'new';
    }

    const nextNotes =
      patch.notes !== undefined ? patch.notes.trim().slice(0, 1000) : existing.notes;
    const nextNotesUpdatedAt =
      patch.notes !== undefined && nextNotes !== existing.notes
        ? nextNotes
          ? new Date(this.now()).toISOString()
          : ''
        : existing.notes_updated_at || '';
    const nextVolunteer =
      patch.volunteerName !== undefined
        ? patch.volunteerName.trim().slice(0, 40)
        : existing.volunteer_name;
    const nextAttended =
      patch.attended !== undefined ? (patch.attended ? 1 : 0) : (existing.attended ?? 0);
    const nextAttendedAt =
      patch.attended !== undefined
        ? patch.attended
          ? existing.attended_at || new Date(this.now()).toISOString()
          : ''
        : existing.attended_at || '';
    const nextNeedsTransport =
      patch.needsTransport !== undefined
        ? patch.needsTransport
          ? 1
          : 0
        : (existing.needs_transport ?? 0);
    const nextPickupArea =
      patch.needsTransport === false
        ? ''
        : patch.pickupArea !== undefined
          ? patch.pickupArea.trim().slice(0, 200)
          : (existing.pickup_area ?? '');
    const nextIsChurchMember =
      patch.isChurchMember !== undefined
        ? patch.isChurchMember
          ? 1
          : 0
        : (existing.is_church_member ?? 0);

    this.db
      .prepare(
        `UPDATE leads
         SET gift_claimed = ?,
             whatsapp_sent = ?,
             followup_status = ?,
             notes = ?,
             notes_updated_at = ?,
             volunteer_name = ?,
             attended = ?,
             attended_at = ?,
             needs_transport = ?,
             pickup_area = ?,
             is_church_member = ?
         WHERE id = ?`
      )
      .run(
        nextGift,
        nextWa,
        nextStatus,
        nextNotes,
        nextNotesUpdatedAt,
        nextVolunteer,
        nextAttended,
        nextAttendedAt,
        nextNeedsTransport,
        nextPickupArea,
        nextIsChurchMember,
        id
      );
    this.syncLeadById(id);
    if (nextAttended === 1) {
      this.autoAssignAttendedNewcomerRecord('arcade', id);
    }

    // Log gift handoff when newly marked claimed from /team
    if (nextGift === 1 && !existing.gift_claimed) {
      const giftInfo = this.db
        .prepare(
          `INSERT INTO analytics_events (
            visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
          ) VALUES (?, ?, 'gift_claimed', ?, ?, 0, ?, ?)`
        )
        .run(
          existing.visitor_id || `lead-${existing.id}`,
          existing.id,
          existing.game_played,
          existing.score,
          nextVolunteer,
          new Date(this.now()).toISOString()
        );
      this.syncEventById(Number(giftInfo.lastInsertRowid));
    }

    // Log team WhatsApp follow-up action when newly marked sent
    if (nextWa === 1 && !existing.whatsapp_sent) {
      const waInfo = this.db
        .prepare(
          `INSERT INTO analytics_events (
            visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
          ) VALUES (?, ?, 'team_whatsapp_followup', '', 0, 1, ?, ?)`
        )
        .run(
          existing.visitor_id || `lead-${existing.id}`,
          existing.id,
          nextVolunteer,
          new Date(this.now()).toISOString()
        );
      this.syncEventById(Number(waInfo.lastInsertRowid));
    }

    const { leads } = this.listTeamLeads(publicBaseUrl);
    return leads.find((l) => l.id === id) || null;
  }

  getMasterAnalytics(): MasterAnalyticsResponse {
    const settings = this.getSettings();
    const targets: CampaignTargets = settings.campaignTargets ?? { ...DEFAULT_CAMPAIGN_TARGETS };

    const eventSums = this.db
      .prepare(
        `SELECT
          SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS total_views,
          SUM(CASE WHEN event_type = 'page_view' AND volunteer_name != '' THEN 1 ELSE 0 END) AS qr_views,
          SUM(CASE WHEN event_type = 'page_view' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS return_views,
          SUM(CASE WHEN event_type = 'game_start' THEN 1 ELSE 0 END) AS games_started,
          SUM(CASE WHEN event_type = 'game_complete' THEN 1 ELSE 0 END) AS games_played,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 0 THEN 1 ELSE 0 END) AS games_during,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS games_after,
          SUM(CASE WHEN event_type = 'e_invite_view' THEN 1 ELSE 0 END) AS invite_views,
          SUM(CASE WHEN event_type = 'e_invite_view' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS repeat_invite_views,
          SUM(CASE WHEN event_type = 'ticket_download' THEN 1 ELSE 0 END) AS ticket_downloads,
          SUM(CASE WHEN event_type = 'invite_share_whatsapp' THEN 1 ELSE 0 END) AS invite_shares,
          SUM(CASE WHEN event_type = 'calendar_google' THEN 1 ELSE 0 END) AS cal_google,
          SUM(CASE WHEN event_type = 'calendar_ics' THEN 1 ELSE 0 END) AS cal_ics,
          SUM(CASE WHEN event_type = 'maps_click' THEN 1 ELSE 0 END) AS maps_clicks,
          SUM(CASE WHEN event_type = 'waze_click' THEN 1 ELSE 0 END) AS waze_clicks,
          SUM(CASE WHEN event_type = 'team_whatsapp_followup' THEN 1 ELSE 0 END) AS team_wa_clicks
        FROM analytics_events`
      )
      .get() as Record<string, number | null>;

    const uniqueVisitorsRow = this.db
      .prepare(
        `SELECT COUNT(DISTINCT vid) AS cnt FROM (
          SELECT visitor_id AS vid FROM analytics_events WHERE visitor_id != ''
          UNION
          SELECT CASE WHEN visitor_id != '' THEN visitor_id ELSE ('lead-' || id) END AS vid FROM leads
        )`
      )
      .get() as { cnt: number };

    const uniqueAfterRow = this.db
      .prepare(
        `SELECT COUNT(DISTINCT COALESCE(CAST(lead_id AS TEXT), visitor_id)) AS cnt
         FROM analytics_events
         WHERE event_type = 'game_complete' AND is_post_interaction = 1`
      )
      .get() as { cnt: number };

    const leadCounts = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total_leads,
          SUM(CASE WHEN gift_claimed = 1 THEN 1 ELSE 0 END) AS gifts_claimed,
          SUM(CASE WHEN whatsapp_sent = 1 THEN 1 ELSE 0 END) AS wa_sent,
          SUM(CASE WHEN followup_status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_rsvps,
          SUM(CASE WHEN followup_status IN ('replied', 'confirmed') THEN 1 ELSE 0 END) AS replied_contacts,
          SUM(CASE WHEN TRIM(notes) != '' THEN 1 ELSE 0 END) AS with_remarks
        FROM leads`
      )
      .get() as {
      total_leads: number;
      gifts_claimed: number | null;
      wa_sent: number | null;
      confirmed_rsvps: number | null;
      replied_contacts: number | null;
      with_remarks: number | null;
    };

    const totalLeads = leadCounts.total_leads || 0;
    const uniqueVisitors = Math.max(uniqueVisitorsRow.cnt || 0, totalLeads);
    const totalGamesPlayed = eventSums.games_played || 0;
    const totalPageViews = Math.max(eventSums.total_views || 0, totalLeads);

    const visitorToLeadRatePct =
      uniqueVisitors > 0 ? Math.min(100, Math.round((totalLeads / uniqueVisitors) * 1000) / 10) : 0;

    const avgGamesPerLead =
      totalLeads > 0 ? Math.round((totalGamesPlayed / totalLeads) * 10) / 10 : 0;

    // Breakdown by Mini-Game
    const rawGameRows = this.db
      .prepare(
        `SELECT
          game_id,
          SUM(CASE WHEN event_type = 'game_start' THEN 1 ELSE 0 END) AS starts,
          SUM(CASE WHEN event_type = 'game_complete' THEN 1 ELSE 0 END) AS completions,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 0 THEN 1 ELSE 0 END) AS during_cnt,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS after_cnt,
          AVG(CASE WHEN event_type = 'game_complete' THEN score ELSE NULL END) AS avg_score,
          MAX(CASE WHEN event_type = 'game_complete' THEN score ELSE 0 END) AS high_score
        FROM analytics_events
        WHERE game_id != ''
        GROUP BY game_id`
      )
      .all() as Array<{
      game_id: GameId;
      starts: number;
      completions: number;
      during_cnt: number;
      after_cnt: number;
      avg_score: number | null;
      high_score: number | null;
    }>;

    const byGameMap = new Map(rawGameRows.map((r) => [r.game_id, r]));
    const orderedGameIds: GameId[] = [
      ...ACTIVE_GAMES,
      ...LEGACY_GAMES.filter((gid) => {
        const row = byGameMap.get(gid);
        return Boolean(row && (row.starts > 0 || row.completions > 0));
      }),
    ];
    const byGame: GameAnalyticsRow[] = orderedGameIds.map((gid) => {
      const r = byGameMap.get(gid);
      const completions = r?.completions ?? 0;
      const starts = Math.max(r?.starts ?? 0, completions);
      return {
        gameId: gid,
        starts,
        completions,
        duringInteraction: r?.during_cnt ?? 0,
        afterInteraction: r?.after_cnt ?? 0,
        avgScore: r?.avg_score ? Math.round(r.avg_score * 10) / 10 : 0,
        highScore: r?.high_score ?? 0,
      };
    });

    // Breakdown by Volunteer / QR Board
    const volunteerEventRows = this.db
      .prepare(
        `SELECT
          CASE WHEN volunteer_name = '' THEN 'General / Direct' ELSE volunteer_name END AS vol,
          SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS views,
          COUNT(DISTINCT visitor_id) AS uniq_vis,
          SUM(CASE WHEN event_type = 'game_complete' THEN 1 ELSE 0 END) AS games_played,
          SUM(CASE WHEN event_type = 'game_complete' AND is_post_interaction = 1 THEN 1 ELSE 0 END) AS games_after,
          SUM(CASE WHEN event_type = 'invite_share_whatsapp' THEN 1 ELSE 0 END) AS shares
        FROM analytics_events
        GROUP BY vol`
      )
      .all() as Array<{
      vol: string;
      views: number;
      uniq_vis: number;
      games_played: number;
      games_after: number;
      shares: number;
    }>;

    const volunteerLeadRows = this.db
      .prepare(
        `SELECT
          CASE WHEN volunteer_name = '' THEN 'General / Direct' ELSE volunteer_name END AS vol,
          COUNT(*) AS leads_cnt,
          SUM(CASE WHEN gift_claimed = 1 THEN 1 ELSE 0 END) AS gifts_cnt,
          SUM(CASE WHEN whatsapp_sent = 1 THEN 1 ELSE 0 END) AS wa_cnt,
          SUM(CASE WHEN followup_status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_cnt,
          SUM(CASE WHEN TRIM(notes) != '' THEN 1 ELSE 0 END) AS remarks_cnt
        FROM leads
        GROUP BY vol`
      )
      .all() as Array<{
      vol: string;
      leads_cnt: number;
      gifts_cnt: number | null;
      wa_cnt: number | null;
      confirmed_cnt: number | null;
      remarks_cnt: number | null;
    }>;

    const allVolNames = new Set<string>([
      ...volunteerEventRows.map((r) => r.vol),
      ...volunteerLeadRows.map((r) => r.vol),
    ]);
    const evByVol = new Map(volunteerEventRows.map((r) => [r.vol, r]));
    const ldByVol = new Map(volunteerLeadRows.map((r) => [r.vol, r]));

    const byVolunteer: VolunteerAnalyticsRow[] = Array.from(allVolNames)
      .map((vol) => {
        const ev = evByVol.get(vol);
        const ld = ldByVol.get(vol);
        const leadsCnt = ld?.leads_cnt ?? 0;
        return {
          volunteerName: vol,
          views: Math.max(ev?.views ?? 0, leadsCnt),
          uniqueVisitors: Math.max(ev?.uniq_vis ?? 0, leadsCnt),
          gamesPlayed: ev?.games_played ?? 0,
          gamesAfterInteraction: ev?.games_after ?? 0,
          leadsCount: leadsCnt,
          giftsClaimed: ld?.gifts_cnt ?? 0,
          sharedInvites: ev?.shares ?? 0,
          whatsappFollowedUp: ld?.wa_cnt ?? 0,
          confirmedRsvps: ld?.confirmed_cnt ?? 0,
          withRemarks: ld?.remarks_cnt ?? 0,
        };
      })
      .sort((a, b) => b.leadsCount - a.leadsCount || b.views - a.views);

    // Recent Activity Stream (latest 30 events with resolved guest identity)
    const rawRecent = this.db
      .prepare(
        `SELECT
          e.id,
          e.event_type,
          e.visitor_id,
          e.volunteer_name,
          e.game_id,
          e.score,
          e.is_post_interaction,
          e.created_at,
          l.id AS resolved_lead_id,
          l.name AS guest_name,
          l.normalized_phone AS guest_phone,
          l.redemption_code AS redemption_code
        FROM analytics_events e
        LEFT JOIN leads l ON l.id = COALESCE(
          e.lead_id,
          (SELECT l2.id FROM leads l2 WHERE l2.visitor_id != '' AND l2.visitor_id = e.visitor_id ORDER BY l2.id DESC LIMIT 1)
        )
        ORDER BY e.id DESC
        LIMIT 30`
      )
      .all() as Array<{
      id: number;
      event_type: AnalyticsEventType;
      visitor_id: string;
      volunteer_name: string;
      game_id: string;
      score: number;
      is_post_interaction: number;
      created_at: string;
      resolved_lead_id: number | null;
      guest_name: string | null;
      guest_phone: string | null;
      redemption_code: string | null;
    }>;

    const recentActivity: RecentActivityItem[] = rawRecent.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      leadId: r.resolved_lead_id ?? null,
      guestName: r.guest_name,
      guestPhone: r.guest_phone,
      redemptionCode: r.redemption_code,
      visitorTag: formatVisitorTag(r.visitor_id),
      volunteerName: r.volunteer_name,
      gameId: r.game_id,
      score: r.score,
      isPostInteraction: Boolean(r.is_post_interaction),
      createdAt: r.created_at,
    }));

    const googleMapsClicks = eventSums.maps_clicks || 0;
    const wazeClicks = eventSums.waze_clicks || 0;

    return {
      overview: {
        totalPageViews,
        uniqueVisitors,
        qrScanViews: eventSums.qr_views || 0,
        returnViewsAfterInteraction: eventSums.return_views || 0,
        totalGamesStarted: Math.max(eventSums.games_started || 0, totalGamesPlayed),
        totalGamesPlayed,
        gamesDuringInteraction: eventSums.games_during || 0,
        gamesAfterInteraction: eventSums.games_after || 0,
        uniquePlayersAfterInteraction: uniqueAfterRow.cnt || 0,
        avgGamesPerLead,
        totalLeads,
        visitorToLeadRatePct,
        giftsClaimed: leadCounts.gifts_claimed || 0,
        eInviteViews: eventSums.invite_views || 0,
        repeatEInviteViews: eventSums.repeat_invite_views || 0,
        eTicketDownloads: eventSums.ticket_downloads || 0,
        invitationsShared: eventSums.invite_shares || 0,
        googleCalendarAdds: eventSums.cal_google || 0,
        icsCalendarDownloads: eventSums.cal_ics || 0,
        mapsDirectionsClicks: googleMapsClicks + wazeClicks,
        googleMapsClicks,
        wazeClicks,
        teamWhatsappFollowupsSent: leadCounts.wa_sent || 0,
        teamWhatsappClicksTotal: eventSums.team_wa_clicks || 0,
        confirmedRsvps: leadCounts.confirmed_rsvps || 0,
        repliedContacts: leadCounts.replied_contacts || 0,
        contactsWithRemarks: leadCounts.with_remarks || 0,
      },
      targets,
      storage: this.getStorageStatus(),
      byGame,
      byVolunteer,
      recentActivity,
    };
  }

  listActivityLogs(options: {
    category?: ActivityLogCategory;
    gameId?: string;
    leadId?: number;
    volunteer?: string;
    search?: string;
    limit?: number;
  } = {}): ActivityLogResponse {
    const category: ActivityLogCategory = options.category ?? 'all';
    const limit = Math.max(1, Math.min(500, Math.round(options.limit ?? 250)));

    const whereClauses: string[] = ['1 = 1'];
    const params: Array<string | number> = [];

    switch (category) {
      case 'page_views':
        whereClauses.push("u.event_type = 'page_view'");
        break;
      case 'return_views':
        whereClauses.push("u.event_type = 'page_view' AND u.is_post_interaction = 1");
        break;
      case 'games_started':
        whereClauses.push("u.event_type IN ('game_start', 'game_complete')");
        break;
      case 'games_after':
        whereClauses.push("u.event_type = 'game_complete' AND u.is_post_interaction = 1");
        break;
      case 'registered_contacts':
        whereClauses.push("u.event_type = 'lead_registered'");
        break;
      case 'physical_gifts':
        whereClauses.push("u.event_type = 'gift_claimed'");
        break;
      case 'viral_actions':
        whereClauses.push(
          "u.event_type IN ('invite_share_whatsapp', 'ticket_download', 'calendar_google', 'calendar_ics')"
        );
        break;
      case 'directions':
        whereClauses.push("u.event_type IN ('maps_click', 'waze_click')");
        break;
      case 'maps_only':
        whereClauses.push("u.event_type = 'maps_click'");
        break;
      case 'waze_only':
        whereClauses.push("u.event_type = 'waze_click'");
        break;
      case 'invite_views':
        whereClauses.push("u.event_type = 'e_invite_view'");
        break;
      case 'shares':
        whereClauses.push("u.event_type = 'invite_share_whatsapp'");
        break;
      case 'tickets':
        whereClauses.push("u.event_type = 'ticket_download'");
        break;
      case 'calendar':
        whereClauses.push("u.event_type IN ('calendar_google', 'calendar_ics')");
        break;
      case 'team_whatsapp':
        whereClauses.push("u.event_type = 'team_whatsapp_followup'");
        break;
      case 'all':
      default:
        break;
    }

    if (options.leadId !== undefined && Number.isFinite(options.leadId)) {
      whereClauses.push('u.resolved_lead_id = ?');
      params.push(options.leadId);
    }

    if (options.gameId && options.gameId.trim()) {
      whereClauses.push('u.game_id = ?');
      params.push(options.gameId.trim());
    }

    if (options.volunteer && options.volunteer.trim()) {
      const vol = options.volunteer.trim();
      if (vol === 'General / Direct') {
        whereClauses.push(
          "COALESCE(NULLIF(u.volunteer_name, ''), COALESCE(gl.volunteer_name, '')) = ''"
        );
      } else {
        whereClauses.push(
          "(u.volunteer_name = ? OR (u.volunteer_name = '' AND COALESCE(gl.volunteer_name, '') = ?))"
        );
        params.push(vol, vol);
      }
    }

    if (options.search && options.search.trim()) {
      const term = `%${options.search.trim().toLowerCase()}%`;
      whereClauses.push(
        `(
          LOWER(COALESCE(gl.name, '')) LIKE ? OR
          LOWER(COALESCE(gl.normalized_phone, '')) LIKE ? OR
          LOWER(COALESCE(gl.raw_phone, '')) LIKE ? OR
          LOWER(COALESCE(gl.redemption_code, '')) LIKE ? OR
          LOWER(COALESCE(u.volunteer_name, '')) LIKE ? OR
          LOWER(COALESCE(u.visitor_id, '')) LIKE ? OR
          LOWER(COALESCE(u.event_type, '')) LIKE ?
        )`
      );
      params.push(term, term, term, term, term, term, term);
    }

    const baseCte = `
      WITH unified AS (
        SELECT
          ('ev-' || e.id) AS log_id,
          e.id AS sort_seq,
          e.event_type AS event_type,
          COALESCE(
            e.lead_id,
            (SELECT l2.id FROM leads l2 WHERE l2.visitor_id != '' AND l2.visitor_id = e.visitor_id ORDER BY l2.id DESC LIMIT 1)
          ) AS resolved_lead_id,
          e.visitor_id AS visitor_id,
          e.volunteer_name AS volunteer_name,
          e.game_id AS game_id,
          e.score AS score,
          e.is_post_interaction AS is_post_interaction,
          e.created_at AS created_at
        FROM analytics_events e

        UNION ALL

        SELECT
          ('reg-' || l.id) AS log_id,
          0 AS sort_seq,
          'lead_registered' AS event_type,
          l.id AS resolved_lead_id,
          l.visitor_id AS visitor_id,
          l.volunteer_name AS volunteer_name,
          l.game_played AS game_id,
          l.score AS score,
          0 AS is_post_interaction,
          l.created_at AS created_at
        FROM leads l
        WHERE NOT EXISTS (
          SELECT 1 FROM analytics_events ae
          WHERE ae.lead_id = l.id AND ae.event_type = 'lead_registered'
        )

        UNION ALL

        SELECT
          ('gift-' || l.id) AS log_id,
          0 AS sort_seq,
          'gift_claimed' AS event_type,
          l.id AS resolved_lead_id,
          l.visitor_id AS visitor_id,
          l.volunteer_name AS volunteer_name,
          l.game_played AS game_id,
          l.score AS score,
          0 AS is_post_interaction,
          l.created_at AS created_at
        FROM leads l
        WHERE l.gift_claimed = 1
          AND NOT EXISTS (
            SELECT 1 FROM analytics_events ae
            WHERE ae.lead_id = l.id AND ae.event_type = 'gift_claimed'
          )
      )
    `;

    const whereSql = whereClauses.join(' AND ');

    const countRow = this.db
      .prepare(
        `${baseCte}
         SELECT COUNT(*) AS cnt
         FROM unified u
         LEFT JOIN leads gl ON gl.id = u.resolved_lead_id
         WHERE ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const rows = this.db
      .prepare(
        `${baseCte}
         SELECT
           u.log_id,
           u.event_type,
           u.resolved_lead_id,
           u.visitor_id,
           CASE WHEN u.volunteer_name != '' THEN u.volunteer_name ELSE COALESCE(gl.volunteer_name, '') END AS volunteer_name,
           u.game_id,
           u.score,
           u.is_post_interaction,
           u.created_at,
           gl.name AS guest_name,
           gl.normalized_phone AS guest_phone,
           gl.redemption_code AS redemption_code,
           gl.followup_status AS followup_status,
           gl.whatsapp_sent AS whatsapp_sent
         FROM unified u
         LEFT JOIN leads gl ON gl.id = u.resolved_lead_id
         WHERE ${whereSql}
         ORDER BY u.created_at DESC, u.sort_seq DESC
         LIMIT ?`
      )
      .all(...params, limit) as Array<{
      log_id: string;
      event_type: AnalyticsEventType;
      resolved_lead_id: number | null;
      visitor_id: string;
      volunteer_name: string;
      game_id: string;
      score: number;
      is_post_interaction: number;
      created_at: string;
      guest_name: string | null;
      guest_phone: string | null;
      redemption_code: string | null;
      followup_status: FollowUpStatus | null;
      whatsapp_sent: number | null;
    }>;

    const entries: ActivityLogEntry[] = rows.map((r) => {
      let resolvedStatus: FollowUpStatus | null = null;
      if (r.resolved_lead_id !== null) {
        resolvedStatus = r.followup_status || (r.whatsapp_sent ? 'contacted' : 'new');
      }
      return {
        id: r.log_id,
        eventType: r.event_type,
        leadId: r.resolved_lead_id ?? null,
        guestName: r.guest_name,
        guestPhone: r.guest_phone,
        redemptionCode: r.redemption_code,
        followUpStatus: resolvedStatus,
        visitorId: r.visitor_id,
        visitorTag: formatVisitorTag(r.visitor_id),
        volunteerName: r.volunteer_name,
        gameId: r.game_id,
        score: r.score,
        isPostInteraction: Boolean(r.is_post_interaction),
        createdAt: r.created_at,
      };
    });

    return {
      category,
      totalMatching: countRow.cnt || 0,
      entries,
    };
  }

  private resolveLeadId(claimToken: string | undefined, visitorId: string): number | null {
    if (claimToken) {
      const byToken = this.db
        .prepare('SELECT id FROM leads WHERE claim_token = ?')
        .get(claimToken.trim()) as { id: number } | undefined;
      if (byToken) return byToken.id;
    }
    if (visitorId) {
      const byVisitor = this.db
        .prepare('SELECT id FROM leads WHERE visitor_id = ? ORDER BY id DESC LIMIT 1')
        .get(visitorId) as { id: number } | undefined;
      if (byVisitor) return byVisitor.id;
    }
    return null;
  }

  /**
   * Starts a server-timed round and logs the game_start analytics event. Returns the opaque run id.
   * A round counts as "after the street interaction" when the player already has a registered pass.
   */
  startRun(params: {
    gameId: ActiveGameId;
    visitorId: string;
    claimToken?: string;
    volunteerName?: string;
  }): string {
    const visitorId = params.visitorId.trim().slice(0, 80);
    const runId = crypto.randomBytes(18).toString('base64url');
    const leadId = this.resolveLeadId(params.claimToken, visitorId);
    const isPostInteraction = leadId !== null;

    this.db
      .prepare(
        `INSERT INTO game_runs (id, visitor_id, lead_id, game_id, is_post_interaction, volunteer_name, started_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        runId,
        visitorId,
        leadId,
        params.gameId,
        isPostInteraction ? 1 : 0,
        (params.volunteerName || '').trim().slice(0, 40),
        this.now()
      );
    this.syncRunById(runId);

    this.recordAnalyticsEvent({
      eventType: 'game_start',
      visitorId,
      claimToken: params.claimToken,
      gameId: params.gameId,
      isPostInteraction,
      volunteerName: params.volunteerName,
    });

    return runId;
  }

  /**
   * Re-evaluates previously rejected finished runs against the current plausibility rules
   * (e.g. after raising Gift Breaker / Candy Match score ceilings) and promotes valid runs
   * to 'verified' so legitimate high scores immediately appear on the Champion Board.
   */
  reverifyPlausibleRejectedRuns(): number {
    const rejectedRows = this.db
      .prepare(
        `SELECT id, game_id, score, started_ms, finished_ms
         FROM game_runs
         WHERE status = 'rejected' AND finished_ms IS NOT NULL AND score > 0`
      )
      .all() as Array<{
      id: string;
      game_id: ActiveGameId;
      score: number;
      started_ms: number;
      finished_ms: number;
    }>;

    let promoted = 0;
    for (const row of rejectedRows) {
      const elapsedMs = row.finished_ms - row.started_ms;
      if (elapsedMs < 0 || elapsedMs > RUN_EXPIRY_MS) continue;
      if (!isPlausibleScore(row.game_id, row.score, elapsedMs / 1000)) continue;
      this.db.prepare("UPDATE game_runs SET status = 'verified' WHERE id = ?").run(row.id);
      this.syncRunById(row.id);
      promoted += 1;
    }
    return promoted;
  }

  /**
   * Finishes a round. The score is verified against the server-measured duration and the game's caps.
   * Rejected scores are kept for audit but never reach the leaderboard (and count as 0 in analytics).
   */
  finishRun(params: {
    runId: string;
    visitorId: string;
    score: number;
    endReason: RoundEndReason;
  }): { ok: true; result: RunFinishResult } | { ok: false; status: 404 | 409; error: string } {
    const run = this.db.prepare('SELECT * FROM game_runs WHERE id = ?').get(params.runId) as
      | {
          id: string;
          visitor_id: string;
          lead_id: number | null;
          game_id: ActiveGameId;
          is_post_interaction: number;
          volunteer_name: string;
          status: string;
          started_ms: number;
        }
      | undefined;

    // Same response for "missing" and "someone else's run" so run ids can't be probed.
    if (!run || run.visitor_id !== params.visitorId.trim()) {
      return { ok: false, status: 404, error: 'Round not found.' };
    }
    if (run.status !== 'started') {
      return { ok: false, status: 409, error: 'Round already finished.' };
    }

    const nowMs = this.now();
    const elapsedSec = (nowMs - run.started_ms) / 1000;
    const expired = nowMs - run.started_ms > RUN_EXPIRY_MS;
    const score = Math.max(0, Math.round(params.score));
    const verified = !expired && isPlausibleScore(run.game_id, score, elapsedSec);

    // Link to a lead registered since the run started (e.g. claimed gift mid-session).
    const leadId = run.lead_id ?? this.resolveLeadId(undefined, run.visitor_id);

    const previousBest = this.db
      .prepare(
        `SELECT MAX(score) AS best FROM game_runs
         WHERE game_id = ? AND status = 'verified' AND id != ?
           AND (${leadId !== null ? 'lead_id = ?' : 'visitor_id = ?'})`
      )
      .get(run.game_id, run.id, leadId ?? run.visitor_id) as { best: number | null };

    this.db
      .prepare(
        `UPDATE game_runs SET status = ?, score = ?, end_reason = ?, finished_ms = ?, lead_id = ?
         WHERE id = ?`
      )
      .run(verified ? 'verified' : 'rejected', score, params.endReason, nowMs, leadId, run.id);
    this.syncRunById(run.id);

    const completeInfo = this.db
      .prepare(
        `INSERT INTO analytics_events (
          visitor_id, lead_id, event_type, game_id, score, is_post_interaction, volunteer_name, created_at
        ) VALUES (?, ?, 'game_complete', ?, ?, ?, ?, ?)`
      )
      .run(
        run.visitor_id,
        leadId,
        run.game_id,
        verified ? score : 0,
        run.is_post_interaction,
        run.volunteer_name,
        new Date(nowMs).toISOString()
      );
    this.syncEventById(Number(completeInfo.lastInsertRowid));

    const board = this.getGameBoard(run.game_id, leadId);
    const isPersonalBest = verified && score > 0 && score > (previousBest.best ?? 0);

    let claim: PublicClaimResult | null = null;
    if (leadId !== null) {
      const leadRow = this.db
        .prepare('SELECT * FROM leads WHERE id = ?')
        .get(leadId) as unknown as RawLeadRow | undefined;
      claim = leadRow ? this.toEnrichedPublicClaimResult(leadRow) : null;
    }

    return {
      ok: true,
      result: {
        status: verified ? 'verified' : 'rejected',
        score,
        rank: leadId !== null ? (board.me?.rank ?? null) : null,
        wouldRank: leadId === null && verified && score > 0 ? this.getWouldRank(run.game_id, score) : null,
        isPersonalBest,
        board,
        claim,
      },
    };
  }

  /** All-time top 3 for one game (best verified score per registered player), plus the viewer's own rank. */
  getGameBoard(gameId: ActiveGameId, viewerLeadId: number | null): GameLeaderboard {
    const rows = this.db
      .prepare(
        `WITH best AS (
           SELECT lead_id, score, finished_ms,
                  ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY score DESC, finished_ms ASC) AS rn
           FROM game_runs
           WHERE game_id = ? AND status = 'verified' AND lead_id IS NOT NULL AND score > 0
         ),
         board AS (
           SELECT b.lead_id, b.score, l.name,
                  ROW_NUMBER() OVER (ORDER BY b.score DESC, b.finished_ms ASC, b.lead_id ASC) AS rank
           FROM best b JOIN leads l ON l.id = b.lead_id
           WHERE b.rn = 1
         )
         SELECT lead_id, score, name, rank, (SELECT COUNT(*) FROM board) AS total
         FROM board
         WHERE rank <= 3 OR lead_id = ?
         ORDER BY rank`
      )
      .all(gameId, viewerLeadId ?? -1) as Array<{
      lead_id: number;
      score: number;
      name: string;
      rank: number;
      total: number;
    }>;

    const mine = viewerLeadId !== null ? rows.find((r) => r.lead_id === viewerLeadId) : undefined;

    return {
      gameId,
      totalPlayers: rows[0]?.total ?? 0,
      top: rows
        .filter((r) => r.rank <= 3)
        .map((r) => ({
          rank: r.rank,
          name: formatBoardName(r.name),
          score: r.score,
          isMe: r.lead_id === viewerLeadId,
        })),
      me: mine ? { rank: mine.rank, score: mine.score } : null,
    };
  }

  /** Rank an unregistered score would take (ties go to whoever got there first). */
  private getWouldRank(gameId: ActiveGameId, score: number): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS ahead FROM (
           SELECT lead_id, MAX(score) AS best FROM game_runs
           WHERE game_id = ? AND status = 'verified' AND lead_id IS NOT NULL AND score > 0
           GROUP BY lead_id
         ) WHERE best >= ?`
      )
      .get(gameId, score) as { ahead: number };
    return row.ahead + 1;
  }

  getLeaderboards(claimToken?: string): GameLeaderboard[] {
    let viewerLeadId: number | null = null;
    if (claimToken) {
      const lead = this.db
        .prepare('SELECT id FROM leads WHERE claim_token = ?')
        .get(claimToken.trim()) as { id: number } | undefined;
      viewerLeadId = lead?.id ?? null;
    }
    return ACTIVE_GAMES.map((gameId) => this.getGameBoard(gameId, viewerLeadId));
  }

  /**
   * Unlimited all-time standings for a single game.
   * Deduplicates strictly to one row per registered player (their all-time best verified score),
   * never showing repeated lower trials, ordered by score DESC then earliest achievement.
   */
  getFullGameLeaderboard(gameId: ActiveGameId, claimToken?: string): FullGameLeaderboard {
    let viewerLeadId: number | null = null;
    if (claimToken) {
      const lead = this.db
        .prepare('SELECT id FROM leads WHERE claim_token = ?')
        .get(claimToken.trim()) as { id: number } | undefined;
      viewerLeadId = lead?.id ?? null;
    }

    const rows = this.db
      .prepare(
        `WITH best AS (
           SELECT lead_id, score, finished_ms,
                  ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY score DESC, finished_ms ASC) AS rn
           FROM game_runs
           WHERE game_id = ? AND status = 'verified' AND lead_id IS NOT NULL AND score > 0
         )
         SELECT b.lead_id, b.score, b.finished_ms, l.name,
                ROW_NUMBER() OVER (ORDER BY b.score DESC, b.finished_ms ASC, b.lead_id ASC) AS rank
         FROM best b JOIN leads l ON l.id = b.lead_id
         WHERE b.rn = 1
         ORDER BY rank`
      )
      .all(gameId) as Array<{
      lead_id: number;
      score: number;
      finished_ms: number | null;
      name: string;
      rank: number;
    }>;

    const mine = viewerLeadId !== null ? rows.find((r) => r.lead_id === viewerLeadId) : undefined;

    return {
      gameId,
      totalPlayers: rows.length,
      entries: rows.map((r) => ({
        rank: r.rank,
        name: formatBoardName(r.name),
        score: r.score,
        isMe: r.lead_id === viewerLeadId,
        achievedAt: new Date(r.finished_ms ?? this.now()).toISOString(),
      })),
      me: mine ? { rank: mine.rank, score: mine.score } : null,
    };
  }

  listTeamUsers(): TeamMemberRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
         FROM team_users
         ORDER BY active DESC,
                  CASE WHEN role = 'admin' THEN 0 ELSE 1 END ASC,
                  name COLLATE NOCASE ASC,
                  id ASC`
      )
      .all() as unknown as PersistedTeamUserRow[];
    return rows.map((row) => this.toTeamMemberRecord(row));
  }

  getTeamUserById(id: number): TeamMemberRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
         FROM team_users
         WHERE id = ?`
      )
      .get(id) as unknown as PersistedTeamUserRow | undefined;
    return row ? this.toTeamMemberRecord(row) : null;
  }

  authenticateTeamUserByPasscode(rawPasscode: string): TeamSessionUser | null {
    const trimmed = rawPasscode.trim();
    if (!isValidPasscodeFormat(trimmed)) return null;

    const digest = computePasscodeDigest(trimmed);
    const row = this.db
      .prepare(
        `SELECT id, name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
         FROM team_users
         WHERE passcode_digest = ?`
      )
      .get(digest) as unknown as PersistedTeamUserRow | undefined;

    if (!row || !row.active) return null;
    if (!verifyPasscodeScrypt(trimmed, row.passcode_hash)) return null;

    const nowIso = new Date(this.now()).toISOString();
    this.db.prepare('UPDATE team_users SET last_login_at = ? WHERE id = ?').run(nowIso, row.id);
    this.syncTeamUserById(row.id);

    return {
      id: row.id,
      name: row.name,
      role: this.normalizeTeamRole(row.role),
      authMethod: 'passcode',
    };
  }

  private normalizeTeamRole(raw: string | undefined): TeamUserRole {
    if (raw === 'admin') return 'admin';
    if (raw === 'sg_admin') return 'sg_admin';
    if (raw === 'followup') return 'followup';
    return 'member';
  }

  /**
   * Idempotently ensures the 9 configured Follow-Up Team accounts exist with role='followup'
   * and their configured passcodes (RS2612, PL2612, JS2612, AK2612, HN2612, SL2612, KM2612, DR2612, ZC2612).
   * If a legacy 'member' row with the same name already exists in Postgres, upgrades it to 'followup'.
   * Also removes retired 'Nancy' follow-up account and releases any guests assigned to her.
   */
  ensureDefaultFollowupAccounts(): PersistedTeamUserRow[] {
    const defaults: ReadonlyArray<{ name: string; passcode: string }> = [
      { name: 'Roshan', passcode: process.env.FOLLOWUP_PIN_ROSHAN || 'RS2612' },
      { name: 'Paulina', passcode: process.env.FOLLOWUP_PIN_PAULINA || 'PL2612' },
      { name: 'Jesse', passcode: process.env.FOLLOWUP_PIN_JESSE || 'JS2612' },
      { name: 'AK', passcode: process.env.FOLLOWUP_PIN_AK || 'AK2612' },
      { name: 'Hannah', passcode: process.env.FOLLOWUP_PIN_HANNAH || 'HN2612' },
      { name: 'Selena Frederica', passcode: process.env.FOLLOWUP_PIN_SELENA || 'SL2612' },
      { name: 'Michelle', passcode: process.env.FOLLOWUP_PIN_MICHELLE || 'KM2612' },
      { name: 'Doro', passcode: process.env.FOLLOWUP_PIN_DORO || 'DR2612' },
      { name: 'Zech', passcode: process.env.FOLLOWUP_PIN_ZECH || 'ZC2612' },
    ];
    // Retire removed follow-up accounts cleanly & release any assigned guests back to unassigned pool
    const retired = this.db
      .prepare("SELECT id FROM team_users WHERE LOWER(TRIM(name)) = 'nancy' AND role = 'followup'")
      .all() as Array<{ id: number }>;
    for (const row of retired) {
      this.db
        .prepare(
          "UPDATE soul_registrations SET assigned_to_member_id = NULL, assigned_to_name = '' WHERE assigned_to_member_id = ?"
        )
        .run(row.id);
      this.db
        .prepare(
          "UPDATE leads SET assigned_to_member_id = NULL, assigned_to_name = '' WHERE assigned_to_member_id = ?"
        )
        .run(row.id);
      this.db.prepare('DELETE FROM team_users WHERE id = ?').run(row.id);
      this.syncDeleteTeamUser(row.id);
    }
    const touched: PersistedTeamUserRow[] = [];
    const nowIso = new Date(this.now()).toISOString();

    for (const def of defaults) {
      const digest = computePasscodeDigest(def.passcode);
      const hash =
        DEFAULT_FOLLOWUP_HASH_CACHE.get(digest) ??
        (() => {
          const computed = hashPasscodeScrypt(def.passcode);
          DEFAULT_FOLLOWUP_HASH_CACHE.set(digest, computed);
          return computed;
        })();

      const existingByDigest = this.db
        .prepare('SELECT * FROM team_users WHERE passcode_digest = ? LIMIT 1')
        .get(digest) as unknown as PersistedTeamUserRow | undefined;

      if (existingByDigest) {
        if (
          existingByDigest.role !== 'followup' ||
          !existingByDigest.active ||
          existingByDigest.name.trim().toLowerCase() !== def.name.toLowerCase()
        ) {
          this.db
            .prepare("UPDATE team_users SET name = ?, role = 'followup', active = 1 WHERE id = ?")
            .run(def.name, existingByDigest.id);
          const updated = this.db
            .prepare('SELECT * FROM team_users WHERE id = ?')
            .get(existingByDigest.id) as unknown as PersistedTeamUserRow | undefined;
          if (updated) touched.push(updated);
        }
        continue;
      }

      const existingByName = this.db
        .prepare('SELECT * FROM team_users WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1')
        .get(def.name) as unknown as PersistedTeamUserRow | undefined;

      if (existingByName) {
        // Legacy account with same name (e.g. role='member') -> upgrade to followup + configured passcode
        if (existingByName.role !== 'followup') {
          this.db
            .prepare(
              `UPDATE team_users
               SET name = ?, role = 'followup', passcode_digest = ?, passcode_hash = ?, active = 1
               WHERE id = ?`
            )
            .run(def.name, digest, hash, existingByName.id);
          const updated = this.db
            .prepare('SELECT * FROM team_users WHERE id = ?')
            .get(existingByName.id) as unknown as PersistedTeamUserRow | undefined;
          if (updated) touched.push(updated);
        }
        continue;
      }

      const info = this.db
        .prepare(
          `INSERT INTO team_users (name, role, passcode_digest, passcode_hash, active, created_at, last_login_at)
           VALUES (?, 'followup', ?, ?, 1, ?, '')`
        )
        .run(def.name, digest, hash, nowIso);
      const row = this.db
        .prepare('SELECT * FROM team_users WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as unknown as PersistedTeamUserRow | undefined;
      if (row) {
        touched.push(row);
      }
    }
    return touched;
  }

  listFollowupTeam(): FollowupAssigneeOption[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, active, last_login_at
         FROM team_users
         WHERE role = 'followup'
         ORDER BY id ASC`
      )
      .all() as Array<{ id: number; name: string; active: number; last_login_at: string }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      active: Boolean(r.active),
      lastLoginAt: r.last_login_at || '',
    }));
  }

  private normalizeFollowupOutcome(raw: string | undefined): GuestFollowupOutcome {
    if (
      raw === 'sent_no_reply' ||
      raw === 'will_come' ||
      raw === 'needs_transport' ||
      raw === 'no_whatsapp' ||
      raw === 'not_reachable' ||
      raw === 'declined'
    ) {
      return raw;
    }
    return 'pending';
  }

  private normalizeTransportStatus(raw: string | undefined): TransportArrangementStatus {
    if (raw === 'arranged' || raw === 'confirmed' || raw === 'picked_up') {
      return raw;
    }
    return 'pending';
  }

  /** Finds Roshan (the Transport Coordinator follow-up account). */
  private getFollowupAccountByName(name: string): { id: number; name: string } | null {
    const row = this.db
      .prepare(
        `SELECT id, name FROM team_users
         WHERE role = 'followup' AND active = 1 AND LOWER(TRIM(name)) = LOWER(TRIM(?))
         ORDER BY id ASC LIMIT 1`
      )
      .get(name) as { id: number; name: string } | undefined;
    return row ? { id: row.id, name: row.name } : null;
  }

  getTransportCoordinator(): { id: number; name: string } | null {
    return this.getFollowupAccountByName('roshan');
  }

  getDoroFollowupAccount(): { id: number; name: string } | null {
    return this.getFollowupAccountByName('doro');
  }

  private isEligibleAttendedNewcomerSoul(sr: PersistedSoulRegistrationRow): boolean {
    if (!sr.attended || sr.assigned_to_member_id) return false;
    const isSg =
      sr.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(sr.confirmation_code || '');
    if (isSg) return false;
    if (this.resolveSoulPersonType(sr) === 'church_member') return false;
    const cats = parseGuestCategories(sr.guest_category);
    if (cats.includes('church_member_tag') || cats.includes('visitor')) return false;
    return true;
  }

  private isEligibleAttendedNewcomerLead(lead: RawLeadRow): boolean {
    if (!lead.attended || lead.assigned_to_member_id) return false;
    if (/^singapore\b/i.test((lead.volunteer_name || '').trim())) return false;
    if (lead.is_church_member) return false;
    const cats = parseGuestCategories(lead.guest_category);
    if (cats.includes('church_member_tag') || cats.includes('visitor')) return false;
    const normPhone = (lead.normalized_phone || '').trim();
    if (normPhone.length >= 8) {
      const mergedSoul = this.db
        .prepare(
          `SELECT id FROM soul_registrations
           WHERE (soul_normalized_phone = ? OR member_normalized_phone = ?)
             AND church_zone != ?
             AND UPPER(confirmation_code) NOT LIKE 'SG-%'
           LIMIT 1`
        )
        .get(normPhone, normPhone, SG_GUEST_SIGNUP_ZONE) as { id: number } | undefined;
      if (mergedSoul) return false;
    }
    return true;
  }

  /**
   * Auto-assigns a single attended, unassigned JB New Comer to Doro (skipping Church Members, Visitors, SG, and already-assigned guests).
   */
  autoAssignAttendedNewcomerRecord(
    source: 'register' | 'arcade',
    recordId: number,
    syncRemote = true
  ): boolean {
    const doro = this.getDoroFollowupAccount();
    if (!doro) return false;

    if (source === 'register') {
      const sr = this.db
        .prepare('SELECT * FROM soul_registrations WHERE id = ?')
        .get(recordId) as unknown as PersistedSoulRegistrationRow | undefined;
      if (!sr || !this.isEligibleAttendedNewcomerSoul(sr)) return false;
      this.db
        .prepare(
          'UPDATE soul_registrations SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?'
        )
        .run(doro.id, doro.name, sr.id);
      if (syncRemote) this.syncSoulRegistrationById(sr.id);
      return true;
    }

    const lead = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(recordId) as unknown as RawLeadRow | undefined;
    if (!lead || !this.isEligibleAttendedNewcomerLead(lead)) return false;
    this.db
      .prepare('UPDATE leads SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?')
      .run(doro.id, doro.name, lead.id);
    if (syncRemote) this.syncLeadById(lead.id);
    return true;
  }

  autoAssignAttendedNewcomersToDoro(syncRemote = false): {
    soulIds: number[];
    leadIds: number[];
  } {
    const doro = this.getDoroFollowupAccount();
    if (!doro) return { soulIds: [], leadIds: [] };

    const soulRows = this.db
      .prepare(
        `SELECT * FROM soul_registrations
         WHERE attended = 1
           AND (assigned_to_member_id IS NULL OR assigned_to_member_id = 0)`
      )
      .all() as unknown as PersistedSoulRegistrationRow[];
    const soulIds: number[] = [];
    for (const sr of soulRows) {
      if (this.autoAssignAttendedNewcomerRecord('register', sr.id, syncRemote)) {
        soulIds.push(sr.id);
      }
    }

    const leadRows = this.db
      .prepare(
        `SELECT * FROM leads
         WHERE attended = 1
           AND (assigned_to_member_id IS NULL OR assigned_to_member_id = 0)`
      )
      .all() as unknown as RawLeadRow[];
    const leadIds: number[] = [];
    for (const l of leadRows) {
      if (this.autoAssignAttendedNewcomerRecord('arcade', l.id, syncRemote)) {
        leadIds.push(l.id);
      }
    }

    return { soulIds, leadIds };
  }

  isTransportCoordinator(actor: TeamSessionUser | undefined): boolean {
    if (!actor || actor.role !== 'followup') return false;
    return ['roshan', 'jesse', 'ak'].includes(actor.name.trim().toLowerCase());
  }

  /**
   * Automatically assigns all JB transport-needed guests (both /register & arcade) to Roshan.
   * Idempotent and runs on startup/hydration so Roshan never misses any transport guest.
   */
  autoAssignTransportGuestsToRoshan(): { soulIds: number[]; leadIds: number[] } {
    const roshan = this.getTransportCoordinator();
    if (!roshan) return { soulIds: [], leadIds: [] };

    const soulRows = this.db
      .prepare(
        `SELECT id FROM soul_registrations
         WHERE needs_transport = 1
           AND church_zone != ?
           AND UPPER(confirmation_code) NOT LIKE 'SG-%'
           AND (assigned_to_member_id IS NULL OR assigned_to_member_id != ?)`
      )
      .all(SG_GUEST_SIGNUP_ZONE, roshan.id) as Array<{ id: number }>;

    const soulIds: number[] = [];
    for (const r of soulRows) {
      this.db
        .prepare(
          'UPDATE soul_registrations SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?'
        )
        .run(roshan.id, roshan.name, r.id);
      soulIds.push(r.id);
    }

    const leadRows = this.db
      .prepare(
        `SELECT id, volunteer_name FROM leads
         WHERE needs_transport = 1
           AND (assigned_to_member_id IS NULL OR assigned_to_member_id != ?)`
      )
      .all(roshan.id) as Array<{ id: number; volunteer_name: string }>;

    const leadIds: number[] = [];
    for (const r of leadRows) {
      if (/^singapore\b/i.test((r.volunteer_name || '').trim())) continue;
      this.db
        .prepare('UPDATE leads SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?')
        .run(roshan.id, roshan.name, r.id);
      leadIds.push(r.id);
    }

    return { soulIds, leadIds };
  }

  private syncFollowupActionLogById(id: number): void {
    if (!this.remote?.upsertFollowupActionLog) return;
    const row = this.db
      .prepare('SELECT * FROM followup_action_logs WHERE id = ?')
      .get(id) as unknown as PersistedFollowupActionLogRow | undefined;
    if (!row) return;
    const upsert = this.remote.upsertFollowupActionLog.bind(this.remote);
    this.enqueueRemote(() => upsert(row));
  }

  private insertFollowupActionLog(input: {
    actor: TeamSessionUser;
    recordSource: 'register' | 'arcade';
    recordId: number;
    guestName: string;
    actionType: FollowupActionType;
    detail?: string;
  }): FollowupActionLogEntry {
    const nowIso = new Date(this.now()).toISOString();
    const cleanDetail = (input.detail || '').trim().slice(0, 220);
    const info = this.db
      .prepare(
        `INSERT INTO followup_action_logs (
           actor_member_id, actor_name, record_source, record_id,
           guest_name, action_type, detail, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.actor.id ?? null,
        input.actor.name,
        input.recordSource,
        input.recordId,
        input.guestName,
        input.actionType,
        cleanDetail,
        nowIso
      );
    const id = Number(info.lastInsertRowid);
    this.syncFollowupActionLogById(id);
    return {
      id,
      actorMemberId: input.actor.id ?? null,
      actorName: input.actor.name,
      recordSource: input.recordSource,
      recordId: input.recordId,
      guestName: input.guestName,
      actionType: input.actionType,
      detail: cleanDetail,
      createdAt: nowIso,
    };
  }

  assignAdminRecords(
    targets: ReadonlyArray<{ source: 'register' | 'arcade'; recordId: number }>,
    assigneeId: number | null,
    actor: TeamSessionUser
  ): { ok: true; updatedCount: number; assigneeName: string } | { ok: false; status: number; error: string } {
    let assigneeName = '';
    if (assigneeId !== null) {
      const member = this.db
        .prepare("SELECT id, name, role, active FROM team_users WHERE id = ? LIMIT 1")
        .get(assigneeId) as { id: number; name: string; role: string; active: number } | undefined;
      if (!member || member.role !== 'followup') {
        return { ok: false, status: 400, error: 'Selected follow-up team member was not found.' };
      }
      assigneeName = member.name;
    }

    let updatedCount = 0;
    for (const target of targets) {
      if (target.source === 'register') {
        const sr = this.db
          .prepare('SELECT id, soul_name FROM soul_registrations WHERE id = ?')
          .get(target.recordId) as { id: number; soul_name: string } | undefined;
        if (!sr) continue;
        this.db
          .prepare(
            'UPDATE soul_registrations SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?'
          )
          .run(assigneeId, assigneeName, sr.id);
        this.syncSoulRegistrationById(sr.id);
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'assigned',
          detail: assigneeName ? `Assigned to ${assigneeName}` : 'Unassigned',
        });
        updatedCount += 1;
      } else {
        const lead = this.db
          .prepare('SELECT id, name FROM leads WHERE id = ?')
          .get(target.recordId) as { id: number; name: string } | undefined;
        if (!lead) continue;
        this.db
          .prepare('UPDATE leads SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?')
          .run(assigneeId, assigneeName, lead.id);
        this.syncLeadById(lead.id);
        this.insertFollowupActionLog({
          actor,
          recordSource: 'arcade',
          recordId: lead.id,
          guestName: lead.name,
          actionType: 'assigned',
          detail: assigneeName ? `Assigned to ${assigneeName}` : 'Unassigned',
        });
        updatedCount += 1;
      }
    }

    return { ok: true, updatedCount, assigneeName };
  }

  autoSplitUnassignedFollowup(
    publicBaseUrl: string,
    actor: TeamSessionUser,
    guestsOnly = true
  ):
    | { ok: true; assignedCount: number; breakdown: Array<{ name: string; added: number }> }
    | { ok: false; status: number; error: string } {
    const activeWorkers = this.listFollowupTeam().filter((w) => w.active);
    if (activeWorkers.length === 0) {
      return { ok: false, status: 400, error: 'No active follow-up team members available.' };
    }

    const overview = this.getAdminOverview(publicBaseUrl, 'all');
    const jbRecords = overview.records.filter((r) => r.campus === 'jb');

    // Count existing assigned workload per worker so we balance evenly!
    const loadMap = new Map<number, number>();
    const addedMap = new Map<number, number>();
    for (const w of activeWorkers) {
      loadMap.set(w.id, 0);
      addedMap.set(w.id, 0);
    }
    for (const r of jbRecords) {
      if (r.assignedToMemberId && loadMap.has(r.assignedToMemberId)) {
        loadMap.set(r.assignedToMemberId, (loadMap.get(r.assignedToMemberId) ?? 0) + 1);
      }
    }

    const unassigned = jbRecords.filter((r) => {
      if (r.assignedToMemberId) return false;
      if (guestsOnly && r.personType === 'church_member') return false;
      // Skip direct /register guests who already have an "Invited by" name — their inviter handles follow-up
      if (
        guestsOnly &&
        r.source === 'register' &&
        r.personType === 'direct_guest' &&
        r.memberName &&
        r.memberName.trim() !== '' &&
        r.memberName.trim() !== GUEST_SIGNUP_DEFAULT_INVITER &&
        r.memberName.trim() !== 'Singapore Guest Self Sign-Up'
      ) {
        return false;
      }
      return true;
    });

    let assignedCount = 0;
    for (const rec of unassigned) {
      // Pick worker with lowest current assigned count
      let chosen = activeWorkers[0];
      let minLoad = loadMap.get(chosen.id) ?? 0;
      for (const w of activeWorkers) {
        const cur = loadMap.get(w.id) ?? 0;
        if (cur < minLoad) {
          minLoad = cur;
          chosen = w;
        }
      }

      if (rec.source === 'register') {
        this.db
          .prepare(
            'UPDATE soul_registrations SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?'
          )
          .run(chosen.id, chosen.name, rec.recordId);
        this.syncSoulRegistrationById(rec.recordId);
      } else {
        this.db
          .prepare('UPDATE leads SET assigned_to_member_id = ?, assigned_to_name = ? WHERE id = ?')
          .run(chosen.id, chosen.name, rec.recordId);
        this.syncLeadById(rec.recordId);
      }

      this.insertFollowupActionLog({
        actor,
        recordSource: rec.source,
        recordId: rec.recordId,
        guestName: rec.soulName,
        actionType: 'assigned',
        detail: `Auto-split to ${chosen.name}`,
      });

      loadMap.set(chosen.id, (loadMap.get(chosen.id) ?? 0) + 1);
      addedMap.set(chosen.id, (addedMap.get(chosen.id) ?? 0) + 1);
      assignedCount += 1;
    }

    return {
      ok: true,
      assignedCount,
      breakdown: activeWorkers.map((w) => ({ name: w.name, added: addedMap.get(w.id) ?? 0 })),
    };
  }

  recordFollowupAction(
    source: 'register' | 'arcade',
    recordId: number,
    actionType: 'card_wa_click' | 'wa_text_click' | 'send_reminder_click' | 'send_wishes_click',
    detail: string,
    actor: TeamSessionUser
  ): { ok: true } | { ok: false; status: number; error: string } {
    const nowIso = new Date(this.now()).toISOString();

    if (source === 'register') {
      const sr = this.db
        .prepare('SELECT * FROM soul_registrations WHERE id = ?')
        .get(recordId) as unknown as PersistedSoulRegistrationRow | undefined;
      if (!sr) return { ok: false, status: 404, error: 'Registration not found.' };
      const isRoshanTransport =
        this.isTransportCoordinator(actor) &&
        Boolean(sr.needs_transport) &&
        sr.church_zone !== SG_GUEST_SIGNUP_ZONE &&
        !/^SG-/i.test(sr.confirmation_code || '');
      if (actor.role === 'followup' && sr.assigned_to_member_id !== actor.id && !isRoshanTransport) {
        return { ok: false, status: 403, error: 'You can only update guests assigned to you.' };
      }

      const nextOutcome =
        this.normalizeFollowupOutcome(sr.followup_outcome) === 'pending'
          ? 'sent_no_reply'
          : this.normalizeFollowupOutcome(sr.followup_outcome);

      if (actionType === 'card_wa_click') {
        this.db
          .prepare(
            `UPDATE soul_registrations
             SET whatsapp_sent = 1,
                 card_wa_clicks = COALESCE(card_wa_clicks, 0) + 1,
                 card_wa_last_at = ?,
                 card_wa_last_by = ?,
                 followup_outcome = ?
             WHERE id = ?`
          )
          .run(nowIso, actor.name, nextOutcome, sr.id);
      } else if (actionType === 'wa_text_click') {
        this.db
          .prepare(
            `UPDATE soul_registrations
             SET whatsapp_sent = 1,
                 wa_text_clicks = COALESCE(wa_text_clicks, 0) + 1,
                 wa_text_last_at = ?,
                 wa_text_last_by = ?,
                 followup_outcome = ?
             WHERE id = ?`
          )
          .run(nowIso, actor.name, nextOutcome, sr.id);
      } else {
        this.db
          .prepare('UPDATE soul_registrations SET whatsapp_sent = 1 WHERE id = ?')
          .run(sr.id);
      }
      this.syncSoulRegistrationById(sr.id);
      this.insertFollowupActionLog({
        actor,
        recordSource: 'register',
        recordId: sr.id,
        guestName: sr.soul_name,
        actionType,
        detail:
          detail ||
          (actionType === 'card_wa_click'
            ? 'Card + WA clicked'
            : actionType === 'send_reminder_click'
              ? 'Send Reminder clicked'
              : actionType === 'send_wishes_click'
                ? 'Christmas Wishes clicked'
                : 'WA Text clicked'),
      });
      return { ok: true };
    }

    const lead = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(recordId) as unknown as RawLeadRow | undefined;
    if (!lead) return { ok: false, status: 404, error: 'Arcade lead not found.' };
    const isRoshanLeadTransport =
      this.isTransportCoordinator(actor) &&
      Boolean(lead.needs_transport) &&
      !/^singapore\b/i.test((lead.volunteer_name || '').trim());
    if (actor.role === 'followup' && lead.assigned_to_member_id !== actor.id && !isRoshanLeadTransport) {
      return { ok: false, status: 403, error: 'You can only update guests assigned to you.' };
    }

    const nextOutcome =
      this.normalizeFollowupOutcome(lead.followup_outcome) === 'pending'
        ? 'sent_no_reply'
        : this.normalizeFollowupOutcome(lead.followup_outcome);

    if (actionType === 'card_wa_click') {
      this.db
        .prepare(
          `UPDATE leads
           SET whatsapp_sent = 1,
               followup_status = CASE WHEN followup_status = 'new' THEN 'contacted' ELSE followup_status END,
               card_wa_clicks = COALESCE(card_wa_clicks, 0) + 1,
               card_wa_last_at = ?,
               card_wa_last_by = ?,
               followup_outcome = ?
           WHERE id = ?`
        )
        .run(nowIso, actor.name, nextOutcome, lead.id);
    } else if (actionType === 'wa_text_click') {
      this.db
        .prepare(
          `UPDATE leads
           SET whatsapp_sent = 1,
               followup_status = CASE WHEN followup_status = 'new' THEN 'contacted' ELSE followup_status END,
               wa_text_clicks = COALESCE(wa_text_clicks, 0) + 1,
               wa_text_last_at = ?,
               wa_text_last_by = ?,
               followup_outcome = ?
           WHERE id = ?`
        )
        .run(nowIso, actor.name, nextOutcome, lead.id);
    } else {
      this.db
        .prepare('UPDATE leads SET whatsapp_sent = 1 WHERE id = ?')
        .run(lead.id);
    }
    this.syncLeadById(lead.id);
    this.insertFollowupActionLog({
      actor,
      recordSource: 'arcade',
      recordId: lead.id,
      guestName: lead.name,
      actionType,
      detail:
        detail ||
        (actionType === 'card_wa_click'
          ? 'Card + WA clicked'
          : actionType === 'send_reminder_click'
            ? 'Send Reminder clicked'
            : actionType === 'send_wishes_click'
              ? 'Christmas Wishes clicked'
              : 'WA Text clicked'),
    });
    return { ok: true };
  }

  updateFollowupRecord(
    source: 'register' | 'arcade',
    recordId: number,
    patch: {
      notes?: string;
      followupOutcome?: GuestFollowupOutcome;
      seats?: number;
      invitedBy?: string;
      needsTransport?: boolean;
      pickupArea?: string;
      transportPickupTime?: string;
      transportDriver?: string;
      transportStatus?: TransportArrangementStatus;
    },
    actor: TeamSessionUser
  ): { ok: true } | { ok: false; status: number; error: string } {
    const nowIso = new Date(this.now()).toISOString();

    if (source === 'register') {
      const sr = this.db
        .prepare('SELECT * FROM soul_registrations WHERE id = ?')
        .get(recordId) as unknown as PersistedSoulRegistrationRow | undefined;
      if (!sr) return { ok: false, status: 404, error: 'Registration not found.' };
      const isSgSoul =
        sr.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(sr.confirmation_code || '');
      const isRoshanTransport =
        this.isTransportCoordinator(actor) && Boolean(sr.needs_transport) && !isSgSoul;
      if (actor.role === 'followup' && sr.assigned_to_member_id !== actor.id && !isRoshanTransport) {
        return { ok: false, status: 403, error: 'You can only update guests assigned to you.' };
      }

      const prevNotes = sr.notes || '';
      const nextNotes = patch.notes !== undefined ? patch.notes.trim().slice(0, 500) : prevNotes;
      const notesChanged = patch.notes !== undefined && nextNotes !== prevNotes;

      const prevSeats = Math.max(1, Number(sr.member_count) || 1);
      const nextSeats =
        patch.seats !== undefined
          ? Math.min(50, Math.max(1, Math.round(patch.seats)))
          : prevSeats;
      const seatsChanged = patch.seats !== undefined && nextSeats !== prevSeats;

      const prevMemberName = (sr.member_name || '').trim();
      const nextMemberName =
        patch.invitedBy !== undefined
          ? patch.invitedBy.trim().slice(0, 100) ||
            (isSgSoul ? 'Singapore Guest Self Sign-Up' : GUEST_SIGNUP_DEFAULT_INVITER)
          : prevMemberName;
      const invitedByChanged = patch.invitedBy !== undefined && nextMemberName !== prevMemberName;

      const prevOutcome = this.normalizeFollowupOutcome(sr.followup_outcome);
      const nextOutcome =
        patch.followupOutcome !== undefined
          ? this.normalizeFollowupOutcome(patch.followupOutcome)
          : prevOutcome;
      const outcomeChanged = patch.followupOutcome !== undefined && nextOutcome !== prevOutcome;

      let nextRsvp = this.normalizeRsvpStatus(sr.rsvp_status);
      let nextRsvpAt = sr.rsvp_confirmed_at || '';
      if (outcomeChanged) {
        if (nextOutcome === 'will_come') {
          nextRsvp = 'confirmed';
          nextRsvpAt = nextRsvpAt || nowIso;
        } else if (nextOutcome === 'declined') {
          nextRsvp = 'declined';
        } else if (prevOutcome === 'will_come' || prevOutcome === 'declined') {
          nextRsvp = 'pending';
        }
      }

      const prevTransport = Boolean(sr.needs_transport);
      const hasLogisticsInput =
        patch.transportPickupTime !== undefined ||
        patch.transportDriver !== undefined ||
        patch.transportStatus !== undefined;
      const nextTransport =
        patch.needsTransport !== undefined
          ? patch.needsTransport
          : nextOutcome === 'needs_transport' || hasLogisticsInput
            ? true
            : prevTransport;
      const nextPickup =
        patch.pickupArea !== undefined
          ? patch.pickupArea.trim().slice(0, 120)
          : sr.pickup_area || '';
      const nextPickupTime =
        patch.transportPickupTime !== undefined
          ? patch.transportPickupTime.trim().slice(0, 60)
          : sr.transport_pickup_time || '';
      const nextDriver =
        patch.transportDriver !== undefined
          ? patch.transportDriver.trim().slice(0, 100)
          : sr.transport_driver || '';
      const prevTStatus = this.normalizeTransportStatus(sr.transport_status);
      let nextTStatus =
        patch.transportStatus !== undefined
          ? this.normalizeTransportStatus(patch.transportStatus)
          : prevTStatus;
      if (
        patch.transportStatus === undefined &&
        nextTransport &&
        nextTStatus === 'pending' &&
        (nextPickupTime || nextDriver)
      ) {
        nextTStatus = 'arranged';
      }
      if (!nextTransport) {
        nextTStatus = 'pending';
      }

      const transportChanged =
        (patch.needsTransport !== undefined && nextTransport !== prevTransport) ||
        (patch.pickupArea !== undefined && nextPickup !== (sr.pickup_area || '')) ||
        (patch.transportPickupTime !== undefined && nextPickupTime !== (sr.transport_pickup_time || '')) ||
        (patch.transportDriver !== undefined && nextDriver !== (sr.transport_driver || '')) ||
        nextTStatus !== prevTStatus;

      // Keep the guest's follow-up assignee intact; Roshan automatically sees all JB transport guests in his Transport Queue
      const nextAssigneeId = sr.assigned_to_member_id ?? null;
      const nextAssigneeName = sr.assigned_to_name || '';

      this.db
        .prepare(
          `UPDATE soul_registrations
           SET notes = ?,
               notes_updated_at = ?,
               notes_updated_by = ?,
               followup_outcome = ?,
               rsvp_status = ?,
               rsvp_confirmed_at = ?,
               member_count = ?,
               member_name = ?,
               needs_transport = ?,
               pickup_area = ?,
               transport_pickup_time = ?,
               transport_driver = ?,
               transport_status = ?,
               assigned_to_member_id = ?,
               assigned_to_name = ?
           WHERE id = ?`
        )
        .run(
          nextNotes,
          notesChanged ? nowIso : sr.notes_updated_at || '',
          notesChanged ? actor.name : sr.notes_updated_by || '',
          nextOutcome,
          nextRsvp,
          nextRsvpAt,
          nextSeats,
          nextMemberName,
          nextTransport ? 1 : 0,
          nextTransport ? nextPickup : '',
          nextTransport ? nextPickupTime : '',
          nextTransport ? nextDriver : '',
          nextTStatus,
          nextAssigneeId,
          nextAssigneeName,
          sr.id
        );
      this.syncSoulRegistrationById(sr.id);

      if (invitedByChanged) {
        const cleared =
          nextMemberName === GUEST_SIGNUP_DEFAULT_INVITER ||
          nextMemberName === 'Singapore Guest Self Sign-Up';
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'assigned',
          detail: cleared ? 'Cleared Invited by' : `Invited by → ${nextMemberName}`,
        });
      }

      if (seatsChanged) {
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'seats_updated',
          detail: `${prevSeats} → ${nextSeats} seats`,
        });
      }

      if (outcomeChanged) {
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'outcome_changed',
          detail: nextOutcome,
        });
      }
      if (notesChanged) {
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'note_saved',
          detail: nextNotes.slice(0, 140),
        });
      }
      if (transportChanged) {
        const parts: string[] = [];
        if (nextTransport) {
          if (nextPickup) parts.push(`Pickup: ${nextPickup}`);
          if (nextPickupTime) parts.push(`Time: ${nextPickupTime}`);
          if (nextDriver) parts.push(`Driver: ${nextDriver}`);
          parts.push(`Status: ${nextTStatus}`);
        }
        this.insertFollowupActionLog({
          actor,
          recordSource: 'register',
          recordId: sr.id,
          guestName: sr.soul_name,
          actionType: 'transport_updated',
          detail: nextTransport ? parts.join(' · ') : 'Removed transport',
        });
      }
      return { ok: true };
    }

    const lead = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(recordId) as unknown as RawLeadRow | undefined;
    if (!lead) return { ok: false, status: 404, error: 'Arcade lead not found.' };
    const isSgLead = /^singapore\b/i.test((lead.volunteer_name || '').trim());
    const isRoshanLeadTransport =
      this.isTransportCoordinator(actor) && Boolean(lead.needs_transport) && !isSgLead;
    if (actor.role === 'followup' && lead.assigned_to_member_id !== actor.id && !isRoshanLeadTransport) {
      return { ok: false, status: 403, error: 'You can only update guests assigned to you.' };
    }

    const prevNotes = lead.notes || '';
    const nextNotes = patch.notes !== undefined ? patch.notes.trim().slice(0, 500) : prevNotes;
    const notesChanged = patch.notes !== undefined && nextNotes !== prevNotes;

    const prevSeats = Math.max(1, Number(lead.member_count) || 1);
    const nextSeats =
      patch.seats !== undefined
        ? Math.min(50, Math.max(1, Math.round(patch.seats)))
        : prevSeats;
    const seatsChanged = patch.seats !== undefined && nextSeats !== prevSeats;

    const prevOutcome = this.normalizeFollowupOutcome(lead.followup_outcome);
    const nextOutcome =
      patch.followupOutcome !== undefined
        ? this.normalizeFollowupOutcome(patch.followupOutcome)
        : prevOutcome;
    const outcomeChanged = patch.followupOutcome !== undefined && nextOutcome !== prevOutcome;

    let nextRsvp = this.normalizeRsvpStatus(lead.rsvp_status);
    let nextRsvpAt = lead.rsvp_confirmed_at || '';
    if (outcomeChanged) {
      if (nextOutcome === 'will_come') {
        nextRsvp = 'confirmed';
        nextRsvpAt = nextRsvpAt || nowIso;
      } else if (nextOutcome === 'declined') {
        nextRsvp = 'declined';
      } else if (prevOutcome === 'will_come' || prevOutcome === 'declined') {
        nextRsvp = 'pending';
      }
    }

    const prevTransport = Boolean(lead.needs_transport);
    const hasLogisticsInput =
      patch.transportPickupTime !== undefined ||
      patch.transportDriver !== undefined ||
      patch.transportStatus !== undefined;
    const nextTransport =
      patch.needsTransport !== undefined
        ? patch.needsTransport
        : nextOutcome === 'needs_transport' || hasLogisticsInput
          ? true
          : prevTransport;
    const nextPickup =
      patch.pickupArea !== undefined
        ? patch.pickupArea.trim().slice(0, 120)
        : lead.pickup_area || '';
    const nextPickupTime =
      patch.transportPickupTime !== undefined
        ? patch.transportPickupTime.trim().slice(0, 60)
        : lead.transport_pickup_time || '';
    const nextDriver =
      patch.transportDriver !== undefined
        ? patch.transportDriver.trim().slice(0, 100)
        : lead.transport_driver || '';
    const prevTStatus = this.normalizeTransportStatus(lead.transport_status);
    let nextTStatus =
      patch.transportStatus !== undefined
        ? this.normalizeTransportStatus(patch.transportStatus)
        : prevTStatus;
    if (
      patch.transportStatus === undefined &&
      nextTransport &&
      nextTStatus === 'pending' &&
      (nextPickupTime || nextDriver)
    ) {
      nextTStatus = 'arranged';
    }
    if (!nextTransport) {
      nextTStatus = 'pending';
    }

    const transportChanged =
      (patch.needsTransport !== undefined && nextTransport !== prevTransport) ||
      (patch.pickupArea !== undefined && nextPickup !== (lead.pickup_area || '')) ||
      (patch.transportPickupTime !== undefined && nextPickupTime !== (lead.transport_pickup_time || '')) ||
      (patch.transportDriver !== undefined && nextDriver !== (lead.transport_driver || '')) ||
      nextTStatus !== prevTStatus;

    const nextAssigneeId = lead.assigned_to_member_id ?? null;
    const nextAssigneeName = lead.assigned_to_name || '';

    this.db
      .prepare(
        `UPDATE leads
         SET notes = ?,
             notes_updated_at = ?,
             notes_updated_by = ?,
             followup_outcome = ?,
             rsvp_status = ?,
             rsvp_confirmed_at = ?,
             member_count = ?,
             needs_transport = ?,
             pickup_area = ?,
             transport_pickup_time = ?,
             transport_driver = ?,
             transport_status = ?,
             assigned_to_member_id = ?,
             assigned_to_name = ?
         WHERE id = ?`
      )
      .run(
        nextNotes,
        notesChanged ? nowIso : lead.notes_updated_at || '',
        notesChanged ? actor.name : lead.notes_updated_by || '',
        nextOutcome,
        nextRsvp,
        nextRsvpAt,
        nextSeats,
        nextTransport ? 1 : 0,
        nextTransport ? nextPickup : '',
        nextTransport ? nextPickupTime : '',
        nextTransport ? nextDriver : '',
        nextTStatus,
        nextAssigneeId,
        nextAssigneeName,
        lead.id
      );
    this.syncLeadById(lead.id);

    if (seatsChanged) {
      this.insertFollowupActionLog({
        actor,
        recordSource: 'arcade',
        recordId: lead.id,
        guestName: lead.name,
        actionType: 'seats_updated',
        detail: `${prevSeats} → ${nextSeats} seats`,
      });
    }

    if (outcomeChanged) {
      this.insertFollowupActionLog({
        actor,
        recordSource: 'arcade',
        recordId: lead.id,
        guestName: lead.name,
        actionType: 'outcome_changed',
        detail: nextOutcome,
      });
    }
    if (notesChanged) {
      this.insertFollowupActionLog({
        actor,
        recordSource: 'arcade',
        recordId: lead.id,
        guestName: lead.name,
        actionType: 'note_saved',
        detail: nextNotes.slice(0, 140),
      });
    }
    if (transportChanged) {
      const parts: string[] = [];
      if (nextTransport) {
        if (nextPickup) parts.push(`Pickup: ${nextPickup}`);
        if (nextPickupTime) parts.push(`Time: ${nextPickupTime}`);
        if (nextDriver) parts.push(`Driver: ${nextDriver}`);
        parts.push(`Status: ${nextTStatus}`);
      }
      this.insertFollowupActionLog({
        actor,
        recordSource: 'arcade',
        recordId: lead.id,
        guestName: lead.name,
        actionType: 'transport_updated',
        detail: nextTransport ? parts.join(' · ') : 'Removed transport',
      });
    }
    return { ok: true };
  }

  createTeamUser(input: {
    name: string;
    passcode: string;
    role?: TeamUserRole;
  }):
    | { ok: true; user: TeamMemberRecord }
    | { ok: false; status: number; error: string } {
    const name = input.name.trim();
    if (!name || name.length > 60) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter the team member name (1–60 characters).',
      };
    }

    const rawPasscode = input.passcode.trim();
    if (!isValidPasscodeFormat(rawPasscode)) {
      return {
        ok: false,
        status: 400,
        error: 'Passcode must be 4–24 letters or numbers (e.g. AK2708).',
      };
    }

    if (
      verifyTeamPin(rawPasscode) ||
      verifyTeamPin(normalizePasscode(rawPasscode)) ||
      verifyTeamPin(rawPasscode.toLowerCase()) ||
      verifySgAdminPin(rawPasscode) ||
      verifySgAdminPin(normalizePasscode(rawPasscode)) ||
      verifySgAdminPin(rawPasscode.toLowerCase())
    ) {
      return {
        ok: false,
        status: 409,
        error: 'Choose a personal passcode different from the Master or Singapore Admin PIN.',
      };
    }

    const digest = computePasscodeDigest(rawPasscode);
    const collision = this.db
      .prepare('SELECT id FROM team_users WHERE passcode_digest = ?')
      .get(digest) as { id: number } | undefined;
    if (collision) {
      return {
        ok: false,
        status: 409,
        error: 'That passcode is already assigned to another team member. Please pick a unique code.',
      };
    }

    const hash = hashPasscodeScrypt(rawPasscode);
    const role: TeamUserRole = this.normalizeTeamRole(input.role);
    const createdAt = new Date(this.now()).toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO team_users (
           name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
         ) VALUES (?, ?, ?, ?, 1, ?, '')`
      )
      .run(name, role, digest, hash, createdAt);

    const newId = Number(info.lastInsertRowid);
    this.syncTeamUserById(newId);
    const created = this.getTeamUserById(newId);
    if (!created) {
      return { ok: false, status: 500, error: 'Failed to load created team member.' };
    }
    return { ok: true, user: created };
  }

  updateTeamUser(
    id: number,
    patch: {
      name?: string;
      role?: TeamUserRole;
      active?: boolean;
      passcode?: string;
    }
  ):
    | { ok: true; user: TeamMemberRecord }
    | { ok: false; status: number; error: string } {
    const existing = this.db
      .prepare(
        `SELECT id, name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
         FROM team_users
         WHERE id = ?`
      )
      .get(id) as unknown as PersistedTeamUserRow | undefined;

    if (!existing) {
      return { ok: false, status: 404, error: 'Team member not found.' };
    }

    let nextName = existing.name;
    if (patch.name !== undefined) {
      const trimmedName = patch.name.trim();
      if (!trimmedName || trimmedName.length > 60) {
        return {
          ok: false,
          status: 400,
          error: 'Please enter a valid team member name (1–60 characters).',
        };
      }
      nextName = trimmedName;
    }

    const nextRole: TeamUserRole =
      patch.role !== undefined
        ? this.normalizeTeamRole(patch.role)
        : this.normalizeTeamRole(existing.role);

    const nextActive =
      patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0;

    let nextDigest = existing.passcode_digest;
    let nextHash = existing.passcode_hash;
    if (patch.passcode !== undefined) {
      const rawPasscode = patch.passcode.trim();
      if (!isValidPasscodeFormat(rawPasscode)) {
        return {
          ok: false,
          status: 400,
          error: 'Passcode must be 4–24 letters or numbers (e.g. AK2708).',
        };
      }
      if (
        verifyTeamPin(rawPasscode) ||
        verifyTeamPin(normalizePasscode(rawPasscode)) ||
        verifyTeamPin(rawPasscode.toLowerCase()) ||
        verifySgAdminPin(rawPasscode) ||
        verifySgAdminPin(normalizePasscode(rawPasscode)) ||
        verifySgAdminPin(rawPasscode.toLowerCase())
      ) {
        return {
          ok: false,
          status: 409,
          error: 'Choose a personal passcode different from the Master Team PIN.',
        };
      }
      const candidateDigest = computePasscodeDigest(rawPasscode);
      const collision = this.db
        .prepare('SELECT id FROM team_users WHERE passcode_digest = ? AND id != ?')
        .get(candidateDigest, id) as { id: number } | undefined;
      if (collision) {
        return {
          ok: false,
          status: 409,
          error: 'That passcode is already assigned to another team member. Please pick a unique code.',
        };
      }
      nextDigest = candidateDigest;
      nextHash = hashPasscodeScrypt(rawPasscode);
    }

    this.db
      .prepare(
        `UPDATE team_users
         SET name = ?, role = ?, passcode_digest = ?, passcode_hash = ?, active = ?
         WHERE id = ?`
      )
      .run(nextName, nextRole, nextDigest, nextHash, nextActive, id);

    this.syncTeamUserById(id);
    const updated = this.getTeamUserById(id);
    if (!updated) {
      return { ok: false, status: 500, error: 'Failed to load updated team member.' };
    }
    return { ok: true, user: updated };
  }

  deleteTeamUser(id: number): boolean {
    const res = this.db.prepare('DELETE FROM team_users WHERE id = ?').run(id);
    if (Number(res.changes) > 0) {
      this.syncDeleteTeamUser(id);
      return true;
    }
    return false;
  }

  private toTeamMemberRecord(row: PersistedTeamUserRow): TeamMemberRecord {
    return {
      id: row.id,
      name: row.name,
      role: this.normalizeTeamRole(row.role),
      active: Boolean(row.active),
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at || '',
    };
  }

  private generateUniqueBoothVoucherCode(): string {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    for (let attempt = 0; attempt < 25; attempt += 1) {
      let suffix = '';
      const bytes = crypto.randomBytes(4);
      for (let i = 0; i < 4; i += 1) {
        suffix += alphabet[bytes[i]! % alphabet.length];
      }
      const candidate = `VIP-${suffix}`;
      const exists = this.db
        .prepare('SELECT id FROM booth_winners WHERE voucher_code = ?')
        .get(candidate);
      if (!exists) return candidate;
    }
    return `VIP-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  private toBoothWinnerRecord(
    row: PersistedBoothWinnerRow,
    settings: EventSettings,
    publicBaseUrl: string
  ): BoothWinnerRecord {
    const cleanBase = publicBaseUrl.replace(/\/+$/, '');
    const friendInviteUrl = `${cleanBase}/?invitedBy=${encodeURIComponent(
      row.member_name
    )}&vip=${encodeURIComponent(row.friend_name)}&booth=${encodeURIComponent(row.voucher_code)}`;
    const formattedDate = formatReadableEventDate(settings.eventDateIso);
    const seatLabel =
      row.seats_reserved <= 1
        ? '1 Reserved VIP Seat'
        : `${row.seats_reserved} Reserved VIP Seats`;

    const friendMessage = [
      `Hey ${row.friend_name}! 🎄`,
      `I just played the Christmas Booth game at *${settings.churchName}* and won *${seatLabel} + a ${settings.giftDescription}* specially for you for our *${settings.eventTitle}*!`,
      '',
      `📅 ${formattedDate}`,
      `📍 ${settings.venueName} (${settings.venueAddress})`,
      '',
      `🎟 Open your personal VIP Invitation & play our Christmas Arcade anytime:`,
      friendInviteUrl,
      '',
      `I also have your physical gift token & invitation card for you—would love to host you! ✨`,
    ].join('\n');

    let friendWhatsappUrl = `https://wa.me/?text=${encodeURIComponent(friendMessage)}`;
    if (row.friend_phone.trim()) {
      const friendPhoneCheck = normalizePhoneForWhatsApp(
        row.friend_phone,
        settings.defaultCountryCode || '60'
      );
      if (friendPhoneCheck.valid && friendPhoneCheck.normalizedPhone) {
        friendWhatsappUrl = `https://wa.me/${friendPhoneCheck.normalizedPhone}?text=${encodeURIComponent(
          friendMessage
        )}`;
      }
    }

    const memberFollowupMessage = [
      `Hi ${row.member_name}! 🙌`,
      `Thank you for playing at our *${settings.churchName}* Christmas Booth and winning *${seatLabel}* (Voucher *${row.voucher_code}*) for your ${row.relationship.toLowerCase()} *${row.friend_name}*!`,
      '',
      `Here is ${row.friend_name}'s personal VIP invitation link you can forward anytime:`,
      friendInviteUrl,
      '',
      `Praying with you as you bring ${row.friend_name} to *${settings.eventTitle}* (${formattedDate})! 🎄✨`,
    ].join('\n');

    const memberFollowupWhatsappUrl = `https://wa.me/${row.normalized_phone}?text=${encodeURIComponent(
      memberFollowupMessage
    )}`;

    return {
      id: row.id,
      voucherCode: row.voucher_code,
      memberName: row.member_name,
      memberPhone: row.member_phone,
      normalizedPhone: row.normalized_phone,
      friendName: row.friend_name,
      relationship: (['Friend', 'Family', 'Colleague', 'Neighbor'].includes(row.relationship)
        ? row.relationship
        : 'Friend') as BoothRelationship,
      seatsReserved: Math.max(1, Number(row.seats_reserved) || 1),
      friendPhone: row.friend_phone || '',
      gamePlayed: row.game_played as BoothGameId,
      score: Number(row.score) || 0,
      tokenHandedOut: Boolean(row.token_handed_out),
      whatsappSent: Boolean(row.whatsapp_sent),
      friendOpened: Boolean(row.friend_opened),
      notes: row.notes || '',
      createdAt: row.created_at,
      friendInviteUrl,
      friendWhatsappUrl,
      memberFollowupWhatsappUrl,
    };
  }

  createBoothWinner(
    input: BoothWinnerSubmissionInput,
    publicBaseUrl: string
  ):
    | { ok: true; winner: BoothWinnerRecord; created: boolean }
    | { ok: false; status: number; error: string } {
    const memberName = input.memberName.trim();
    if (!memberName || memberName.length > 80) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter your name (1–80 characters).',
      };
    }

    const friendName = input.friendName.trim();
    if (!friendName || friendName.length > 80) {
      return {
        ok: false,
        status: 400,
        error: "Please enter the friend or family member's name you are winning this seat for.",
      };
    }

    const phoneResult = normalizePhoneForWhatsApp(input.memberPhone, input.countryCode || '60');
    if (!phoneResult.valid) {
      return {
        ok: false,
        status: 400,
        error: phoneResult.error || 'Please enter a valid mobile number.',
      };
    }

    const settings = this.getSettings();
    const existingByClientReq = this.db
      .prepare('SELECT * FROM booth_winners WHERE client_request_id = ?')
      .get(input.clientRequestId) as unknown as PersistedBoothWinnerRow | undefined;

    if (existingByClientReq) {
      return {
        ok: true,
        winner: this.toBoothWinnerRecord(existingByClientReq, settings, publicBaseUrl),
        created: false,
      };
    }

    const voucherCode = this.generateUniqueBoothVoucherCode();
    const seatsReserved = Math.min(10, Math.max(1, Math.round(Number(input.seatsReserved) || 1)));
    const relationship: BoothRelationship = ['Friend', 'Family', 'Colleague', 'Neighbor'].includes(
      input.relationship
    )
      ? input.relationship
      : 'Friend';
    const friendPhone = (input.friendPhone || '').trim().slice(0, 30);
    const createdAt = new Date(this.now()).toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO booth_winners (
           client_request_id, voucher_code, member_name, member_phone,
           normalized_phone, friend_name, relationship, seats_reserved,
           friend_phone, game_played, score, token_handed_out,
           whatsapp_sent, friend_opened, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, '', ?)`
      )
      .run(
        input.clientRequestId,
        voucherCode,
        memberName,
        input.memberPhone.trim(),
        phoneResult.normalizedPhone,
        friendName,
        relationship,
        seatsReserved,
        friendPhone,
        input.gamePlayed,
        Math.max(0, Math.round(input.score || 0)),
        createdAt
      );

    const newId = Number(info.lastInsertRowid);
    this.syncBoothWinnerById(newId);

    const createdRow = this.db
      .prepare('SELECT * FROM booth_winners WHERE id = ?')
      .get(newId) as unknown as PersistedBoothWinnerRow;

    return {
      ok: true,
      winner: this.toBoothWinnerRecord(createdRow, settings, publicBaseUrl),
      created: true,
    };
  }

  getBoothWinnerByVoucher(voucherCode: string, publicBaseUrl: string): BoothWinnerRecord | null {
    const cleanCode = voucherCode.trim().toUpperCase();
    if (!cleanCode) return null;
    const row = this.db
      .prepare('SELECT * FROM booth_winners WHERE UPPER(voucher_code) = ?')
      .get(cleanCode) as unknown as PersistedBoothWinnerRow | undefined;
    if (!row) return null;
    return this.toBoothWinnerRecord(row, this.getSettings(), publicBaseUrl);
  }

  patchBoothWinnerByVoucher(
    voucherCode: string,
    patch: { tokenHandedOut?: boolean; whatsappSent?: boolean; friendOpened?: boolean },
    publicBaseUrl: string
  ): BoothWinnerRecord | null {
    const cleanCode = voucherCode.trim().toUpperCase();
    if (!cleanCode) return null;
    const row = this.db
      .prepare('SELECT * FROM booth_winners WHERE UPPER(voucher_code) = ?')
      .get(cleanCode) as unknown as PersistedBoothWinnerRow | undefined;
    if (!row) return null;

    const nextToken =
      patch.tokenHandedOut !== undefined
        ? patch.tokenHandedOut
          ? 1
          : 0
        : row.token_handed_out;
    const nextWa =
      patch.whatsappSent !== undefined ? (patch.whatsappSent ? 1 : 0) : row.whatsapp_sent;
    const nextOpened =
      patch.friendOpened !== undefined ? (patch.friendOpened ? 1 : 0) : row.friend_opened;

    this.db
      .prepare(
        `UPDATE booth_winners
         SET token_handed_out = ?, whatsapp_sent = ?, friend_opened = ?
         WHERE id = ?`
      )
      .run(nextToken, nextWa, nextOpened, row.id);

    this.syncBoothWinnerById(row.id);

    const updated = this.db
      .prepare('SELECT * FROM booth_winners WHERE id = ?')
      .get(row.id) as unknown as PersistedBoothWinnerRow;
    return this.toBoothWinnerRecord(updated, this.getSettings(), publicBaseUrl);
  }

  getBoothPublicSummary(): BoothPublicSummaryResponse {
    const agg = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total_members,
           COALESCE(SUM(seats_reserved), 0) AS total_seats,
           COALESCE(SUM(token_handed_out), 0) AS tokens_handed
         FROM booth_winners`
      )
      .get() as {
      total_members: number;
      total_seats: number;
      tokens_handed: number;
    };

    const recentRows = this.db
      .prepare('SELECT * FROM booth_winners ORDER BY id DESC LIMIT 12')
      .all() as unknown as PersistedBoothWinnerRow[];

    return {
      totalMembersPlayed: Number(agg.total_members) || 0,
      totalNewSoulSeats: Number(agg.total_seats) || 0,
      tokensHandedOut: Number(agg.tokens_handed) || 0,
      recentWinners: recentRows.map((r) => ({
        voucherCode: r.voucher_code,
        memberName: formatBoardName(r.member_name),
        friendName: r.friend_name,
        relationship: (['Friend', 'Family', 'Colleague', 'Neighbor'].includes(r.relationship)
          ? r.relationship
          : 'Friend') as BoothRelationship,
        seatsReserved: Math.max(1, Number(r.seats_reserved) || 1),
        gamePlayed: r.game_played as BoothGameId,
        score: Number(r.score) || 0,
        createdAt: r.created_at,
      })),
    };
  }

  listBoothWinners(publicBaseUrl: string): BoothWinnersResponse {
    const settings = this.getSettings();
    const rows = this.db
      .prepare('SELECT * FROM booth_winners ORDER BY id DESC')
      .all() as unknown as PersistedBoothWinnerRow[];

    const byGame: Record<BoothGameId, number> = {
      'star-plinko': 0,
      'wise-gifts': 0,
      'blessing-basket': 0,
      'tree-light': 0,
    };
    const byRelationship: Record<string, number> = {};
    let totalNewSoulSeats = 0;
    let tokensHandedOut = 0;
    let whatsappSentCount = 0;
    let friendsOpenedCount = 0;

    const winners = rows.map((row) => {
      const record = this.toBoothWinnerRecord(row, settings, publicBaseUrl);
      totalNewSoulSeats += record.seatsReserved;
      if (record.tokenHandedOut) tokensHandedOut += 1;
      if (record.whatsappSent) whatsappSentCount += 1;
      if (record.friendOpened) friendsOpenedCount += 1;
      if (byGame[record.gamePlayed] !== undefined) {
        byGame[record.gamePlayed] += 1;
      }
      byRelationship[record.relationship] = (byRelationship[record.relationship] || 0) + 1;
      return record;
    });

    const stats: BoothWinnersStats = {
      totalMembersPlayed: winners.length,
      totalNewSoulSeats,
      tokensHandedOut,
      whatsappSentCount,
      friendsOpenedCount,
      byGame,
      byRelationship,
    };

    return { winners, stats };
  }

  patchBoothWinnerById(
    id: number,
    patch: BoothWinnerPatchInput,
    publicBaseUrl: string
  ): BoothWinnerRecord | null {
    const existing = this.db
      .prepare('SELECT * FROM booth_winners WHERE id = ?')
      .get(id) as unknown as PersistedBoothWinnerRow | undefined;
    if (!existing) return null;

    const nextToken =
      patch.tokenHandedOut !== undefined
        ? patch.tokenHandedOut
          ? 1
          : 0
        : existing.token_handed_out;
    const nextWa =
      patch.whatsappSent !== undefined
        ? patch.whatsappSent
          ? 1
          : 0
        : existing.whatsapp_sent;
    const nextOpened =
      patch.friendOpened !== undefined
        ? patch.friendOpened
          ? 1
          : 0
        : existing.friend_opened;
    const nextNotes =
      patch.notes !== undefined ? patch.notes.trim().slice(0, 1000) : existing.notes;
    const nextSeats =
      patch.seatsReserved !== undefined
        ? Math.min(10, Math.max(1, Math.round(patch.seatsReserved)))
        : existing.seats_reserved;

    this.db
      .prepare(
        `UPDATE booth_winners
         SET token_handed_out = ?, whatsapp_sent = ?, friend_opened = ?, notes = ?, seats_reserved = ?
         WHERE id = ?`
      )
      .run(nextToken, nextWa, nextOpened, nextNotes, nextSeats, id);

    this.syncBoothWinnerById(id);

    const updated = this.db
      .prepare('SELECT * FROM booth_winners WHERE id = ?')
      .get(id) as unknown as PersistedBoothWinnerRow;
    return this.toBoothWinnerRecord(updated, this.getSettings(), publicBaseUrl);
  }

  /* ==========================================================================
     /register, /present (King of Glory Crown), and /admin Unified Console
     ========================================================================== */

  private generateUniqueSoulConfirmationCode(prefix: 'CROWN' | 'KOG' | 'SG' | 'WALK' = 'CROWN'): string {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    for (let attempt = 0; attempt < 12; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) {
        suffix += alphabet[crypto.randomInt(0, alphabet.length)];
      }
      const candidate = `${prefix}-${suffix}`;
      const clash = this.db
        .prepare('SELECT 1 FROM soul_registrations WHERE confirmation_code = ?')
        .get(candidate);
      if (!clash) return candidate;
    }
    return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  private resolveSoulPersonType(row: PersistedSoulRegistrationRow): SoulPersonType {
    if (
      row.person_type === 'church_member' ||
      row.person_type === 'invited_guest' ||
      row.person_type === 'direct_guest'
    ) {
      return row.person_type;
    }
    const isGuestZone =
      row.church_zone === GUEST_SIGNUP_ZONE || row.church_zone === SG_GUEST_SIGNUP_ZONE;
    if (row.notes === MEMBER_SELF_NOTE) {
      return 'church_member';
    }
    if (
      !isGuestZone &&
      row.member_normalized_phone &&
      row.member_normalized_phone === row.soul_normalized_phone &&
      row.member_name.trim().toLowerCase() === row.soul_name.trim().toLowerCase()
    ) {
      return 'church_member';
    }
    if (isGuestZone) {
      return 'direct_guest';
    }
    return 'invited_guest';
  }

  private toSoulRegistrationRecord(
    row: PersistedSoulRegistrationRow,
    settings: EventSettings,
    publicBaseUrl: string
  ): SoulRegistrationRecord {
    const readableDate = formatReadableEventDate(settings.eventDateIso);
    const cleanBase = publicBaseUrl.replace(/\/+$/, '');
    const guestInviteLink = `${cleanBase}/?invitedBy=${encodeURIComponent(row.member_name)}&vip=${encodeURIComponent(row.soul_name)}`;
    const seatsLabel =
      row.member_count > 1 ? `${row.member_count} reserved VIP seats` : '1 reserved VIP seat';
    const personType = this.resolveSoulPersonType(row);
    const isGuestSignup = personType === 'direct_guest';
    const isMemberSelfSeat = personType === 'church_member';

    const needsTransport = Boolean(row.needs_transport);
    const pickupArea = (row.pickup_area || '').trim();
    const transportNote = needsTransport
      ? `\n\n🚐 *Transport Arrangement:* We noted that you need transport${pickupArea ? ` (Pickup: ${pickupArea})` : ''} — our church team will coordinate your pickup time with you soon!`
      : '';

    const isSgGuest = row.church_zone === SG_GUEST_SIGNUP_ZONE;
    const baseSoulMessage = isGuestSignup
      ? (isSgGuest ? buildSgGuestConfirmationMessage : buildGuestConfirmationMessage)({
          guestName: row.soul_name,
          seats: Math.max(1, Number(row.member_count) || 1),
          confirmationCode: row.confirmation_code,
        })
      : isMemberSelfSeat
        ? `Hi ${row.soul_name}! 🎄✨\n\n` +
          `Thank you for reserving *${seatsLabel}* for *${settings.eventTitle}* at *${settings.churchName}* (${row.church_zone})!\n\n` +
          `📅 *Date & Time:* ${readableDate}\n` +
          `📍 *Venue:* ${settings.venueName} (${settings.venueAddress})\n\n` +
          `We can't wait to celebrate Christmas with you! ✨`
        : `Hi ${row.soul_name}! 🎄✨\n\n` +
          `${row.member_name} from *${settings.churchName}* (${row.church_zone}) has registered *${seatsLabel}* for you at *${settings.eventTitle}*!\n\n` +
          `👑 *Reservation Code:* ${row.confirmation_code}\n` +
          `📅 *Date & Time:* ${readableDate}\n` +
          `📍 *Venue:* ${settings.venueName} (${settings.venueAddress})\n\n` +
          `🕹️ Preview the Christmas Arcade & E-Invitation here:\n${guestInviteLink}\n\n` +
          `We cannot wait to welcome you this Christmas!`;
    const soulMessage = `${baseSoulMessage}${transportNote}`;

    const memberMessage =
      `Hi ${row.member_name}! 👑🎄\n\n` +
      `Thank you for registering *${row.soul_name}* (${row.member_count} pax · ${row.church_zone}) for *${settings.eventTitle}* at *${settings.churchName}*!\n\n` +
      `Reservation Code: *${row.confirmation_code}*\n` +
      `📅 ${readableDate} · 📍 ${settings.venueName}\n\n` +
      `Every soul adds a jewel to the King of Glory Crown! See you this Christmas! ✨`;

    return {
      id: row.id,
      confirmationCode: row.confirmation_code,
      personType,
      memberName: row.member_name,
      memberPhone: row.member_phone,
      memberNormalizedPhone: row.member_normalized_phone,
      churchZone: row.church_zone,
      soulName: row.soul_name,
      memberCount: Math.max(1, Number(row.member_count) || 1),
      soulPhone: row.soul_phone,
      soulNormalizedPhone: row.soul_normalized_phone,
      address: row.address || '',
      needsTransport,
      pickupArea,
      attended: Boolean(row.attended),
      attendedAt: row.attended_at || '',
      whatsappSent: Boolean(row.whatsapp_sent),
      notes: row.notes || '',
      createdAt: row.created_at,
      soulWhatsappUrl: `https://wa.me/${row.soul_normalized_phone}?text=${encodeURIComponent(soulMessage)}`,
      // Guest self sign-ups and member-self rows do not need a separate inviter WhatsApp link.
      memberWhatsappUrl:
        row.member_normalized_phone && !isMemberSelfSeat
          ? `https://wa.me/${row.member_normalized_phone}?text=${encodeURIComponent(memberMessage)}`
          : '',
    };
  }

  /**
   * /reserve church member seat + souls/friends batch reservation.
   * Atomically inserts 1 row for the church member's own seat(s) (when includeSelf is true)
   * plus 1 row per invited soul/friend into soul_registrations, so /admin, CSV export,
   * PostgreSQL persistence, and /present Crown tracking all work out of the box.
   */
  createMemberReservation(
    input: MemberReserveInput
  ):
    | {
        ok: true;
        reservation: MemberReserveResult;
        crownStatus: CrownStatusResponse;
        created: boolean;
      }
    | { ok: false; status: number; error: string } {
    const memberName = (input.memberName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (memberName.length < 2) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter your name (at least 2 characters).',
      };
    }

    const churchZone = (input.churchZone || '').trim().slice(0, 80) || MEMBER_RESERVE_DEFAULT_ZONE;

    const settings = this.getSettings();
    const defaultCc = input.countryCode || settings.defaultCountryCode || '60';
    const memberPhoneRaw = (input.memberPhone || '').trim().slice(0, 30);
    const memberPhoneRes = normalizePhoneForWhatsApp(memberPhoneRaw, defaultCc);
    if (!memberPhoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: memberPhoneRes.error || 'Please enter a valid WhatsApp / mobile number.',
      };
    }

    const includeSelf = Boolean(input.includeSelf);
    const maxSeats = KING_OF_GLORY_INVITE.maxSeatsPerRegistration;
    const memberSeats = includeSelf ? Math.round(Number(input.memberSeats ?? 1)) : 0;
    if (includeSelf && (!Number.isFinite(memberSeats) || memberSeats < 1 || memberSeats > maxSeats)) {
      return {
        ok: false,
        status: 400,
        error: `Please choose between 1 and ${maxSeats} seats for yourself.`,
      };
    }

    const rawSouls = Array.isArray(input.souls) ? input.souls : [];
    if (rawSouls.length > 20) {
      return {
        ok: false,
        status: 400,
        error: 'You can add up to 20 souls or friends per submission.',
      };
    }

    interface PlannedRow {
      clientRequestId: string;
      existingId?: number;
      personType: SoulPersonType;
      soulName: string;
      soulPhoneRaw: string;
      soulNormalizedPhone: string;
      seats: number;
      notes: string;
    }

    const batchId =
      (input.clientRequestId || '').trim().slice(0, 64) || `mres-${crypto.randomUUID()}`;
    const plannedRows: PlannedRow[] = [];

    if (includeSelf) {
      plannedRows.push({
        clientRequestId: `${batchId}-self`,
        personType: 'church_member',
        soulName: memberName,
        soulPhoneRaw: memberPhoneRaw,
        soulNormalizedPhone: memberPhoneRes.normalizedPhone,
        seats: memberSeats,
        notes: MEMBER_SELF_NOTE,
      });
    }

    for (let i = 0; i < rawSouls.length; i++) {
      const s = rawSouls[i];
      const name = (s?.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const phoneRaw = (s?.phone || '').trim().slice(0, 30);
      if (name.length < 2) {
        return {
          ok: false,
          status: 400,
          error: `Please enter the name for Soul / Friend #${i + 1} (at least 2 characters).`,
        };
      }
      const phoneRes = normalizePhoneForWhatsApp(phoneRaw, defaultCc);
      if (!phoneRes.valid) {
        return {
          ok: false,
          status: 400,
          error: `Please enter a valid mobile number for ${name}.`,
        };
      }
      const seats = Math.round(Number(s?.seats ?? 1));
      if (!Number.isFinite(seats) || seats < 1 || seats > maxSeats) {
        return {
          ok: false,
          status: 400,
          error: `Please choose between 1 and ${maxSeats} seats for ${name}.`,
        };
      }
      const existingId =
        typeof s?.id === 'number' && Number.isInteger(s.id) && s.id > 0 ? s.id : undefined;
      plannedRows.push({
        clientRequestId: `${batchId}-soul-${i}`,
        existingId,
        personType: 'invited_guest',
        soulName: name,
        soulPhoneRaw: phoneRaw,
        soulNormalizedPhone: phoneRes.normalizedPhone,
        seats,
        notes: MEMBER_SOUL_NOTE,
      });
    }

    if (plannedRows.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'Please reserve your own seat or add at least one soul / friend.',
      };
    }

    const buildResult = (rows: PersistedSoulRegistrationRow[]): MemberReserveResult => {
      const entries: MemberReservedEntry[] = rows.map((row) => {
        const isSelf = this.resolveSoulPersonType(row) === 'church_member';
        const seats = Math.max(1, Number(row.member_count) || 1);
        return {
          id: row.id,
          name: row.soul_name,
          phone: row.soul_phone,
          seats,
          isSelf,
          whatsappInviteUrl: isSelf
            ? undefined
            : `https://wa.me/${row.soul_normalized_phone}?text=${encodeURIComponent(
                buildMemberFriendInviteMessage({
                  friendName: row.soul_name,
                  memberName: row.member_name,
                  seats,
                })
              )}`,
        };
      });
      const selfSeatsSum = entries.filter((e) => e.isSelf).reduce((s, e) => s + e.seats, 0);
      const soulsSeatsSum = entries.filter((e) => !e.isSelf).reduce((s, e) => s + e.seats, 0);
      const first = rows[0];
      return {
        memberName: first?.member_name || memberName,
        memberPhone: first?.member_phone || memberPhoneRaw,
        churchZone: first?.church_zone || churchZone,
        totalSeats: selfSeatsSum + soulsSeatsSum,
        memberSeats: selfSeatsSum,
        soulsSeats: soulsSeatsSum,
        entries,
        createdAt: first?.created_at || new Date(this.now()).toISOString(),
      };
    };

    // Idempotency check for flaky network retries
    const placeholders = plannedRows.map(() => '?').join(', ');
    const existingRows = this.db
      .prepare(
        `SELECT * FROM soul_registrations WHERE client_request_id IN (${placeholders}) ORDER BY id ASC`
      )
      .all(...plannedRows.map((r) => r.clientRequestId)) as unknown as PersistedSoulRegistrationRow[];

    if (existingRows.length > 0) {
      return {
        ok: true,
        reservation: buildResult(existingRows),
        crownStatus: this.getCrownStatus(),
        created: false,
      };
    }

    const createdAt = new Date(this.now()).toISOString();
    const touchedIds: number[] = [];
    const extraSyncIds: number[] = [];
    let anyInserted = false;

    // Look up any existing reservations owned by this church member so returning members
    // update their family seats / invited guest details in place instead of creating duplicates.
    const ownedRows = this.db
      .prepare(
        `SELECT * FROM soul_registrations
         WHERE member_normalized_phone = ?
            OR (soul_normalized_phone = ? AND person_type = 'church_member')
         ORDER BY id ASC`
      )
      .all(
        memberPhoneRes.normalizedPhone,
        memberPhoneRes.normalizedPhone
      ) as unknown as PersistedSoulRegistrationRow[];

    let existingSelfRow: PersistedSoulRegistrationRow | undefined;
    const existingGuestById = new Map<number, PersistedSoulRegistrationRow>();
    const existingGuestByPhone = new Map<string, PersistedSoulRegistrationRow>();
    for (const r of ownedRows) {
      const pType = this.resolveSoulPersonType(r);
      if (pType === 'church_member') {
        existingSelfRow = r;
      } else if (pType === 'invited_guest' && r.member_normalized_phone === memberPhoneRes.normalizedPhone) {
        existingGuestById.set(r.id, r);
        if (r.soul_normalized_phone && !existingGuestByPhone.has(r.soul_normalized_phone)) {
          existingGuestByPhone.set(r.soul_normalized_phone, r);
        }
      }
    }

    const claimedGuestIds = new Set<number>();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const insertStmt = this.db.prepare(
        `INSERT INTO soul_registrations (
           client_request_id, confirmation_code, person_type, member_name, member_phone,
           member_normalized_phone, church_zone, soul_name, member_count,
           soul_phone, soul_normalized_phone, address, attended,
           attended_at, whatsapp_sent, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, '', 0, ?, ?)`
      );
      const updateSelfStmt = this.db.prepare(
        `UPDATE soul_registrations
         SET person_type = 'church_member',
             member_name = ?,
             member_phone = ?,
             member_normalized_phone = ?,
             church_zone = ?,
             soul_name = ?,
             member_count = ?,
             soul_phone = ?,
             soul_normalized_phone = ?
         WHERE id = ?`
      );
      const updateGuestStmt = this.db.prepare(
        `UPDATE soul_registrations
         SET person_type = 'invited_guest',
             member_name = ?,
             member_phone = ?,
             church_zone = ?,
             soul_name = ?,
             member_count = ?,
             soul_phone = ?,
             soul_normalized_phone = ?
         WHERE id = ?`
      );
      const updateMemberNameStmt = this.db.prepare(
        `UPDATE soul_registrations
         SET member_name = ?, member_phone = ?
         WHERE id = ?`
      );

      for (const row of plannedRows) {
        if (row.personType === 'church_member' && existingSelfRow) {
          updateSelfStmt.run(
            memberName,
            memberPhoneRaw,
            memberPhoneRes.normalizedPhone,
            churchZone,
            row.soulName,
            row.seats,
            row.soulPhoneRaw,
            row.soulNormalizedPhone,
            existingSelfRow.id
          );
          touchedIds.push(existingSelfRow.id);
          continue;
        }

        if (row.personType === 'invited_guest') {
          let matchedGuest: PersistedSoulRegistrationRow | undefined;
          if (row.existingId !== undefined) {
            const byId = existingGuestById.get(row.existingId);
            if (byId && !claimedGuestIds.has(byId.id)) {
              matchedGuest = byId;
            }
          }
          if (!matchedGuest) {
            const byPhone = existingGuestByPhone.get(row.soulNormalizedPhone);
            if (byPhone && !claimedGuestIds.has(byPhone.id)) {
              matchedGuest = byPhone;
            }
          }

          if (matchedGuest) {
            claimedGuestIds.add(matchedGuest.id);
            updateGuestStmt.run(
              memberName,
              memberPhoneRaw,
              churchZone,
              row.soulName,
              row.seats,
              row.soulPhoneRaw,
              row.soulNormalizedPhone,
              matchedGuest.id
            );
            touchedIds.push(matchedGuest.id);
            continue;
          }
        }

        const confirmationCode = this.generateUniqueSoulConfirmationCode('CROWN');
        const info = insertStmt.run(
          row.clientRequestId,
          confirmationCode,
          row.personType,
          memberName,
          memberPhoneRaw,
          memberPhoneRes.normalizedPhone,
          churchZone,
          row.soulName,
          row.seats,
          row.soulPhoneRaw,
          row.soulNormalizedPhone,
          row.notes,
          createdAt
        );
        anyInserted = true;
        touchedIds.push(Number(info.lastInsertRowid));
      }

      // Keep member_name in sync on any sibling rows owned by this member (e.g. if they fixed a typo in their name)
      const touchedSet = new Set(touchedIds);
      for (const sibling of ownedRows) {
        if (touchedSet.has(sibling.id)) continue;
        if (sibling.member_normalized_phone !== memberPhoneRes.normalizedPhone) continue;
        if (sibling.member_name !== memberName) {
          updateMemberNameStmt.run(memberName, memberPhoneRaw, sibling.id);
          extraSyncIds.push(sibling.id);
        }
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    for (const id of [...touchedIds, ...extraSyncIds]) {
      this.syncSoulRegistrationById(id);
    }

    const idPlaceholders = touchedIds.map(() => '?').join(', ');
    const affectedRows = this.db
      .prepare(`SELECT * FROM soul_registrations WHERE id IN (${idPlaceholders}) ORDER BY id ASC`)
      .all(...touchedIds) as unknown as PersistedSoulRegistrationRow[];

    return {
      ok: true,
      reservation: buildResult(affectedRows),
      crownStatus: this.getCrownStatus(),
      created: anyInserted,
    };
  }

  /**
   * Imports a past-event CSV into the private server-side `member_directory` table.
   * Strips Email/Amount/Status, filters to Johor Bahru (by default), deduplicates phones,
   * and flags bulk shared coordinator phones so public lookup never leaks group lists.
   */
  importMemberDirectoryCsv(
    csvText: string,
    locationFilter = 'JOHOR_BAHRU'
  ): MemberDirectoryImportResult {
    const settings = this.getSettings();
    const parsed = parseMemberDirectoryCsv(csvText, {
      locationFilter,
      defaultCountryCode: settings.defaultCountryCode || '60',
    });
    const importedAt = new Date(this.now()).toISOString();

    const rowsToPersist: PersistedMemberDirectoryRow[] = parsed.entries.map((e) => ({
      normalized_phone: e.normalizedPhone,
      name: e.name,
      default_seats: Math.max(1, Number(e.defaultSeats) || 1),
      shared: e.shared ? 1 : 0,
      imported_at: importedAt,
    }));

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec('DELETE FROM member_directory');
      const insertStmt = this.db.prepare(
        `INSERT INTO member_directory (normalized_phone, name, default_seats, shared, imported_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const r of rowsToPersist) {
        insertStmt.run(r.normalized_phone, r.name, r.default_seats, r.shared, r.imported_at);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.enqueueRemote(async (remote) => {
      if (remote.replaceMemberDirectory) {
        await remote.replaceMemberDirectory(rowsToPersist);
      }
    });

    return {
      totalRowsRead: parsed.totalRowsRead,
      locationFilteredOut: parsed.locationFilteredOut,
      invalidRowsSkipped: parsed.invalidRowsSkipped,
      duplicatesRemoved: parsed.duplicatesRemoved,
      sharedPhonesFlagged: parsed.sharedPhonesFlagged,
      importedContacts: rowsToPersist.filter((r) => r.shared === 0).length,
      lastImportedAt: importedAt,
    };
  }

  getMemberDirectoryStatus(): MemberDirectoryStatus {
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN shared = 0 THEN 1 ELSE 0 END), 0) AS active_cnt,
           COALESCE(SUM(CASE WHEN shared = 1 THEN 1 ELSE 0 END), 0) AS shared_cnt,
           COALESCE(MAX(imported_at), '') AS last_imported
         FROM member_directory`
      )
      .get() as { active_cnt: number; shared_cnt: number; last_imported: string } | undefined;
    return {
      totalContacts: Number(row?.active_cnt || 0),
      sharedPhonesSkipped: Number(row?.shared_cnt || 0),
      lastImportedAt: String(row?.last_imported || ''),
    };
  }

  clearMemberDirectory(): void {
    this.db.exec('DELETE FROM member_directory');
    this.enqueueRemote(async (remote) => {
      if (remote.clearMemberDirectory) {
        await remote.clearMemberDirectory();
      }
    });
  }

  /**
   * Privacy-preserving exact-phone lookup for /reserve autofill.
   * Requires a full valid phone number and never returns bulk lists.
   * Priority 1: Existing Christmas Celebration reservation (family seats + invited guests)
   *             so returning members can update details or add more guests faster.
   * Priority 2: Past JB Revival Conference directory (name + ticket count), skipping shared phones.
   */
  lookupMemberByPhone(rawPhone: string, countryCode?: string): MemberLookupResult {
    const settings = this.getSettings();
    const defaultCc = countryCode || settings.defaultCountryCode || '60';
    const check = normalizePhoneForWhatsApp(rawPhone || '', defaultCc);
    if (!check.valid) return { matched: false };

    const dirRow = this.db
      .prepare('SELECT name, default_seats, shared FROM member_directory WHERE normalized_phone = ?')
      .get(check.normalizedPhone) as { name: string; default_seats: number; shared: number } | undefined;
    const revivalValid = Boolean(dirRow && !dirRow.shared);
    const revivalSeats = revivalValid ? Math.max(1, Number(dirRow!.default_seats) || 1) : 1;

    const reservedRows = this.db
      .prepare(
        `SELECT * FROM soul_registrations
         WHERE member_normalized_phone = ?
            OR (soul_normalized_phone = ? AND person_type = 'church_member')
         ORDER BY id ASC`
      )
      .all(
        check.normalizedPhone,
        check.normalizedPhone
      ) as unknown as PersistedSoulRegistrationRow[];

    let selfRow: PersistedSoulRegistrationRow | undefined;
    const guestRows: PersistedSoulRegistrationRow[] = [];
    for (const r of reservedRows) {
      const pType = this.resolveSoulPersonType(r);
      if (pType === 'church_member') {
        selfRow = r;
      } else if (pType === 'invited_guest' && r.member_normalized_phone === check.normalizedPhone) {
        guestRows.push(r);
      }
    }

    if (selfRow || guestRows.length > 0) {
      const resolvedName =
        (selfRow?.soul_name || selfRow?.member_name || guestRows[0]?.member_name || '').trim() ||
        (revivalValid ? dirRow!.name : '');
      const selfSeats = selfRow ? Math.max(1, Number(selfRow.member_count) || 1) : 0;
      return {
        matched: true,
        source: 'reservation',
        name: resolvedName,
        defaultSeats: selfRow ? selfSeats : revivalSeats,
        existingReservation: {
          hasSelf: Boolean(selfRow),
          selfId: selfRow?.id,
          memberSeats: selfSeats,
          guests: guestRows.map((g) => ({
            id: g.id,
            name: g.soul_name,
            phone: g.soul_phone,
            seats: Math.max(1, Number(g.member_count) || 1),
          })),
        },
      };
    }

    if (!revivalValid || !dirRow) return { matched: false };
    return {
      matched: true,
      source: 'revival',
      name: dirRow.name,
      defaultSeats: revivalSeats,
    };
  }

  /**
   * /register guest self sign-up from the physical invitation card.
   * Reuses soul_registrations (church_zone = GUEST_SIGNUP_ZONE) so /admin attendance tracking,
   * CSV export, and the /present crown all keep working without a schema migration.
   */
  createGuestSignup(
    input: GuestSignupInput,
    publicBaseUrl: string
  ):
    | { ok: true; guest: GuestSignupResult; registration: SoulRegistrationRecord; created: boolean }
    | { ok: false; status: number; error: string } {
    const guestName = (input.guestName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (guestName.length < 2) {
      return { ok: false, status: 400, error: 'Please enter your name (at least 2 characters).' };
    }

    const settings = this.getSettings();
    const isSgCampus = input.campus === 'sg';
    const defaultCc =
      input.countryCode || (isSgCampus ? '65' : settings.defaultCountryCode || '60');
    const phoneRes = normalizePhoneForWhatsApp(input.guestPhone || '', defaultCc);
    if (!phoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: phoneRes.error || 'Please enter a valid mobile / WhatsApp number.',
      };
    }

    const seats = Math.round(Number(input.seats));
    const maxSeats = KING_OF_GLORY_INVITE.maxSeatsPerRegistration;
    if (!Number.isFinite(seats) || seats < 1 || seats > maxSeats) {
      return { ok: false, status: 400, error: `Please choose between 1 and ${maxSeats} seats.` };
    }

    const invitedBy = (input.invitedBy || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const needsTransport = isSgCampus ? false : Boolean(input.needsTransport);
    const pickupArea = needsTransport
      ? (input.pickupArea || '').trim().replace(/\s+/g, ' ').slice(0, 200)
      : '';
    if (needsTransport && pickupArea.length < 2) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter your pickup area or address so we can arrange transport for you.',
      };
    }

    const clientRequestId =
      (input.clientRequestId || '').trim().slice(0, 80) || `guest-${crypto.randomUUID()}`;

    const toGuestResult = (row: PersistedSoulRegistrationRow): GuestSignupResult => ({
      confirmationCode: row.confirmation_code,
      guestName: row.soul_name,
      guestPhone: row.soul_phone,
      seats: Math.max(1, Number(row.member_count) || 1),
      invitedBy: row.member_name === GUEST_SIGNUP_DEFAULT_INVITER ? '' : row.member_name,
      needsTransport: Boolean(row.needs_transport),
      pickupArea: row.pickup_area || '',
      createdAt: row.created_at,
    });

    const existing = this.db
      .prepare('SELECT * FROM soul_registrations WHERE client_request_id = ?')
      .get(clientRequestId) as unknown as PersistedSoulRegistrationRow | undefined;
    if (existing) {
      return {
        ok: true,
        guest: toGuestResult(existing),
        registration: this.toSoulRegistrationRecord(existing, settings, publicBaseUrl),
        created: false,
      };
    }

    const confirmationCode = this.generateUniqueSoulConfirmationCode(isSgCampus ? 'SG' : 'KOG');
    const createdAt = new Date(this.now()).toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO soul_registrations (
           client_request_id, confirmation_code, person_type, member_name, member_phone,
           member_normalized_phone, church_zone, soul_name, member_count,
           soul_phone, soul_normalized_phone, address, needs_transport, pickup_area, attended,
           attended_at, whatsapp_sent, notes, created_at
         ) VALUES (?, ?, 'direct_guest', ?, '', '', ?, ?, ?, ?, ?, ?, ?, ?, 0, '', 0, '', ?)`
      )
      .run(
        clientRequestId,
        confirmationCode,
        invitedBy || GUEST_SIGNUP_DEFAULT_INVITER,
        isSgCampus ? SG_GUEST_SIGNUP_ZONE : GUEST_SIGNUP_ZONE,
        guestName,
        seats,
        (input.guestPhone || '').trim().slice(0, 30),
        phoneRes.normalizedPhone,
        pickupArea,
        needsTransport ? 1 : 0,
        pickupArea,
        createdAt
      );

    const newId = Number(info.lastInsertRowid);
    this.syncSoulRegistrationById(newId);

    const createdRow = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(newId) as unknown as PersistedSoulRegistrationRow;

    return {
      ok: true,
      guest: toGuestResult(createdRow),
      registration: this.toSoulRegistrationRecord(createdRow, settings, publicBaseUrl),
      created: true,
    };
  }

  createSoulRegistration(
    input: SoulRegistrationInput,
    publicBaseUrl: string
  ):
    | {
        ok: true;
        registration: SoulRegistrationRecord;
        crownStatus: CrownStatusResponse;
        created: boolean;
      }
    | { ok: false; status: number; error: string } {
    const memberName = (input.memberName || '').trim().slice(0, 80);
    if (memberName.length < 2) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter the church member name (at least 2 characters).',
      };
    }

    const soulName = (input.soulName || '').trim().slice(0, 80);
    if (soulName.length < 2) {
      return {
        ok: false,
        status: 400,
        error: "Please enter the New Soul's name (at least 2 characters).",
      };
    }

    const churchZone = (input.churchZone || '').trim().slice(0, 80);
    if (!churchZone) {
      return {
        ok: false,
        status: 400,
        error: 'Please select your Home Church Zone.',
      };
    }

    const settings = this.getSettings();
    const defaultCc = input.countryCode || settings.defaultCountryCode || '60';

    const memberPhoneRes = normalizePhoneForWhatsApp(input.memberPhone || '', defaultCc);
    if (!memberPhoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: memberPhoneRes.error || 'Please enter a valid church member phone number.',
      };
    }

    const soulPhoneRes = normalizePhoneForWhatsApp(input.soulPhone || '', defaultCc);
    if (!soulPhoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: soulPhoneRes.error || "Please enter a valid phone number for the New Soul.",
      };
    }

    const clientRequestId =
      (input.clientRequestId || '').trim().slice(0, 80) || `soul-${crypto.randomUUID()}`;

    const existing = this.db
      .prepare('SELECT * FROM soul_registrations WHERE client_request_id = ?')
      .get(clientRequestId) as unknown as PersistedSoulRegistrationRow | undefined;

    if (existing) {
      return {
        ok: true,
        registration: this.toSoulRegistrationRecord(existing, settings, publicBaseUrl),
        crownStatus: this.getCrownStatus(),
        created: false,
      };
    }

    const confirmationCode = this.generateUniqueSoulConfirmationCode();
    const memberCount = Math.min(50, Math.max(1, Math.round(Number(input.memberCount) || 1)));
    const address = (input.address || '').trim().slice(0, 400);
    const createdAt = new Date(this.now()).toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO soul_registrations (
           client_request_id, confirmation_code, member_name, member_phone,
           member_normalized_phone, church_zone, soul_name, member_count,
           soul_phone, soul_normalized_phone, address, attended,
           attended_at, whatsapp_sent, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', 0, '', ?)`
      )
      .run(
        clientRequestId,
        confirmationCode,
        memberName,
        input.memberPhone.trim(),
        memberPhoneRes.normalizedPhone,
        churchZone,
        soulName,
        memberCount,
        input.soulPhone.trim(),
        soulPhoneRes.normalizedPhone,
        address,
        createdAt
      );

    const newId = Number(info.lastInsertRowid);
    this.syncSoulRegistrationById(newId);

    const createdRow = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(newId) as unknown as PersistedSoulRegistrationRow;

    return {
      ok: true,
      registration: this.toSoulRegistrationRecord(createdRow, settings, publicBaseUrl),
      crownStatus: this.getCrownStatus(),
      created: true,
    };
  }

  patchSoulRegistrationById(
    id: number,
    patch: SoulRegistrationPatchInput,
    publicBaseUrl: string
  ): SoulRegistrationRecord | null {
    const existing = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(id) as unknown as PersistedSoulRegistrationRow | undefined;
    if (!existing) return null;

    const currentPersonType = this.resolveSoulPersonType(existing);
    const nextPersonType: SoulPersonType =
      patch.personType !== undefined ? patch.personType : currentPersonType;

    const nextAttended =
      patch.attended !== undefined ? (patch.attended ? 1 : 0) : existing.attended;
    const nextAttendedAt =
      patch.attended !== undefined
        ? patch.attended
          ? existing.attended_at || new Date(this.now()).toISOString()
          : ''
        : existing.attended_at;
    const nextWa =
      patch.whatsappSent !== undefined ? (patch.whatsappSent ? 1 : 0) : existing.whatsapp_sent;
    let nextNotes =
      patch.notes !== undefined ? patch.notes.trim().slice(0, 1000) : existing.notes;
    const nextCount =
      patch.memberCount !== undefined
        ? Math.min(50, Math.max(1, Math.round(patch.memberCount)))
        : existing.member_count;
    let nextZone =
      patch.churchZone !== undefined && patch.churchZone.trim().length > 0
        ? patch.churchZone.trim().slice(0, 80)
        : existing.church_zone;
    const nextAddress =
      patch.address !== undefined ? patch.address.trim().slice(0, 400) : existing.address;
    const nextNeedsTransport =
      patch.needsTransport !== undefined
        ? patch.needsTransport
          ? 1
          : 0
        : (existing.needs_transport ?? 0);
    const nextPickupArea =
      patch.needsTransport === false
        ? ''
        : patch.pickupArea !== undefined
          ? patch.pickupArea.trim().slice(0, 200)
          : (existing.pickup_area ?? '');

    let nextMemberName = existing.member_name;
    let nextMemberPhone = existing.member_phone;
    let nextMemberNormPhone = existing.member_normalized_phone;

    if (patch.personType !== undefined && patch.personType !== currentPersonType) {
      if (patch.personType === 'church_member') {
        if (nextZone === GUEST_SIGNUP_ZONE) {
          nextZone = MEMBER_RESERVE_DEFAULT_ZONE;
        }
        if (!nextMemberNormPhone || nextMemberName === GUEST_SIGNUP_DEFAULT_INVITER) {
          nextMemberName = existing.soul_name;
          nextMemberPhone = existing.soul_phone;
          nextMemberNormPhone = existing.soul_normalized_phone;
        }
        if (patch.notes === undefined && (!nextNotes || nextNotes === MEMBER_SOUL_NOTE)) {
          nextNotes = MEMBER_SELF_NOTE;
        }
      } else if (patch.personType === 'direct_guest') {
        nextZone = GUEST_SIGNUP_ZONE;
        if (nextMemberNormPhone === existing.soul_normalized_phone) {
          nextMemberName = GUEST_SIGNUP_DEFAULT_INVITER;
          nextMemberPhone = '';
          nextMemberNormPhone = '';
        }
        if (patch.notes === undefined && nextNotes === MEMBER_SELF_NOTE) {
          nextNotes = '';
        }
      } else if (patch.personType === 'invited_guest') {
        if (nextZone === GUEST_SIGNUP_ZONE) {
          nextZone = MEMBER_RESERVE_DEFAULT_ZONE;
        }
        if (patch.notes === undefined && nextNotes === MEMBER_SELF_NOTE) {
          nextNotes = MEMBER_SOUL_NOTE;
        }
      }
    }

    this.db
      .prepare(
        `UPDATE soul_registrations
         SET person_type = ?, member_name = ?, member_phone = ?, member_normalized_phone = ?,
             attended = ?, attended_at = ?, whatsapp_sent = ?, notes = ?,
             member_count = ?, church_zone = ?, address = ?, needs_transport = ?, pickup_area = ?
         WHERE id = ?`
      )
      .run(
        nextPersonType,
        nextMemberName,
        nextMemberPhone,
        nextMemberNormPhone,
        nextAttended,
        nextAttendedAt,
        nextWa,
        nextNotes,
        nextCount,
        nextZone,
        nextAddress,
        nextNeedsTransport,
        nextPickupArea,
        id
      );

    this.syncSoulRegistrationById(id);
    if (nextAttended === 1) {
      this.autoAssignAttendedNewcomerRecord('register', id);
    }

    // Keep any merged arcade lead row with the same phone in sync for attendance & transport
    if (
      patch.attended !== undefined ||
      patch.needsTransport !== undefined ||
      patch.pickupArea !== undefined
    ) {
      const phonesToSync = Array.from(
        new Set(
          [
            existing.soul_normalized_phone,
            nextPersonType === 'church_member' ? nextMemberNormPhone : '',
          ]
            .map((p) => (p || '').trim())
            .filter((p) => p.length >= 8)
        )
      );
      for (const normPhone of phonesToSync) {
        const matchedLeads = this.db
          .prepare('SELECT id, attended, attended_at, needs_transport, pickup_area FROM leads WHERE normalized_phone = ?')
          .all(normPhone) as Array<{
          id: number;
          attended: number;
          attended_at: string;
          needs_transport: number;
          pickup_area: string;
        }>;
        for (const ml of matchedLeads) {
          const leadAtt = patch.attended !== undefined ? nextAttended : ml.attended;
          const leadAttAt = patch.attended !== undefined ? nextAttendedAt : ml.attended_at;
          const leadNeedsTrans =
            patch.needsTransport !== undefined ? nextNeedsTransport : ml.needs_transport;
          const leadPickup =
            patch.needsTransport === false
              ? ''
              : patch.pickupArea !== undefined
                ? nextPickupArea
                : ml.pickup_area;
          this.db
            .prepare(
              `UPDATE leads
               SET attended = ?, attended_at = ?, needs_transport = ?, pickup_area = ?
               WHERE id = ?`
            )
            .run(leadAtt, leadAttAt, leadNeedsTrans, leadPickup, ml.id);
          this.syncLeadById(ml.id);
          if (leadAtt === 1) {
            this.autoAssignAttendedNewcomerRecord('arcade', ml.id);
          }
        }
      }
    }

    const updated = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(id) as unknown as PersistedSoulRegistrationRow;
    return this.toSoulRegistrationRecord(updated, this.getSettings(), publicBaseUrl);
  }

  deleteSoulRegistrationById(id: number, deletedBy = 'Team Admin'): boolean {
    const existing = this.db
      .prepare('SELECT * FROM soul_registrations WHERE id = ?')
      .get(id) as unknown as PersistedSoulRegistrationRow | undefined;
    if (!existing) return false;

    const personType = this.resolveSoulPersonType(existing);
    const deletedAt = new Date(this.now()).toISOString();
    let backupId = 0;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const info = this.db
        .prepare(
          `INSERT INTO deleted_records_backup (
             source, original_id, person_type, code, soul_name, soul_phone,
             member_count, member_name, member_phone, church_zone, notes,
             raw_json, deleted_by, deleted_at
           ) VALUES ('register', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          existing.id,
          personType,
          existing.confirmation_code,
          existing.soul_name,
          existing.soul_phone,
          Math.max(1, Number(existing.member_count) || 1),
          existing.member_name,
          existing.member_phone,
          existing.church_zone,
          existing.notes || '',
          JSON.stringify(existing),
          deletedBy.trim().slice(0, 80) || 'Team Admin',
          deletedAt
        );
      backupId = Number(info.lastInsertRowid);
      this.db.prepare('DELETE FROM soul_registrations WHERE id = ?').run(id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (backupId > 0) this.syncDeletedBackupById(backupId);
    this.syncDeleteSoulRegistration(id);
    return true;
  }

  deleteLeadById(id: number, deletedBy = 'Team Admin'): boolean {
    const existing = this.db
      .prepare('SELECT * FROM leads WHERE id = ?')
      .get(id) as unknown as RawLeadRow | undefined;
    if (!existing) return false;

    const deletedAt = new Date(this.now()).toISOString();
    let backupId = 0;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const info = this.db
        .prepare(
          `INSERT INTO deleted_records_backup (
             source, original_id, person_type, code, soul_name, soul_phone,
             member_count, member_name, member_phone, church_zone, notes,
             raw_json, deleted_by, deleted_at
           ) VALUES ('arcade', ?, 'arcade_guest', ?, ?, ?, 1, ?, '', 'Arcade Outreach', ?, ?, ?, ?)`
        )
        .run(
          existing.id,
          existing.redemption_code,
          existing.name,
          existing.raw_phone,
          existing.volunteer_name || 'Direct Arcade Scan',
          existing.notes || '',
          JSON.stringify(existing),
          deletedBy.trim().slice(0, 80) || 'Team Admin',
          deletedAt
        );
      backupId = Number(info.lastInsertRowid);
      this.db.prepare('UPDATE analytics_events SET lead_id = NULL WHERE lead_id = ?').run(id);
      this.db.prepare('UPDATE game_runs SET lead_id = NULL WHERE lead_id = ?').run(id);
      this.db.prepare('DELETE FROM leads WHERE id = ?').run(id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (backupId > 0) this.syncDeletedBackupById(backupId);
    this.syncDeleteLead(id);
    return true;
  }

  getDeletedRecordBackups(): DeletedRecordBackup[] {
    const rows = this.db
      .prepare('SELECT * FROM deleted_records_backup ORDER BY id DESC LIMIT 200')
      .all() as unknown as PersistedDeletedRecordBackupRow[];

    return rows.map((r) => ({
      id: r.id,
      source: r.source === 'arcade' ? 'arcade' : 'register',
      originalId: r.original_id,
      personType:
        r.person_type === 'church_member' ||
        r.person_type === 'invited_guest' ||
        r.person_type === 'direct_guest' ||
        r.person_type === 'arcade_guest'
          ? r.person_type
          : r.source === 'arcade'
            ? 'arcade_guest'
            : 'direct_guest',
      code: r.code || '',
      soulName: r.soul_name || '',
      soulPhone: r.soul_phone || '',
      memberCount: Math.max(1, Number(r.member_count) || 1),
      memberName: r.member_name || '',
      memberPhone: r.member_phone || '',
      churchZone: r.church_zone || '',
      notes: r.notes || '',
      deletedBy: r.deleted_by || 'Team Admin',
      deletedAt: r.deleted_at || '',
    }));
  }

  getCrownStatus(): CrownStatusResponse {
    const settings = this.getSettings();
    const targetSouls = Math.max(1, Math.round(settings.crownTargetSouls ?? 500));
    const countArcadeLeads = settings.crownCountArcadeLeads !== false;
    const churchZones =
      Array.isArray(settings.churchZones) && settings.churchZones.length > 0
        ? settings.churchZones
        : [...DEFAULT_CHURCH_ZONES];

    const soulAgg = this.db
      .prepare(
        `SELECT
           COUNT(*) AS groups_cnt,
           COALESCE(SUM(member_count), 0) AS souls_sum,
           COALESCE(SUM(CASE WHEN attended = 1 THEN member_count ELSE 0 END), 0) AS attended_sum
         FROM soul_registrations`
      )
      .get() as {
      groups_cnt: number;
      souls_sum: number;
      attended_sum: number;
    };

    const leadAgg = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN member_count > 0 THEN member_count ELSE 1 END), 0) AS leads_cnt,
           COALESCE(SUM(CASE WHEN attended = 1 THEN (CASE WHEN member_count > 0 THEN member_count ELSE 1 END) ELSE 0 END), 0) AS attended_leads
         FROM leads l
         WHERE NOT EXISTS (
           SELECT 1
           FROM soul_registrations sr
           WHERE (
             (sr.soul_normalized_phone != '' AND sr.soul_normalized_phone = l.normalized_phone)
             OR (
               sr.person_type = 'church_member'
               AND sr.member_normalized_phone != ''
               AND sr.member_normalized_phone = l.normalized_phone
             )
           )
         )`
      )
      .get() as {
      leads_cnt: number;
      attended_leads: number;
    };

    const registeredGroupsCount = Number(soulAgg.groups_cnt) || 0;
    const registeredSoulsHeadcount = Number(soulAgg.souls_sum) || 0;
    const arcadeLeadsCount = Number(leadAgg.leads_cnt) || 0;
    const attendedSoulsCount =
      (Number(soulAgg.attended_sum) || 0) + (Number(leadAgg.attended_leads) || 0);

    const totalProgressSouls =
      registeredSoulsHeadcount + (countArcadeLeads ? arcadeLeadsCount : 0);
    const fillPercentage = Math.min(
      100,
      Math.max(0, Math.round((totalProgressSouls / targetSouls) * 1000) / 10)
    );

    const zoneRows = this.db
      .prepare(
        `SELECT
           church_zone,
           COUNT(*) AS reg_cnt,
           COALESCE(SUM(member_count), 0) AS souls_cnt,
           COALESCE(SUM(CASE WHEN attended = 1 THEN member_count ELSE 0 END), 0) AS attended_cnt
         FROM soul_registrations
         GROUP BY church_zone`
      )
      .all() as Array<{
      church_zone: string;
      reg_cnt: number;
      souls_cnt: number;
      attended_cnt: number;
    }>;

    const zoneMap = new Map<string, CrownZoneStat>();
    for (const z of churchZones) {
      zoneMap.set(z, {
        zone: z,
        registrationsCount: 0,
        soulsCount: 0,
        attendedSoulsCount: 0,
      });
    }
    for (const r of zoneRows) {
      zoneMap.set(r.church_zone, {
        zone: r.church_zone,
        registrationsCount: Number(r.reg_cnt) || 0,
        soulsCount: Number(r.souls_cnt) || 0,
        attendedSoulsCount: Number(r.attended_cnt) || 0,
      });
    }

    const zoneLeaderboard = Array.from(zoneMap.values()).sort(
      (a, b) => b.soulsCount - a.soulsCount || b.registrationsCount - a.registrationsCount
    );

    const recentSoulRows = this.db
      .prepare('SELECT * FROM soul_registrations ORDER BY id DESC LIMIT 15')
      .all() as unknown as PersistedSoulRegistrationRow[];

    const feedItems: CrownFeedItem[] = recentSoulRows.map((r) => ({
      id: `reg-${r.id}`,
      source: 'register',
      confirmationCode: r.confirmation_code,
      memberName: r.member_name,
      churchZone: r.church_zone,
      soulName: r.soul_name,
      memberCount: Math.max(1, Number(r.member_count) || 1),
      createdAt: r.created_at,
    }));

    if (countArcadeLeads) {
      const recentLeadRows = this.db
        .prepare('SELECT * FROM leads ORDER BY id DESC LIMIT 12')
        .all() as unknown as RawLeadRow[];
      for (const l of recentLeadRows) {
        feedItems.push({
          id: `arcade-${l.id}`,
          source: 'arcade',
          confirmationCode: l.redemption_code,
          memberName: l.volunteer_name || 'Street Arcade',
          churchZone: 'Christmas Arcade',
          soulName: l.name,
          memberCount: Math.max(1, Number(l.member_count) || 1),
          createdAt: l.created_at,
        });
      }
    }

    feedItems.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Build privacy-safe TV Fellowship Board data (zero phone numbers or PII)
    const allSoulRows = this.db
      .prepare(
        `SELECT id, person_type, member_name, member_normalized_phone, church_zone,
                soul_name, member_count, soul_normalized_phone, created_at
         FROM soul_registrations
         ORDER BY id DESC`
      )
      .all() as unknown as Array<{
      id: number;
      person_type: string;
      member_name: string;
      member_normalized_phone: string;
      church_zone: string;
      soul_name: string;
      member_count: number;
      soul_normalized_phone: string;
      created_at: string;
    }>;

    const memberGroups = new Map<
      string,
      {
        rawKey: string;
        memberName: string;
        familySeats: number;
        invitedGuestSeats: number;
        invitedGuestCount: number;
        latestAt: string;
      }
    >();

    let churchMemberSeats = 0;
    let invitedGuestSeats = 0;
    let invitedGuestEntries = 0;
    let directGuestSeats = 0;
    const directGuests: TvDirectGuestBadge[] = [];

    const hashBoardKey = (raw: string): string =>
      crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);

    const upsertMember = (rawKey: string, name: string, createdAt: string) => {
      const cleanName = name.trim() || 'Church Family';
      const existing = memberGroups.get(rawKey);
      if (existing) {
        if (createdAt > existing.latestAt) {
          existing.latestAt = createdAt;
        }
        if (
          cleanName !== 'Church Family' &&
          (existing.memberName === 'Church Family' || cleanName.length > existing.memberName.length)
        ) {
          existing.memberName = cleanName;
        }
        return existing;
      }
      const created = {
        rawKey,
        memberName: cleanName,
        familySeats: 0,
        invitedGuestSeats: 0,
        invitedGuestCount: 0,
        latestAt: createdAt,
      };
      memberGroups.set(rawKey, created);
      return created;
    };

    for (const row of allSoulRows) {
      const seats = Math.max(1, Number(row.member_count) || 1);
      const personType = this.resolveSoulPersonType(row as unknown as PersistedSoulRegistrationRow);

      if (personType === 'church_member') {
        const rawKey =
          row.soul_normalized_phone ||
          row.member_normalized_phone ||
          `name:${(row.soul_name || row.member_name).trim().toLowerCase()}`;
        const displayName = (row.soul_name || row.member_name || '').trim();
        const grp = upsertMember(rawKey, displayName, row.created_at);
        grp.familySeats += seats;
        churchMemberSeats += seats;
      } else if (personType === 'invited_guest') {
        const rawKey =
          row.member_normalized_phone ||
          `name:${(row.member_name || 'Church Member').trim().toLowerCase()}`;
        const displayName = (row.member_name || '').trim();
        const grp = upsertMember(rawKey, displayName, row.created_at);
        grp.invitedGuestSeats += seats;
        grp.invitedGuestCount += 1;
        invitedGuestSeats += seats;
        invitedGuestEntries += 1;
      } else {
        directGuestSeats += seats;
        directGuests.push({
          id: `reg-${row.id}`,
          name: (row.soul_name || row.member_name || 'Guest').trim(),
          seats,
          source: 'register',
          createdAt: row.created_at,
        });
      }
    }

    const arcadeGuestCount = countArcadeLeads ? arcadeLeadsCount : 0;
    if (countArcadeLeads) {
      const tvLeadRows = this.db
        .prepare('SELECT id, name, created_at FROM leads ORDER BY id DESC LIMIT 30')
        .all() as Array<{ id: number; name: string; created_at: string }>;
      for (const l of tvLeadRows) {
        directGuests.push({
          id: `arcade-${l.id}`,
          name: (l.name || 'Arcade Guest').trim(),
          seats: 1,
          source: 'arcade',
          createdAt: l.created_at,
        });
      }
    }

    directGuests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const goldMembers: TvGoldMemberCard[] = [];
    const redMembers: TvRedMemberCard[] = [];

    for (const grp of memberGroups.values()) {
      const safeKey = hashBoardKey(grp.rawKey);
      if (grp.invitedGuestSeats > 0) {
        goldMembers.push({
          key: safeKey,
          memberName: grp.memberName,
          familySeats: grp.familySeats,
          invitedGuestSeats: grp.invitedGuestSeats,
          invitedGuestCount: grp.invitedGuestCount,
          latestAt: grp.latestAt,
        });
      } else if (grp.familySeats > 0) {
        redMembers.push({
          key: safeKey,
          memberName: grp.memberName,
          familySeats: grp.familySeats,
          latestAt: grp.latestAt,
        });
      }
    }

    goldMembers.sort(
      (a, b) =>
        b.invitedGuestSeats - a.invitedGuestSeats ||
        b.latestAt.localeCompare(a.latestAt) ||
        a.memberName.localeCompare(b.memberName)
    );
    redMembers.sort(
      (a, b) =>
        b.latestAt.localeCompare(a.latestAt) ||
        b.familySeats - a.familySeats ||
        a.memberName.localeCompare(b.memberName)
    );

    const totalGuestsCount = invitedGuestSeats + directGuestSeats + arcadeGuestCount;
    const totalSeatsReserved = churchMemberSeats + totalGuestsCount;

    const tvBoard: TvBoardData = {
      totalSeatsReserved,
      churchMemberSeats,
      churchMemberCount: goldMembers.length + redMembers.length,
      invitedGuestSeats,
      invitedGuestEntries,
      directGuestSeats,
      arcadeGuestCount,
      totalGuestsCount,
      goldMembers,
      redMembers,
      directGuests: directGuests.slice(0, 40),
    };

    return {
      targetSouls,
      countArcadeLeads,
      totalProgressSouls,
      registeredSoulsHeadcount,
      registeredGroupsCount,
      arcadeLeadsCount,
      attendedSoulsCount,
      fillPercentage,
      churchZones,
      zoneLeaderboard,
      recentRegistrations: feedItems.slice(0, 15),
      tvBoard,
    };
  }

  patchCrownSettings(patch: CrownSettingsPatchInput): EventSettings {
    const current = this.getSettings();
    const nextTarget =
      typeof patch.crownTargetSouls === 'number' && Number.isFinite(patch.crownTargetSouls)
        ? Math.min(100000, Math.max(1, Math.round(patch.crownTargetSouls)))
        : current.crownTargetSouls ?? 500;
    const nextCountArcade =
      typeof patch.crownCountArcadeLeads === 'boolean'
        ? patch.crownCountArcadeLeads
        : current.crownCountArcadeLeads ?? true;
    const nextZones =
      Array.isArray(patch.churchZones) && patch.churchZones.length > 0
        ? patch.churchZones
            .map((z) => String(z).trim().slice(0, 80))
            .filter((z) => z.length > 0)
        : current.churchZones ?? [...DEFAULT_CHURCH_ZONES];

    return this.updateSettings({
      ...current,
      crownTargetSouls: nextTarget,
      crownCountArcadeLeads: nextCountArcade,
      churchZones: nextZones,
    });
  }

  private normalizeRsvpStatus(raw: string | undefined): GuestRsvpStatus {
    if (raw === 'confirmed' || raw === 'declined') return raw;
    return 'pending';
  }

  /**
   * Privacy-safe lookup for a guest's personal VIP invitation & 1-tap RSVP page (/invite/:code).
   * Returns ZERO phone numbers or private PII — only name, reserved seats, campus, and RSVP state.
   */
  getPersonalInviteByCode(rawCode: string): PersonalInviteRecord | null {
    const clean = (rawCode || '').trim().toUpperCase();
    if (!clean || clean.length < 3 || clean.length > 32) return null;

    const sr = this.db
      .prepare('SELECT * FROM soul_registrations WHERE UPPER(confirmation_code) = ? LIMIT 1')
      .get(clean) as unknown as PersistedSoulRegistrationRow | undefined;
    if (sr) {
      const isSg =
        sr.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(sr.confirmation_code || '');
      return {
        code: sr.confirmation_code,
        guestName: sr.soul_name,
        seats: Math.max(1, Number(sr.member_count) || 1),
        campus: isSg ? 'sg' : 'jb',
        source: 'register',
        rsvpStatus: this.normalizeRsvpStatus(sr.rsvp_status),
        rsvpConfirmedAt: sr.rsvp_confirmed_at || '',
        needsTransport: Boolean(sr.needs_transport),
        pickupArea: sr.pickup_area || '',
      };
    }

    const lead = this.db
      .prepare('SELECT * FROM leads WHERE UPPER(redemption_code) = ? LIMIT 1')
      .get(clean) as unknown as RawLeadRow | undefined;
    if (lead) {
      const isSg = /^singapore\b/i.test((lead.volunteer_name || '').trim());
      return {
        code: lead.redemption_code,
        guestName: lead.name,
        seats: Math.max(1, Number(lead.member_count) || 1),
        campus: isSg ? 'sg' : 'jb',
        source: 'arcade',
        rsvpStatus: this.normalizeRsvpStatus(lead.rsvp_status),
        rsvpConfirmedAt: lead.rsvp_confirmed_at || '',
        needsTransport: Boolean(lead.needs_transport),
        pickupArea: lead.pickup_area || '',
      };
    }

    return null;
  }

  /**
   * Saves a guest's 1-tap "Yes, I'm Coming!" (or "Can't Make It") RSVP response from /invite/:code,
   * optionally updating their seat count if they are bringing more friends/family, and syncs to Postgres.
   */
  submitPersonalInviteRsvp(
    rawCode: string,
    input: { status: 'confirmed' | 'declined'; seats?: number }
  ): PersonalInviteRecord | null {
    const clean = (rawCode || '').trim().toUpperCase();
    if (!clean || clean.length < 3 || clean.length > 32) return null;
    const nowIso = new Date(this.now()).toISOString();

    const sr = this.db
      .prepare('SELECT * FROM soul_registrations WHERE UPPER(confirmation_code) = ? LIMIT 1')
      .get(clean) as unknown as PersistedSoulRegistrationRow | undefined;
    if (sr) {
      const nextSeats =
        input.status === 'confirmed' &&
        typeof input.seats === 'number' &&
        Number.isInteger(input.seats) &&
        input.seats >= 1 &&
        input.seats <= KING_OF_GLORY_INVITE.maxSeatsPerRegistration
          ? input.seats
          : Math.max(1, Number(sr.member_count) || 1);

      this.db
        .prepare(
          `UPDATE soul_registrations
           SET rsvp_status = ?,
               rsvp_confirmed_at = ?,
               member_count = ?,
               followup_outcome = CASE WHEN ? = 'confirmed' THEN 'will_come' WHEN ? = 'declined' THEN 'declined' ELSE followup_outcome END
           WHERE id = ?`
        )
        .run(input.status, nowIso, nextSeats, input.status, input.status, sr.id);
      this.syncSoulRegistrationById(sr.id);
      return this.getPersonalInviteByCode(sr.confirmation_code);
    }

    const lead = this.db
      .prepare('SELECT * FROM leads WHERE UPPER(redemption_code) = ? LIMIT 1')
      .get(clean) as unknown as RawLeadRow | undefined;
    if (lead) {
      const nextLeadSeats =
        input.status === 'confirmed' &&
        typeof input.seats === 'number' &&
        Number.isInteger(input.seats) &&
        input.seats >= 1 &&
        input.seats <= KING_OF_GLORY_INVITE.maxSeatsPerRegistration
          ? input.seats
          : Math.max(1, Number(lead.member_count) || 1);
      this.db
        .prepare(
          `UPDATE leads
           SET rsvp_status = ?,
               rsvp_confirmed_at = ?,
               member_count = ?,
               followup_outcome = CASE WHEN ? = 'confirmed' THEN 'will_come' WHEN ? = 'declined' THEN 'declined' ELSE followup_outcome END
           WHERE id = ?`
        )
        .run(input.status, nowIso, nextLeadSeats, input.status, input.status, lead.id);
      this.syncLeadById(lead.id);
      return this.getPersonalInviteByCode(lead.redemption_code);
    }

    return null;
  }

  getSoulRegistrationCampus(id: number): 'sg' | 'jb' | null {
    const row = this.db
      .prepare('SELECT church_zone, confirmation_code FROM soul_registrations WHERE id = ?')
      .get(id) as { church_zone?: string; confirmation_code?: string } | undefined;
    if (!row) return null;
    const isSg =
      row.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(row.confirmation_code || '');
    return isSg ? 'sg' : 'jb';
  }

  getLeadCampus(id: number): 'sg' | 'jb' | null {
    const row = this.db
      .prepare('SELECT volunteer_name FROM leads WHERE id = ?')
      .get(id) as { volunteer_name?: string } | undefined;
    if (!row) return null;
    return /^singapore\b/i.test((row.volunteer_name || '').trim()) ? 'sg' : 'jb';
  }

  getAdminOverview(
    publicBaseUrl: string,
    campusScope: 'all' | 'sg' = 'all',
    actor?: TeamSessionUser
  ): AdminOverviewResponse {
    const isFollowupWorker = actor?.role === 'followup';
    const settings = this.getSettings();
    const crownStatus = campusScope === 'sg' || isFollowupWorker ? null : this.getCrownStatus();

    const soulRows = this.db
      .prepare('SELECT * FROM soul_registrations ORDER BY id DESC')
      .all() as unknown as PersistedSoulRegistrationRow[];
    const leadRows = this.db
      .prepare('SELECT * FROM leads ORDER BY id DESC')
      .all() as unknown as RawLeadRow[];

    const reminderSentMap = new Map<string, { at: string; by: string }>();
    const wishesSentMap = new Map<string, { at: string; by: string }>();
    const campaignMsgRows = this.db
      .prepare(
        `SELECT record_source, record_id, action_type, detail, actor_name, created_at
         FROM followup_action_logs
         WHERE action_type IN ('send_reminder_click', 'send_wishes_click')
            OR detail IN ('reminder_tmr', 'thank_you')
         ORDER BY id ASC`
      )
      .all() as Array<{
      record_source: string;
      record_id: number;
      action_type: string;
      detail: string;
      actor_name: string;
      created_at: string;
    }>;
    for (const row of campaignMsgRows) {
      const uidKey = `${row.record_source}-${row.record_id}`;
      if (row.action_type === 'send_reminder_click' || row.detail === 'reminder_tmr') {
        reminderSentMap.set(uidKey, { at: row.created_at || '', by: row.actor_name || '' });
      }
      if (row.action_type === 'send_wishes_click' || row.detail === 'thank_you') {
        wishesSentMap.set(uidKey, { at: row.created_at || '', by: row.actor_name || '' });
      }
    }

    const unified: AdminUnifiedRecord[] = [];
    const soulByPhone = new Map<string, AdminUnifiedRecord>();
    const phonePriority = (type: AdminUnifiedRecord['personType']): number => {
      if (type === 'church_member') return 3;
      if (type === 'direct_guest') return 2;
      return 1;
    };
    const registerPhoneIndex = (phone: string, record: AdminUnifiedRecord) => {
      const clean = (phone || '').trim();
      if (clean.length < 8) return;
      const existing = soulByPhone.get(clean);
      if (!existing || phonePriority(record.personType) > phonePriority(existing.personType)) {
        soulByPhone.set(clean, record);
      }
    };

    for (const sr of soulRows) {
      const rec = this.toSoulRegistrationRecord(sr, settings, publicBaseUrl);
      const isSgSoul =
        rec.churchZone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(rec.confirmationCode || '');
      const item: AdminUnifiedRecord = {
        uid: `register-${rec.id}`,
        source: 'register',
        campus: isSgSoul ? 'sg' : 'jb',
        personType: rec.personType,
        recordId: rec.id,
        code: rec.confirmationCode,
        soulName: rec.soulName,
        soulPhone: rec.soulPhone,
        soulNormalizedPhone: rec.soulNormalizedPhone,
        memberCount: rec.memberCount,
        address: rec.address,
        needsTransport: rec.needsTransport,
        pickupArea: rec.pickupArea,
        transportPickupTime: sr.transport_pickup_time || '',
        transportDriver: sr.transport_driver || '',
        transportStatus: this.normalizeTransportStatus(sr.transport_status),
        memberName: rec.memberName,
        memberPhone: rec.memberPhone,
        memberNormalizedPhone: rec.memberNormalizedPhone,
        churchZone: rec.churchZone,
        gamePlayed: '',
        score: 0,
        arcadeMerged: false,
        attended: rec.attended,
        attendedAt: rec.attendedAt,
        rsvpStatus: this.normalizeRsvpStatus(sr.rsvp_status),
        rsvpConfirmedAt: sr.rsvp_confirmed_at || '',
        whatsappSent: rec.whatsappSent,
        giftClaimed: false,
        notes: rec.notes,
        createdAt: rec.createdAt,
        soulWhatsappUrl: rec.soulWhatsappUrl,
        memberWhatsappUrl: rec.memberWhatsappUrl,
        assignedToMemberId: sr.assigned_to_member_id ?? null,
        assignedToName: sr.assigned_to_name || '',
        followupOutcome: this.normalizeFollowupOutcome(
          sr.followup_outcome && sr.followup_outcome !== 'pending'
            ? sr.followup_outcome
            : this.normalizeRsvpStatus(sr.rsvp_status) === 'confirmed'
              ? 'will_come'
              : this.normalizeRsvpStatus(sr.rsvp_status) === 'declined'
                ? 'declined'
                : 'pending'
        ),
        cardWaClicks: Math.max(0, Number(sr.card_wa_clicks ?? 0)),
        cardWaLastAt: sr.card_wa_last_at || '',
        cardWaLastBy: sr.card_wa_last_by || '',
        waTextClicks: Math.max(0, Number(sr.wa_text_clicks ?? 0)),
        waTextLastAt: sr.wa_text_last_at || '',
        waTextLastBy: sr.wa_text_last_by || '',
        notesUpdatedAt: sr.notes_updated_at || '',
        guestCategory: this.normalizeGuestCategory(sr.guest_category),
        checkedInBy: sr.checked_in_by || '',
        notesUpdatedBy: sr.notes_updated_by || '',
        reminderSent: reminderSentMap.has(`register-${rec.id}`),
        reminderSentAt: reminderSentMap.get(`register-${rec.id}`)?.at || '',
        reminderSentBy: reminderSentMap.get(`register-${rec.id}`)?.by || '',
        wishesSent: wishesSentMap.has(`register-${rec.id}`),
        wishesSentAt: wishesSentMap.get(`register-${rec.id}`)?.at || '',
        wishesSentBy: wishesSentMap.get(`register-${rec.id}`)?.by || '',
      };
      unified.push(item);
      registerPhoneIndex(rec.soulNormalizedPhone, item);
      if (rec.personType === 'church_member') {
        registerPhoneIndex(rec.memberNormalizedPhone, item);
      }
    }

    let mergedArcadeLeadsCount = 0;
    let sgMergedArcadeLeadsCount = 0;

    for (const l of leadRows) {
      const cleanLeadPhone = (l.normalized_phone || '').trim();
      const matchedSoul = cleanLeadPhone.length >= 8 ? soulByPhone.get(cleanLeadPhone) : undefined;

      if (matchedSoul) {
        // Merge arcade participation into the existing registration instead of duplicating seats
        mergedArcadeLeadsCount += 1;
        if (matchedSoul.campus === 'sg') {
          sgMergedArcadeLeadsCount += 1;
        }
        matchedSoul.arcadeMerged = true;
        matchedSoul.mergedLeadId = l.id;
        if (!matchedSoul.gamePlayed || l.score > matchedSoul.score) {
          matchedSoul.gamePlayed = l.game_played;
          matchedSoul.score = l.score;
        }
        matchedSoul.giftClaimed = matchedSoul.giftClaimed || Boolean(l.gift_claimed);
        if (!matchedSoul.attended && Boolean(l.attended)) {
          matchedSoul.attended = true;
          matchedSoul.attendedAt = l.attended_at || matchedSoul.attendedAt;
        }
        const leadRsvp = this.normalizeRsvpStatus(l.rsvp_status);
        if (matchedSoul.rsvpStatus === 'pending' && leadRsvp !== 'pending') {
          matchedSoul.rsvpStatus = leadRsvp;
          matchedSoul.rsvpConfirmedAt = l.rsvp_confirmed_at || matchedSoul.rsvpConfirmedAt;
        }
        matchedSoul.whatsappSent = matchedSoul.whatsappSent || Boolean(l.whatsapp_sent);
        if (!matchedSoul.assignedToMemberId && l.assigned_to_member_id) {
          matchedSoul.assignedToMemberId = l.assigned_to_member_id;
          matchedSoul.assignedToName = l.assigned_to_name || '';
        }
        matchedSoul.cardWaClicks =
          (matchedSoul.cardWaClicks ?? 0) + Math.max(0, Number(l.card_wa_clicks ?? 0));
        if ((l.card_wa_last_at || '') > (matchedSoul.cardWaLastAt || '')) {
          matchedSoul.cardWaLastAt = l.card_wa_last_at || '';
          matchedSoul.cardWaLastBy = l.card_wa_last_by || '';
        }
        matchedSoul.waTextClicks =
          (matchedSoul.waTextClicks ?? 0) + Math.max(0, Number(l.wa_text_clicks ?? 0));
        if ((l.wa_text_last_at || '') > (matchedSoul.waTextLastAt || '')) {
          matchedSoul.waTextLastAt = l.wa_text_last_at || '';
          matchedSoul.waTextLastBy = l.wa_text_last_by || '';
        }
        const mergedRem = reminderSentMap.get(`arcade-${l.id}`);
        if (mergedRem && (!matchedSoul.reminderSent || mergedRem.at > (matchedSoul.reminderSentAt || ''))) {
          matchedSoul.reminderSent = true;
          matchedSoul.reminderSentAt = mergedRem.at;
          matchedSoul.reminderSentBy = mergedRem.by;
        }
        const mergedWish = wishesSentMap.get(`arcade-${l.id}`);
        if (mergedWish && (!matchedSoul.wishesSent || mergedWish.at > (matchedSoul.wishesSentAt || ''))) {
          matchedSoul.wishesSent = true;
          matchedSoul.wishesSentAt = mergedWish.at;
          matchedSoul.wishesSentBy = mergedWish.by;
        }
        if (!matchedSoul.needsTransport && Boolean(l.needs_transport)) {
          matchedSoul.needsTransport = true;
          matchedSoul.pickupArea = matchedSoul.pickupArea || l.pickup_area || '';
        } else if (matchedSoul.needsTransport && !matchedSoul.pickupArea && l.pickup_area) {
          matchedSoul.pickupArea = l.pickup_area;
        }
        const leadNote = (l.notes || '').trim();
        if (leadNote && !matchedSoul.notes.includes(leadNote)) {
          const baseNote =
            matchedSoul.notes &&
            matchedSoul.notes !== MEMBER_SELF_NOTE &&
            matchedSoul.notes !== MEMBER_SOUL_NOTE
              ? matchedSoul.notes
              : '';
          matchedSoul.notes = baseNote ? `${baseNote} · ${leadNote}` : leadNote;
        }
        continue;
      }

      const isAttended = Boolean(l.attended);
      const isWaSent = Boolean(l.whatsapp_sent);
      const isSgLead = /^singapore\b/i.test((l.volunteer_name || '').trim());
      const waBaseUrl = isSgLead
        ? `${publicBaseUrl.replace(/\/+$/, '')}/sggame`
        : publicBaseUrl;
      const waParams = {
        normalizedPhone: l.normalized_phone,
        guestName: l.name,
        volunteerName: l.volunteer_name,
        claimToken: l.claim_token,
        settings: isSgLead ? SINGAPORE_ARCADE_SETTINGS : settings,
        publicBaseUrl: waBaseUrl,
      };
      unified.push({
        uid: `arcade-${l.id}`,
        source: 'arcade',
        campus: isSgLead ? 'sg' : 'jb',
        personType: l.is_church_member ? 'church_member' : 'arcade_guest',
        recordId: l.id,
        code: l.redemption_code,
        soulName: l.name,
        soulPhone: l.raw_phone,
        soulNormalizedPhone: l.normalized_phone,
        memberCount: Math.max(1, Number(l.member_count) || 1),
        address: '',
        needsTransport: Boolean(l.needs_transport),
        pickupArea: l.pickup_area || '',
        transportPickupTime: l.transport_pickup_time || '',
        transportDriver: l.transport_driver || '',
        transportStatus: this.normalizeTransportStatus(l.transport_status),
        memberName: l.volunteer_name || 'Direct Arcade Scan',
        memberPhone: '',
        memberNormalizedPhone: '',
        churchZone: isSgLead ? 'Singapore Arcade' : 'Arcade Outreach',
        gamePlayed: l.game_played,
        score: l.score,
        arcadeMerged: false,
        attended: isAttended,
        attendedAt: l.attended_at || '',
        rsvpStatus: this.normalizeRsvpStatus(l.rsvp_status),
        rsvpConfirmedAt: l.rsvp_confirmed_at || '',
        whatsappSent: isWaSent,
        giftClaimed: Boolean(l.gift_claimed),
        notes: l.notes || '',
        createdAt: l.created_at,
        soulWhatsappUrl: buildPersonalWhatsAppUrl(waParams),
        memberWhatsappUrl: '',
        assignedToMemberId: l.assigned_to_member_id ?? null,
        assignedToName: l.assigned_to_name || '',
        followupOutcome: this.normalizeFollowupOutcome(
          l.followup_outcome && l.followup_outcome !== 'pending'
            ? l.followup_outcome
            : this.normalizeRsvpStatus(l.rsvp_status) === 'confirmed'
              ? 'will_come'
              : this.normalizeRsvpStatus(l.rsvp_status) === 'declined'
                ? 'declined'
                : 'pending'
        ),
        cardWaClicks: Math.max(0, Number(l.card_wa_clicks ?? 0)),
        cardWaLastAt: l.card_wa_last_at || '',
        cardWaLastBy: l.card_wa_last_by || '',
        waTextClicks: Math.max(0, Number(l.wa_text_clicks ?? 0)),
        waTextLastAt: l.wa_text_last_at || '',
        waTextLastBy: l.wa_text_last_by || '',
        notesUpdatedAt: l.notes_updated_at || '',
        guestCategory: this.normalizeGuestCategory(l.guest_category),
        checkedInBy: l.checked_in_by || '',
        notesUpdatedBy: l.notes_updated_by || '',
        reminderSent: reminderSentMap.has(`arcade-${l.id}`),
        reminderSentAt: reminderSentMap.get(`arcade-${l.id}`)?.at || '',
        reminderSentBy: reminderSentMap.get(`arcade-${l.id}`)?.by || '',
        wishesSent: wishesSentMap.has(`arcade-${l.id}`),
        wishesSentAt: wishesSentMap.get(`arcade-${l.id}`)?.at || '',
        wishesSentBy: wishesSentMap.get(`arcade-${l.id}`)?.by || '',
      });
    }

    unified.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Strictly isolate records:
    // - Follow-up workers ONLY see JB guests assigned to them (+ JB needsTransport for Roshan). Zero Singapore data!
    // - Regular 'member' users NEVER see Singapore data (Singapore is strictly Admin & sg_admin only).
    // - sg_admin ONLY sees Singapore records.
    const isRoshanCoordinator = this.isTransportCoordinator(actor);
    const canSeeSingapore = !actor || actor.role === 'admin' || actor.role === 'sg_admin';
    const scopedRecords = isFollowupWorker
      ? unified.filter(
          (r) =>
            r.campus === 'jb' &&
            ((actor?.id !== null &&
              actor?.id !== undefined &&
              r.assignedToMemberId === actor.id) ||
              (isRoshanCoordinator && Boolean(r.needsTransport)))
        )
      : campusScope === 'sg'
        ? unified.filter((r) => r.campus === 'sg')
        : canSeeSingapore
          ? unified
          : unified.filter((r) => r.campus !== 'sg');
    const effectiveMergedArcadeLeadsCount = isFollowupWorker
      ? 0
      : campusScope === 'sg'
        ? sgMergedArcadeLeadsCount
        : mergedArcadeLeadsCount;

    // Compute all summary and per-campus (JB vs SG) stats from the scoped deduplicated list
    let registerRecordsCount = 0;
    let registerHeadcount = 0;
    let churchMemberRecordsCount = 0;
    let churchMemberHeadcount = 0;
    let invitedGuestRecordsCount = 0;
    let invitedGuestHeadcount = 0;
    let directGuestRecordsCount = 0;
    let directGuestHeadcount = 0;
    let arcadeRecordsCount = 0;
    let arcadeHeadcount = 0;
    let attendedRecordsCount = 0;
    let attendedHeadcount = 0;
    let rsvpConfirmedRecordsCount = 0;
    let rsvpConfirmedHeadcount = 0;
    let whatsappSentCount = 0;

    let jbRecordsCount = 0;
    let jbHeadcount = 0;
    let jbChurchMemberHeadcount = 0;
    let jbGuestHeadcount = 0;
    let jbAttendedHeadcount = 0;
    let jbTransportCount = 0;

    let sgRecordsCount = 0;
    let sgHeadcount = 0;
    let sgDirectGuestHeadcount = 0;
    let sgArcadeHeadcount = 0;
    let sgAttendedHeadcount = 0;
    let sgTransportCount = 0;

    for (const r of scopedRecords) {
      if (r.source === 'register') {
        registerRecordsCount += 1;
        registerHeadcount += r.memberCount;
      }

      if (r.personType === 'church_member') {
        churchMemberRecordsCount += 1;
        churchMemberHeadcount += r.memberCount;
      } else if (r.personType === 'invited_guest') {
        invitedGuestRecordsCount += 1;
        invitedGuestHeadcount += r.memberCount;
      } else if (r.personType === 'direct_guest') {
        directGuestRecordsCount += 1;
        directGuestHeadcount += r.memberCount;
      } else {
        arcadeRecordsCount += 1;
        arcadeHeadcount += r.memberCount;
      }

      if (r.attended) {
        attendedRecordsCount += 1;
        attendedHeadcount += r.memberCount;
      }
      if (r.rsvpStatus === 'confirmed') {
        rsvpConfirmedRecordsCount += 1;
        rsvpConfirmedHeadcount += r.memberCount;
      }
      if (r.whatsappSent) {
        whatsappSentCount += 1;
      }

      if (r.campus === 'sg') {
        sgRecordsCount += 1;
        sgHeadcount += r.memberCount;
        if (r.personType === 'arcade_guest') {
          sgArcadeHeadcount += r.memberCount;
        } else if (r.personType !== 'church_member') {
          sgDirectGuestHeadcount += r.memberCount;
        }
        if (r.attended) sgAttendedHeadcount += r.memberCount;
        if (r.needsTransport) sgTransportCount += r.memberCount;
      } else {
        jbRecordsCount += 1;
        jbHeadcount += r.memberCount;
        if (r.personType === 'church_member') {
          jbChurchMemberHeadcount += r.memberCount;
        } else {
          jbGuestHeadcount += r.memberCount;
        }
        if (r.attended) jbAttendedHeadcount += r.memberCount;
        if (r.needsTransport) jbTransportCount += r.memberCount;
      }
    }

    const newGuestsTotalRecordsCount =
      invitedGuestRecordsCount + directGuestRecordsCount + arcadeRecordsCount;
    const newGuestsTotalHeadcount =
      invitedGuestHeadcount + directGuestHeadcount + arcadeHeadcount;

    const fullPageVisits = isFollowupWorker
      ? { totalVisits: 0, publicTotalVisits: 0, uniqueVisitors: 0, visitsToday: 0, pages: [] }
      : this.getPageVisitSummary();
    const scopedPageVisits =
      campusScope === 'sg'
        ? (() => {
            const sgPages = fullPageVisits.pages.filter(
              (p) => p.pagePath === '/sgregister' || p.pagePath === '/sggame'
            );
            const totalVisits = sgPages.reduce((s, p) => s + p.totalVisits, 0);
            const visitsToday = sgPages.reduce((s, p) => s + p.visitsToday, 0);
            const uniqueVisitors = sgPages.reduce((s, p) => s + p.uniqueVisitors, 0);
            return {
              totalVisits,
              publicTotalVisits: totalVisits,
              uniqueVisitors,
              visitsToday,
              pages: sgPages,
            };
          })()
        : fullPageVisits;

    const effectiveCrownStatus: CrownStatusResponse =
      crownStatus ?? {
        targetSouls: settings.crownTargetSouls ?? 500,
        countArcadeLeads: settings.crownCountArcadeLeads !== false,
        totalProgressSouls: sgHeadcount,
        registeredSoulsHeadcount: sgDirectGuestHeadcount,
        registeredGroupsCount: registerRecordsCount,
        arcadeLeadsCount: sgArcadeHeadcount,
        attendedSoulsCount: sgAttendedHeadcount,
        fillPercentage: Math.min(
          100,
          Math.round((sgHeadcount / Math.max(1, settings.crownTargetSouls ?? 500)) * 100)
        ),
        churchZones: [SG_GUEST_SIGNUP_ZONE],
        zoneLeaderboard: [],
        recentRegistrations: [],
        tvBoard: {
          totalSeatsReserved: sgHeadcount,
          churchMemberSeats: 0,
          churchMemberCount: 0,
          invitedGuestSeats: 0,
          invitedGuestEntries: 0,
          directGuestSeats: sgDirectGuestHeadcount,
          arcadeGuestCount: sgArcadeHeadcount,
          totalGuestsCount: sgHeadcount,
          goldMembers: [],
          redMembers: [],
          directGuests: [],
        },
      };

    let followupTeam: FollowupAssigneeOption[] | undefined;
    let followupMonitor: FollowupMonitorSummary | undefined;

    if (!isFollowupWorker && campusScope !== 'sg') {
      followupTeam = this.listFollowupTeam();
      const recentActionRows = this.db
        .prepare('SELECT * FROM followup_action_logs ORDER BY id DESC LIMIT 50')
        .all() as unknown as PersistedFollowupActionLogRow[];

      const recentActions: FollowupActionLogEntry[] = recentActionRows.map((row) => ({
        id: row.id,
        actorMemberId: row.actor_member_id ?? null,
        actorName: row.actor_name || '',
        recordSource: row.record_source === 'arcade' ? 'arcade' : 'register',
        recordId: row.record_id,
        guestName: row.guest_name || '',
        actionType: (row.action_type || 'note_saved') as FollowupActionType,
        detail: row.detail || '',
        createdAt: row.created_at || '',
      }));

      // Build per-worker last action timestamps from action logs (excluding admin-only assignments)
      const lastActionByMemberId = new Map<number, string>();
      const allActionLastRows = this.db
        .prepare(
          `SELECT actor_member_id, MAX(created_at) AS last_at
           FROM followup_action_logs
           WHERE actor_member_id IS NOT NULL AND action_type != 'assigned'
           GROUP BY actor_member_id`
        )
        .all() as Array<{ actor_member_id: number; last_at: string }>;
      for (const lr of allActionLastRows) {
        if (lr.actor_member_id && lr.last_at) {
          lastActionByMemberId.set(lr.actor_member_id, lr.last_at);
        }
      }

      const workersMap = new Map<number, FollowupWorkerStat>();
      for (const w of followupTeam) {
        workersMap.set(w.id, {
          memberId: w.id,
          name: w.name,
          active: w.active,
          lastLoginAt: w.lastLoginAt,
          lastActionAt: lastActionByMemberId.get(w.id) || '',
          assignedCount: 0,
          assignedSeats: 0,
          cardWaClickedRecords: 0,
          totalCardWaClicks: 0,
          waTextClickedRecords: 0,
          totalWaTextClicks: 0,
          contactedCount: 0,
          notesCount: 0,
          willComeCount: 0,
          willComeSeats: 0,
          declinedCount: 0,
          transportCount: 0,
          reminderSentCount: 0,
          wishesTargetCount: 0,
          wishesSentCount: 0,
        });
      }

      let unassignedJbGuestsCount = 0;
      let unassignedJbGuestsSeats = 0;

      for (const r of scopedRecords) {
        if (r.campus === 'jb' && r.personType !== 'church_member' && !r.assignedToMemberId) {
          unassignedJbGuestsCount += 1;
          unassignedJbGuestsSeats += r.memberCount;
        }
        if (r.assignedToMemberId && workersMap.has(r.assignedToMemberId)) {
          const stat = workersMap.get(r.assignedToMemberId)!;
          stat.assignedCount += 1;
          stat.assignedSeats += r.memberCount;
          const cardClicks = r.cardWaClicks ?? 0;
          const waClicks = r.waTextClicks ?? 0;
          if (cardClicks > 0) {
            stat.cardWaClickedRecords += 1;
            stat.totalCardWaClicks += cardClicks;
          }
          if (waClicks > 0) {
            stat.waTextClickedRecords += 1;
            stat.totalWaTextClicks += waClicks;
          }
          if (cardClicks > 0 || waClicks > 0 || r.whatsappSent) {
            stat.contactedCount += 1;
          }
          const cleanNote = (r.notes || '').trim();
          if (
            cleanNote &&
            cleanNote !== MEMBER_SELF_NOTE &&
            cleanNote !== MEMBER_SOUL_NOTE
          ) {
            stat.notesCount += 1;
          }
          if (r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed') {
            stat.willComeCount += 1;
            stat.willComeSeats += r.memberCount;
            if (r.reminderSent) stat.reminderSentCount += 1;
          } else if (r.followupOutcome === 'declined' || r.rsvpStatus === 'declined') {
            stat.declinedCount += 1;
          }
          if (r.attended) {
            stat.wishesTargetCount += 1;
            if (r.wishesSent) stat.wishesSentCount += 1;
          }
          if (r.needsTransport) {
            stat.transportCount += 1;
          }
        }
      }

      followupMonitor = {
        unassignedJbGuestsCount,
        unassignedJbGuestsSeats,
        workers: Array.from(workersMap.values()),
        recentActions,
      };
    }

    return {
      stats: {
        crownTargetSouls: effectiveCrownStatus.targetSouls,
        crownCountArcadeLeads: effectiveCrownStatus.countArcadeLeads,
        crownProgressSouls: effectiveCrownStatus.totalProgressSouls,
        crownFillPercentage: effectiveCrownStatus.fillPercentage,
        totalUnifiedRecords: scopedRecords.length,
        totalCombinedHeadcount: jbHeadcount + sgHeadcount,
        registerRecordsCount,
        registerHeadcount,
        churchMemberRecordsCount,
        churchMemberHeadcount,
        invitedGuestRecordsCount,
        invitedGuestHeadcount,
        directGuestRecordsCount,
        directGuestHeadcount,
        newGuestsTotalRecordsCount,
        newGuestsTotalHeadcount,
        arcadeRecordsCount,
        mergedArcadeLeadsCount: effectiveMergedArcadeLeadsCount,
        attendedRecordsCount,
        attendedHeadcount,
        rsvpConfirmedRecordsCount,
        rsvpConfirmedHeadcount,
        whatsappSentCount,
        jbRecordsCount,
        jbHeadcount,
        jbChurchMemberHeadcount,
        jbGuestHeadcount,
        jbAttendedHeadcount,
        jbTransportCount,
        sgRecordsCount,
        sgHeadcount,
        sgDirectGuestHeadcount,
        sgArcadeHeadcount,
        sgAttendedHeadcount,
        sgTransportCount,
      },
      crownStatus: effectiveCrownStatus,
      pageVisits: scopedPageVisits,
      deletedBackups:
        campusScope === 'sg' || isFollowupWorker ? [] : this.getDeletedRecordBackups(),
      records: scopedRecords,
      followupTeam,
      followupMonitor,
    };
  }

  normalizeTrackedPagePath(rawPath: string): TrackedPagePath | null {
    const cleaned = String(rawPath || '')
      .trim()
      .split(/[?#]/)[0]
      .toLowerCase();
    if (!cleaned || cleaned === '/') return '/';
    if (!cleaned.startsWith('/') || cleaned.startsWith('/api')) return null;
    if (cleaned === '/register' || cleaned.startsWith('/register/')) return '/register';
    if (cleaned === '/reserve' || cleaned.startsWith('/reserve/')) return '/reserve';
    if (cleaned === '/sggame' || cleaned.startsWith('/sggame/')) return '/sggame';
    if (cleaned === '/sgregister' || cleaned.startsWith('/sgregister/')) return '/sgregister';
    return null;
  }

  resetVisitsAndArcadeCounts(): {
    clearedVisits: number;
    clearedGameRuns: number;
    clearedAnalyticsEvents: number;
  } {
    const visitsCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS c FROM page_visits').get() as { c: number })?.c ?? 0
    );
    const runsCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS c FROM game_runs').get() as { c: number })?.c ?? 0
    );
    const eventsCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS c FROM analytics_events').get() as { c: number })?.c ?? 0
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec(`
        DELETE FROM page_visits;
        DELETE FROM game_runs;
        DELETE FROM analytics_events;
      `);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (this.remote) {
      this.enqueueRemote(async (remote) => {
        if (remote.clearVisitsAndArcadeMetrics) {
          await remote.clearVisitsAndArcadeMetrics();
        }
      });
    }

    return {
      clearedVisits: visitsCount,
      clearedGameRuns: runsCount,
      clearedAnalyticsEvents: eventsCount,
    };
  }

  recordPageVisit(
    rawPath: string,
    visitorId = ''
  ): { recorded: boolean; pagePath: TrackedPagePath | null } {
    const pagePath = this.normalizeTrackedPagePath(rawPath);
    if (!pagePath) {
      return { recorded: false, pagePath: null };
    }
    const cleanVisitor = String(visitorId || '').trim().slice(0, 80) || 'anon';
    const createdAt = new Date(this.now()).toISOString();
    const info = this.db
      .prepare('INSERT INTO page_visits (page_path, visitor_id, created_at) VALUES (?, ?, ?)')
      .run(pagePath, cleanVisitor, createdAt);
    this.syncPageVisitById(Number(info.lastInsertRowid));
    return { recorded: true, pagePath };
  }

  getPageVisitSummary(): PageVisitSummary {
    const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
    const mytNow = new Date(this.now() + MYT_OFFSET_MS);
    const mytMidnightUtcMs =
      Date.UTC(mytNow.getUTCFullYear(), mytNow.getUTCMonth(), mytNow.getUTCDate()) - MYT_OFFSET_MS;
    const todayStartIso = new Date(mytMidnightUtcMs).toISOString();

    const trackedPaths = TRACKED_PAGES.map((p) => p.path);
    const placeholders = trackedPaths.map(() => '?').join(', ');

    const grouped = this.db
      .prepare(
        `SELECT
          page_path,
          COUNT(*) AS total_visits,
          COUNT(DISTINCT CASE WHEN visitor_id != '' THEN visitor_id END) AS unique_visitors,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS visits_today,
          MAX(created_at) AS last_visited_at
         FROM page_visits
         WHERE page_path IN (${placeholders})
         GROUP BY page_path`
      )
      .all(todayStartIso, ...trackedPaths) as Array<{
      page_path: string;
      total_visits: number;
      unique_visitors: number;
      visits_today: number | null;
      last_visited_at: string | null;
    }>;

    const byPath = new Map(grouped.map((r) => [r.page_path, r]));
    const pages: PageVisitRow[] = TRACKED_PAGES.map((meta) => {
      const stats = byPath.get(meta.path);
      return {
        pagePath: meta.path,
        label: meta.label,
        category: meta.category,
        totalVisits: Number(stats?.total_visits ?? 0),
        uniqueVisitors: Number(stats?.unique_visitors ?? 0),
        visitsToday: Number(stats?.visits_today ?? 0),
        lastVisitedAt: stats?.last_visited_at || '',
      };
    });

    const totalsRow = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total_visits,
          COUNT(DISTINCT CASE WHEN visitor_id != '' THEN visitor_id END) AS unique_visitors,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS visits_today
         FROM page_visits
         WHERE page_path IN (${placeholders})`
      )
      .get(todayStartIso, ...trackedPaths) as {
      total_visits: number | null;
      unique_visitors: number | null;
      visits_today: number | null;
    };

    const publicTotalVisits = pages
      .filter((p) => p.category === 'public')
      .reduce((sum, p) => sum + p.totalVisits, 0);

    return {
      totalVisits: Number(totalsRow?.total_visits ?? 0),
      publicTotalVisits,
      uniqueVisitors: Number(totalsRow?.unique_visitors ?? 0),
      visitsToday: Number(totalsRow?.visits_today ?? 0),
      pages,
    };
  }

  exportAdminUnifiedCsv(publicBaseUrl: string, campusScope: 'all' | 'sg' = 'all'): string {
    const overview = this.getAdminOverview(publicBaseUrl, campusScope);
    const headers = [
      'Source',
      'Code',
      'New Soul / Guest Name',
      'No of Members',
      'New Soul Phone',
      'Address',
      'Needs Transport',
      'Pickup Area',
      'Church Member / Evangelist',
      'Church Member Phone',
      'Home Church Zone',
      'Attended Christmas',
      'Attended Timestamp',
      'WhatsApp Sent',
      'Gift Claimed',
      'Game Played',
      'Score',
      'Notes',
      'Registered At',
    ];

    const lines = [headers.join(',')];
    for (const r of overview.records) {
      const roleLabel =
        r.personType === 'church_member'
          ? r.source === 'arcade'
            ? 'Church Member (Arcade)'
            : 'Church Member (/reserve)'
          : r.personType === 'invited_guest'
            ? 'Invited Guest (Brought by Member)'
            : r.personType === 'direct_guest'
              ? 'New Guest (/register)'
              : 'Arcade Guest (/)';
      const cols = [
        roleLabel,
        r.code,
        r.soulName,
        String(r.memberCount),
        r.soulNormalizedPhone || r.soulPhone,
        r.address,
        r.needsTransport ? 'YES' : 'NO',
        r.pickupArea || '',
        r.memberName,
        r.memberNormalizedPhone || r.memberPhone,
        r.churchZone,
        r.attended ? 'YES' : 'NO',
        r.attendedAt,
        r.whatsappSent ? 'YES' : 'NO',
        r.giftClaimed ? 'YES' : 'NO',
        r.gamePlayed ? GAME_LABELS_MAP[r.gamePlayed] || r.gamePlayed : '',
        r.source === 'arcade' ? String(r.score) : '',
        r.notes,
        r.createdAt,
      ].map((val) => `"${sanitizeCsvCell(String(val ?? '')).replace(/"/g, '""')}"`);
      lines.push(cols.join(','));
    }

    return lines.join('\r\n');
  }

  /* ==========================================================================
     /come — JB Christmas Eve Door Check-In & Walk-In Crew Station
     ========================================================================== */

  private normalizeGuestCategory(raw: string | undefined): string {
    return parseGuestCategories(raw).join(',');
  }

  private toComeAttendeeRecord(rec: AdminUnifiedRecord): ComeAttendeeRecord {
    const isSelfDefault =
      !rec.memberName ||
      rec.memberName === GUEST_SIGNUP_DEFAULT_INVITER ||
      rec.memberName === 'Church Member Self Sign-Up' ||
      rec.memberName === 'Singapore Guest Self Sign-Up';
    const rawLocation = (rec.pickupArea || rec.address || '').trim();
    const isWalkIn = rec.source === 'register' && /^WALK-/i.test(rec.code);
    const parsedCats = parseGuestCategories(rec.guestCategory);
    const hasStatusTag = parsedCats.some(
      (c) => c === 'church_member_tag' || c === 'newcomer' || c === 'visitor'
    );
    if (!hasStatusTag) {
      parsedCats.unshift(rec.personType === 'church_member' ? 'church_member_tag' : 'newcomer');
    }
    return {
      uid: rec.uid,
      source: rec.source,
      recordId: rec.recordId,
      personType: rec.personType,
      code: rec.code,
      name: rec.soulName,
      phone: rec.soulPhone,
      normalizedPhone: rec.soulNormalizedPhone,
      seats: Math.max(1, Number(rec.memberCount) || 1),
      location: rawLocation,
      invitedBy: isSelfDefault ? '' : rec.memberName,
      notes: rec.notes || '',
      category: parsedCats.join(','),
      attended: Boolean(rec.attended),
      attendedAt: rec.attendedAt || '',
      checkedInBy: rec.checkedInBy || '',
      assignedToName: rec.assignedToName || '',
      rsvpStatus: rec.rsvpStatus || 'pending',
      followupOutcome: rec.followupOutcome || 'pending',
      needsTransport: Boolean(rec.needsTransport),
      createdAt: rec.createdAt || '',
      isWalkIn,
    };
  }

  getComeOverview(publicBaseUrl: string): ComeOverviewResponse {
    const overview = this.getAdminOverview(publicBaseUrl, 'all');
    const jbRecords = overview.records.filter((r) => r.campus === 'jb');
    const records = jbRecords.map((r) => this.toComeAttendeeRecord(r));

    const stats: ComeOverviewStats = {
      checkedInSeats: 0,
      checkedInRecords: 0,
      totalReservedSeats: 0,
      totalRecords: records.length,
      expectedComingSeats: 0,
      membersInSeats: 0,
      membersTotalSeats: 0,
      invitedInSeats: 0,
      invitedTotalSeats: 0,
      directInSeats: 0,
      directTotalSeats: 0,
      walkInsInSeats: 0,
      walkInsRecords: 0,
      taggedRecords: 0,
    };

    const locationSet = new Set<string>([
      'Taman Abad / Century Garden',
      'Mount Austin',
      'Tampoi',
      'Skudai',
      'Bukit Indah',
      'Sutera Utama',
      'Tasek Central',
      'Selesa Jaya',
      'Impian Emas',
      'Kempas',
      'Permas Jaya',
      'Masai / Pasir Gudang',
      'Tebrau / Adda Heights',
      'Kulai / Senai',
      'Iskandar Puteri / Gelang Patah',
      'Johor Jaya',
      'Pelangi / Melodies',
      'Stulang / Larkin',
      'Ulu Tiram',
      'Villa Krystal',
      'Beletime Danga Bay',
      'Singapore',
    ]);
    const inviterSet = new Set<string>();

    for (const r of records) {
      const s = r.seats;
      stats.totalReservedSeats += s;
      if (r.attended) {
        stats.checkedInSeats += s;
        stats.checkedInRecords += 1;
      }

      if (r.personType === 'church_member') {
        stats.membersTotalSeats += s;
        if (r.attended) stats.membersInSeats += s;
        if (r.name && r.name.length >= 2) inviterSet.add(r.name);
        if (r.rsvpStatus !== 'declined') stats.expectedComingSeats += s;
      } else if (r.personType === 'invited_guest') {
        stats.invitedTotalSeats += s;
        if (r.attended) stats.invitedInSeats += s;
        if (r.rsvpStatus !== 'declined') stats.expectedComingSeats += s;
      } else {
        stats.directTotalSeats += s;
        if (r.attended) stats.directInSeats += s;
        if (r.rsvpStatus === 'confirmed' || r.attended) {
          stats.expectedComingSeats += s;
        }
      }

      if (r.isWalkIn) {
        stats.walkInsRecords += 1;
        if (r.attended) stats.walkInsInSeats += s;
      }
      const hasLifeTag = parseGuestCategories(r.category).some(
        (c) => c !== 'church_member_tag' && c !== 'newcomer' && c !== 'visitor'
      );
      if (hasLifeTag) stats.taggedRecords += 1;

      if (r.location) locationSet.add(r.location);
      if (r.invitedBy && r.invitedBy.length >= 2) inviterSet.add(r.invitedBy);
    }

    // Also include church zone names saved on soul_registrations
    for (const r of jbRecords) {
      const z = (r.churchZone || '').trim();
      if (
        z &&
        z !== GUEST_SIGNUP_ZONE &&
        z !== SG_GUEST_SIGNUP_ZONE &&
        z !== 'Other / New Member'
      ) {
        locationSet.add(z);
      }
    }

    return {
      records,
      locations: Array.from(locationSet).sort((a, b) => a.localeCompare(b)),
      inviters: Array.from(inviterSet).sort((a, b) => a.localeCompare(b)),
      stats,
    };
  }

  createComeWalkIn(
    input: ComeWalkInInput,
    publicBaseUrl: string,
    actor: TeamSessionUser
  ):
    | { ok: true; record: ComeAttendeeRecord; created: boolean; overview: ComeOverviewResponse }
    | { ok: false; status: number; error: string } {
    const name = (input.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2) {
      return { ok: false, status: 400, error: 'Please enter the guest name (at least 2 characters).' };
    }

    const rawPhone = (input.phone || '').trim().slice(0, 30);
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const defaultCc =
      digitsOnly.length === 8 && /^[689]/.test(digitsOnly) ? '65' : '60';
    const phoneRes = normalizePhoneForWhatsApp(rawPhone, defaultCc);
    if (!phoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: phoneRes.error || 'Please enter a valid mobile number.',
      };
    }

    const seats = Math.min(50, Math.max(1, Math.round(Number(input.seats) || 1)));
    const location = (input.location || '').trim().replace(/\s+/g, ' ').slice(0, 180);
    const invitedBy = (input.invitedBy || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    const notes = (input.notes || '').trim().slice(0, 500);
    const walkInCats = parseGuestCategories(input.category);
    if (
      !walkInCats.some((c) => c === 'church_member_tag' || c === 'newcomer' || c === 'visitor')
    ) {
      walkInCats.unshift('newcomer');
    }
    const category = walkInCats.join(',');
    const markAttended = input.attended !== false;
    const nowIso = new Date(this.now()).toISOString();

    // Prevent accidental duplicate walk-in by checking existing JB soul_registrations with same normalized phone
    const existing = this.db
      .prepare(
        `SELECT * FROM soul_registrations
         WHERE soul_normalized_phone = ?
           AND church_zone != ?
           AND confirmation_code NOT LIKE 'SG-%'
         ORDER BY id DESC LIMIT 1`
      )
      .get(phoneRes.normalizedPhone, SG_GUEST_SIGNUP_ZONE) as unknown as
      | PersistedSoulRegistrationRow
      | undefined;

    if (existing) {
      const nextLocation = location || existing.pickup_area || existing.address || '';
      const nextInvitedBy = invitedBy || existing.member_name || GUEST_SIGNUP_DEFAULT_INVITER;
      const nextNotes = notes
        ? existing.notes
          ? `${existing.notes} · ${notes}`.slice(0, 500)
          : notes
        : existing.notes || '';
      const nextAttended = markAttended ? 1 : existing.attended ? 1 : 0;
      const nextAttendedAt = markAttended
        ? existing.attended_at || nowIso
        : existing.attended_at || '';
      const nextCheckedInBy = markAttended
        ? existing.checked_in_by || actor.name
        : existing.checked_in_by || '';

      this.db
        .prepare(
          `UPDATE soul_registrations
           SET soul_name = ?,
               member_count = ?,
               member_name = ?,
               address = ?,
               pickup_area = ?,
               notes = ?,
               guest_category = CASE WHEN ? != '' THEN ? ELSE guest_category END,
               attended = ?,
               attended_at = ?,
               checked_in_by = ?,
               rsvp_status = CASE WHEN ? = 1 THEN 'confirmed' ELSE rsvp_status END,
               rsvp_confirmed_at = CASE WHEN ? = 1 AND (rsvp_confirmed_at IS NULL OR rsvp_confirmed_at = '') THEN ? ELSE rsvp_confirmed_at END,
               notes_updated_at = ?,
               notes_updated_by = ?
           WHERE id = ?`
        )
        .run(
          name,
          seats,
          nextInvitedBy,
          nextLocation,
          nextLocation,
          nextNotes,
          category,
          category,
          nextAttended,
          nextAttendedAt,
          nextCheckedInBy,
          markAttended ? 1 : 0,
          markAttended ? 1 : 0,
          nowIso,
          nowIso,
          actor.name,
          existing.id
        );
      this.syncSoulRegistrationById(existing.id);
      if (nextAttended === 1) {
        this.autoAssignAttendedNewcomerRecord('register', existing.id);
      }

      const overview = this.getComeOverview(publicBaseUrl);
      const record =
        overview.records.find((r) => r.source === 'register' && r.recordId === existing.id) ||
        overview.records[0];
      return { ok: true, record, created: false, overview };
    }

    const confirmationCode = this.generateUniqueSoulConfirmationCode('WALK');
    const clientRequestId = `walk-${crypto.randomUUID()}`;
    const info = this.db
      .prepare(
        `INSERT INTO soul_registrations (
           client_request_id, confirmation_code, person_type, member_name, member_phone,
           member_normalized_phone, church_zone, soul_name, member_count,
           soul_phone, soul_normalized_phone, address, needs_transport, pickup_area,
           attended, attended_at, checked_in_by, rsvp_status, rsvp_confirmed_at,
           followup_outcome, whatsapp_sent, notes, notes_updated_at, notes_updated_by, guest_category, created_at
         ) VALUES (?, ?, 'direct_guest', ?, '', '', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
      )
      .run(
        clientRequestId,
        confirmationCode,
        invitedBy || GUEST_SIGNUP_DEFAULT_INVITER,
        GUEST_SIGNUP_ZONE,
        name,
        seats,
        rawPhone,
        phoneRes.normalizedPhone,
        location,
        location,
        markAttended ? 1 : 0,
        markAttended ? nowIso : '',
        markAttended ? actor.name : '',
        markAttended ? 'confirmed' : 'pending',
        markAttended ? nowIso : '',
        markAttended ? 'will_come' : 'pending',
        notes,
        notes ? nowIso : '',
        notes ? actor.name : '',
        category,
        nowIso
      );

    const newId = Number(info.lastInsertRowid);
    this.syncSoulRegistrationById(newId);
    if (markAttended) {
      this.autoAssignAttendedNewcomerRecord('register', newId);
    }

    const overview = this.getComeOverview(publicBaseUrl);
    const record =
      overview.records.find((r) => r.source === 'register' && r.recordId === newId) ||
      overview.records[0];
    return { ok: true, record, created: true, overview };
  }

  updateComeRecord(
    source: 'register' | 'arcade',
    recordId: number,
    patch: ComeRecordPatchInput,
    publicBaseUrl: string,
    actor: TeamSessionUser
  ):
    | { ok: true; record: ComeAttendeeRecord; overview: ComeOverviewResponse }
    | { ok: false; status: number; error: string } {
    const nowIso = new Date(this.now()).toISOString();

    if (source === 'register') {
      const sr = this.db
        .prepare('SELECT * FROM soul_registrations WHERE id = ?')
        .get(recordId) as unknown as PersistedSoulRegistrationRow | undefined;
      if (!sr) return { ok: false, status: 404, error: 'Registration not found.' };
      const isSg =
        sr.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(sr.confirmation_code || '');
      if (isSg) {
        return { ok: false, status: 403, error: 'Singapore records are not available on /come.' };
      }

      const nextName =
        patch.name !== undefined
          ? patch.name.trim().replace(/\s+/g, ' ').slice(0, 80)
          : sr.soul_name;
      if (nextName.length < 2) {
        return { ok: false, status: 400, error: 'Name must be at least 2 characters.' };
      }

      let nextPhone = sr.soul_phone || '';
      let nextNormalizedPhone = sr.soul_normalized_phone || '';
      if (patch.phone !== undefined) {
        const raw = patch.phone.trim().slice(0, 30);
        if (raw) {
          const digits = raw.replace(/\D/g, '');
          const defaultCc = digits.length === 8 && /^[689]/.test(digits) ? '65' : '60';
          const res = normalizePhoneForWhatsApp(raw, defaultCc);
          if (!res.valid) {
            return { ok: false, status: 400, error: res.error || 'Please enter a valid mobile number.' };
          }
          nextPhone = raw;
          nextNormalizedPhone = res.normalizedPhone;
        }
      }

      const nextSeats =
        patch.seats !== undefined
          ? Math.min(50, Math.max(1, Math.round(Number(patch.seats) || 1)))
          : Math.max(1, Number(sr.member_count) || 1);

      const nextLocation =
        patch.location !== undefined
          ? patch.location.trim().replace(/\s+/g, ' ').slice(0, 180)
          : (sr.pickup_area || sr.address || '');

      const nextInvitedBy =
        patch.invitedBy !== undefined
          ? patch.invitedBy.trim().replace(/\s+/g, ' ').slice(0, 100) ||
            GUEST_SIGNUP_DEFAULT_INVITER
          : sr.member_name;

      const nextNotes =
        patch.notes !== undefined ? patch.notes.trim().slice(0, 500) : sr.notes || '';
      const notesChanged = patch.notes !== undefined && nextNotes !== (sr.notes || '');
      const nextCategory =
        patch.category !== undefined
          ? this.normalizeGuestCategory(patch.category)
          : this.normalizeGuestCategory(sr.guest_category);

      const nextAttended =
        patch.attended !== undefined ? (patch.attended ? 1 : 0) : sr.attended ? 1 : 0;
      const nextAttendedAt =
        patch.attended === undefined
          ? sr.attended_at || ''
          : patch.attended
            ? sr.attended_at || nowIso
            : '';
      const nextCheckedInBy =
        patch.attended === undefined
          ? sr.checked_in_by || ''
          : patch.attended
            ? sr.checked_in_by || actor.name
            : '';

      this.db
        .prepare(
          `UPDATE soul_registrations
           SET soul_name = ?,
               soul_phone = ?,
               soul_normalized_phone = ?,
               member_count = ?,
               address = ?,
               pickup_area = ?,
               member_name = ?,
               notes = ?,
               notes_updated_at = ?,
               notes_updated_by = ?,
               guest_category = ?,
               attended = ?,
               attended_at = ?,
               checked_in_by = ?
           WHERE id = ?`
        )
        .run(
          nextName,
          nextPhone,
          nextNormalizedPhone,
          nextSeats,
          nextLocation,
          nextLocation,
          nextInvitedBy,
          nextNotes,
          notesChanged ? nowIso : sr.notes_updated_at || '',
          notesChanged ? actor.name : sr.notes_updated_by || '',
          nextCategory,
          nextAttended,
          nextAttendedAt,
          nextCheckedInBy,
          recordId
        );
      this.syncSoulRegistrationById(recordId);
      if (nextAttended === 1) {
        this.autoAssignAttendedNewcomerRecord('register', recordId);
      }
    } else {
      const lead = this.db
        .prepare('SELECT * FROM leads WHERE id = ?')
        .get(recordId) as unknown as RawLeadRow | undefined;
      if (!lead) return { ok: false, status: 404, error: 'Arcade record not found.' };
      if (this.getLeadCampus(recordId) === 'sg') {
        return { ok: false, status: 403, error: 'Singapore records are not available on /come.' };
      }

      const nextName =
        patch.name !== undefined
          ? patch.name.trim().replace(/\s+/g, ' ').slice(0, 80)
          : lead.name;
      if (nextName.length < 2) {
        return { ok: false, status: 400, error: 'Name must be at least 2 characters.' };
      }

      let nextPhone = lead.raw_phone || '';
      let nextNormalizedPhone = lead.normalized_phone || '';
      if (patch.phone !== undefined) {
        const raw = patch.phone.trim().slice(0, 30);
        if (raw) {
          const digits = raw.replace(/\D/g, '');
          const defaultCc = digits.length === 8 && /^[689]/.test(digits) ? '65' : '60';
          const res = normalizePhoneForWhatsApp(raw, defaultCc);
          if (!res.valid) {
            return { ok: false, status: 400, error: res.error || 'Please enter a valid mobile number.' };
          }
          nextPhone = raw;
          nextNormalizedPhone = res.normalizedPhone;
        }
      }

      const nextSeats =
        patch.seats !== undefined
          ? Math.min(50, Math.max(1, Math.round(Number(patch.seats) || 1)))
          : Math.max(1, Number(lead.member_count) || 1);

      const nextLocation =
        patch.location !== undefined
          ? patch.location.trim().replace(/\s+/g, ' ').slice(0, 180)
          : lead.pickup_area || '';

      const nextInvitedBy =
        patch.invitedBy !== undefined
          ? patch.invitedBy.trim().replace(/\s+/g, ' ').slice(0, 100)
          : lead.volunteer_name || '';

      const nextNotes =
        patch.notes !== undefined ? patch.notes.trim().slice(0, 500) : lead.notes || '';
      const notesChanged = patch.notes !== undefined && nextNotes !== (lead.notes || '');
      const nextCategory =
        patch.category !== undefined
          ? this.normalizeGuestCategory(patch.category)
          : this.normalizeGuestCategory(lead.guest_category);

      const nextAttended =
        patch.attended !== undefined ? (patch.attended ? 1 : 0) : lead.attended ? 1 : 0;
      const nextAttendedAt =
        patch.attended === undefined
          ? lead.attended_at || ''
          : patch.attended
            ? lead.attended_at || nowIso
            : '';
      const nextCheckedInBy =
        patch.attended === undefined
          ? lead.checked_in_by || ''
          : patch.attended
            ? lead.checked_in_by || actor.name
            : '';

      this.db
        .prepare(
          `UPDATE leads
           SET name = ?,
               raw_phone = ?,
               normalized_phone = ?,
               member_count = ?,
               pickup_area = ?,
               volunteer_name = ?,
               notes = ?,
               notes_updated_at = ?,
               notes_updated_by = ?,
               guest_category = ?,
               attended = ?,
               attended_at = ?,
               checked_in_by = ?
           WHERE id = ?`
        )
        .run(
          nextName,
          nextPhone,
          nextNormalizedPhone,
          nextSeats,
          nextLocation,
          nextInvitedBy,
          nextNotes,
          notesChanged ? nowIso : lead.notes_updated_at || '',
          notesChanged ? actor.name : lead.notes_updated_by || '',
          nextCategory,
          nextAttended,
          nextAttendedAt,
          nextCheckedInBy,
          recordId
        );
      this.syncLeadById(recordId);
      if (nextAttended === 1) {
        this.autoAssignAttendedNewcomerRecord('arcade', recordId);
      }
    }

    const overview = this.getComeOverview(publicBaseUrl);
    const record = overview.records.find(
      (r) => r.source === source && r.recordId === recordId
    );
    if (!record) {
      return { ok: false, status: 404, error: 'Updated record not found.' };
    }
    return { ok: true, record, overview };
  }

  close(): void {
    this.db.close();
  }

  async closeAsync(): Promise<void> {
    await this.flushPersistence();
    if (this.remote) {
      const remote = this.remote;
      this.remote = null;
      await remote.close();
    }
    this.db.close();
  }

  private toEnrichedPublicClaimResult(row: RawLeadRow): PublicClaimResult {
    const scoreRows = this.db
      .prepare(
        `SELECT game_id, COUNT(*) AS cnt, SUM(is_post_interaction) AS after_cnt, MAX(score) AS best
         FROM analytics_events
         WHERE lead_id = ? AND event_type = 'game_complete'
         GROUP BY game_id`
      )
      .all(row.id) as Array<{
      game_id: GameId;
      cnt: number;
      after_cnt: number | null;
      best: number | null;
    }>;

    let totalGamesPlayed = 0;
    let gamesAfterInteraction = 0;
    const bestScores: Partial<Record<GameId, number>> = {
      [row.game_played]: row.score,
    };

    for (const sr of scoreRows) {
      totalGamesPlayed += sr.cnt;
      gamesAfterInteraction += sr.after_cnt || 0;
      if (sr.game_id && typeof sr.best === 'number') {
        bestScores[sr.game_id] = Math.max(bestScores[sr.game_id] || 0, sr.best);
      }
    }

    return {
      redemptionCode: row.redemption_code,
      claimToken: row.claim_token,
      name: row.name,
      gamePlayed: row.game_played,
      score: row.score,
      targetScore: row.target_score,
      volunteerName: row.volunteer_name,
      giftClaimed: Boolean(row.gift_claimed),
      createdAt: row.created_at,
      totalGamesPlayed: Math.max(1, totalGamesPlayed),
      gamesAfterInteraction,
      bestScores,
    };
  }

  // =========================================================================
  // Christmas Evangelism (/evangelism) — Slots & Volunteer Multi-Select Sign-Up
  // =========================================================================

  private static readonly CONFIRMED_EVANGELISM_SCHEDULE: ReadonlyArray<{
    dayDate: string;
    dayLabel: string;
    location: string;
    timeLabel: string;
    leaderName: string;
    meetingPoint?: string;
    cardsPlanted?: number;
    highlightNote?: string;
    sortOrder: number;
    roster: ReadonlyArray<{ name: string; note?: string }>;
  }> = [
    {
      dayDate: '2026-12-14',
      dayLabel: 'Monday · 14 Dec',
      location: 'Tampoi',
      timeLabel: '7:30 PM',
      leaderName: 'David Prakash',
      meetingPoint: 'Kip Mall Parking',
      cardsPlanted: 51,
      highlightNote: 'Day 1 Revival Christmas kick-off — 51 invitation cards planted across Tampoi!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'David Prakash' },
        { name: 'Andrew' },
        { name: 'Roshan Mahen' },
        { name: 'Surendran' },
        { name: 'Reuben' },
      ],
    },
    {
      dayDate: '2026-12-14',
      dayLabel: 'Monday · 14 Dec',
      location: 'Larkin Flats',
      timeLabel: '6:00 PM',
      leaderName: 'Jesse',
      sortOrder: 2,
      roster: [{ name: 'Jesse' }, { name: 'Esther Steven' }],
    },
    {
      dayDate: '2026-12-15',
      dayLabel: 'Tuesday · 15 Dec',
      location: 'Villa Kristal',
      timeLabel: '7:30 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Apartment Entrance',
      cardsPlanted: 54,
      highlightNote: 'Prayed for an aunty’s newly opened makan business & kids joined to share gifts!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'Jesse' },
        { name: 'Andrew' },
        { name: 'Roshan Mahen' },
        { name: 'Jerry' },
        { name: 'Sam' },
        { name: 'Isaac' },
        { name: 'Reuben' },
      ],
    },
    {
      dayDate: '2026-12-15',
      dayLabel: 'Tuesday · 15 Dec',
      location: 'Beletime',
      timeLabel: '7:00 PM',
      leaderName: 'Hannah G',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 40,
      highlightNote: 'Met 50+ people, played Christmas games & prayed in a nearby home for a sick aunty!',
      sortOrder: 2,
      roster: [
        { name: 'Hannah G' },
        { name: 'Raveena' },
        { name: 'Rebecca' },
        { name: 'Jayden' },
        { name: 'Michelle K' },
        { name: 'Pastor Justin' },
        { name: 'Pastor James' },
      ],
    },
    {
      dayDate: '2026-12-16',
      dayLabel: 'Wednesday · 16 Dec',
      location: 'Beletime',
      timeLabel: '7:30 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 30,
      highlightNote: 'Day 3 — 30 invitations planted across Beletime & young adults ready to bring friends!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'David Prakash' },
        { name: 'Andrew' },
        { name: 'Roshan Mahen' },
        { name: 'Surendran' },
        { name: 'Reuben' },
        { name: 'Jesse' },
        { name: 'Gabriel Raj' },
        { name: 'Sheela' },
      ],
    },
    {
      dayDate: '2026-12-17',
      dayLabel: 'Thursday · 17 Dec',
      location: 'Tasek Central',
      timeLabel: '7:45 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Mall Entrance (in front of McDonald’s)',
      cardsPlanted: 40,
      highlightNote: 'Day 4 record-breaking team of 15 — 40 cards planted & Christmas Arcade launched live!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'Jesse' },
        { name: 'Andrew' },
        { name: 'Roshan Mahen' },
        { name: 'Gabriel' },
        { name: 'Gaby' },
        { name: 'Hannah G' },
        { name: 'Michelle K' },
        { name: 'Raveena' },
        { name: 'Paulina' },
        { name: 'Femilia' },
        { name: 'Sheela' },
        { name: 'Darwin' },
        { name: 'Guna' },
        { name: 'Jayden' },
      ],
    },
    {
      dayDate: '2026-12-18',
      dayLabel: 'Friday · 18 Dec',
      location: 'Kip Mall Tampoi',
      timeLabel: '8:00 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Lionmas Entrance (Mall Parking)',
      cardsPlanted: 50,
      highlightNote: 'Day 5 — 50 invitation cards planted at Kip Mall Tampoi & broke past 100+ outreach guest sign-ups!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'Jesse' },
        { name: 'Andrew' },
        { name: 'Roshan Mahen' },
        { name: 'Shane' },
        { name: 'Paulina' },
        { name: 'Michael' },
        { name: 'Adriel' },
        { name: 'Peter' },
        { name: 'Reuben' },
      ],
    },
    {
      dayDate: '2026-12-20',
      dayLabel: 'Sunday Night · 20 Dec',
      location: 'Beletime · Team A',
      timeLabel: '7:00 PM',
      leaderName: 'Andrew',
      meetingPoint: 'Beletime Entrance',
      cardsPlanted: 100,
      highlightNote:
        'Day 6 Finale — 100 invitation cards planted across Beletime & Kip Mall Tampoi! Both teams celebrated dinner together!',
      sortOrder: 1,
      roster: [
        { name: 'Keshwin Logaraja' },
        { name: 'Andrew' },
        { name: 'Hannah G' },
        { name: 'Siva' },
        { name: 'Raveena' },
        { name: 'Darwin' },
        { name: 'Adrian' },
        { name: 'Sophia' },
        { name: 'Femilia' },
        { name: 'Shane' },
        { name: 'Michael' },
        { name: 'Peter' },
      ],
    },
    {
      dayDate: '2026-12-20',
      dayLabel: 'Sunday Night · 20 Dec',
      location: 'Kip Mall Tampoi · Team B',
      timeLabel: '7:00 PM',
      leaderName: 'Jesse',
      meetingPoint: 'Mall Entrance',
      highlightNote:
        'Day 6 Finale — Team B reached Kip Mall Tampoi & joined Team A for fellowship dinner (100 combined cards planted)!',
      sortOrder: 2,
      roster: [
        { name: 'Jesse' },
        { name: 'Roshan Mahen' },
        { name: 'Sam' },
        { name: 'Isaac' },
        { name: 'Reuben' },
        { name: 'Edriel' },
        { name: 'Guna' },
        { name: 'Amalda' },
        { name: 'Selena' },
        { name: 'Lavanya' },
        { name: 'Samuel' },
      ],
    },
  ];

  private seedDefaultEvangelismSlots(): void {
    const existingCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM evangelism_slots').get() as { cnt: number }
    ).cnt;
    if (existingCount > 0) return;

    const createdAt = new Date(this.now()).toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO evangelism_slots (
         day_date, day_label, location, time_label, leader_name,
         meeting_point, cards_planted, highlight_note,
         sort_order, is_active, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    for (const d of ArcadeDatabase.CONFIRMED_EVANGELISM_SCHEDULE) {
      stmt.run(
        d.dayDate,
        d.dayLabel,
        d.location,
        d.timeLabel,
        d.leaderName,
        d.meetingPoint || '',
        d.cardsPlanted || 0,
        d.highlightNote || '',
        d.sortOrder,
        createdAt
      );
    }
  }

  /**
   * Idempotently upgrades existing v1 TBC placeholder slots (Mon 14–Fri 18 Dec)
   * to the confirmed locations/times/leaders and ensures initial team roster members exist.
   * Never overwrites future manual edits once migrated.
   */
  private upgradeEvangelismDec14To18Roster(): {
    changed: boolean;
    deletedSlotIds: number[];
    deletedSignupIds: number[];
  } {
    let changed = false;
    const deletedSlotIds: number[] = [];
    const deletedSignupIds: number[] = [];
    const createdAt = new Date(this.now()).toISOString();

    // Merge duplicate "Keshwin" + "Keshwin Logaraja" entries per slot, always keeping "Keshwin Logaraja"
    const shortKeshwinRows = this.db
      .prepare(
        "SELECT * FROM evangelism_signups WHERE LOWER(TRIM(volunteer_name)) = 'keshwin' ORDER BY id ASC"
      )
      .all() as unknown as PersistedEvangelismSignupRow[];
    for (const kRow of shortKeshwinRows) {
      const fullRow = this.db
        .prepare(
          `SELECT * FROM evangelism_signups
           WHERE slot_id = ? AND id != ?
             AND LOWER(TRIM(volunteer_name)) LIKE 'keshwin%logaraja%'
           ORDER BY CASE WHEN normalized_phone NOT LIKE 'roster:%' THEN 0 ELSE 1 END, id ASC
           LIMIT 1`
        )
        .get(kRow.slot_id, kRow.id) as PersistedEvangelismSignupRow | undefined;

      if (fullRow) {
        // Delete short duplicate first so UNIQUE(slot_id, normalized_phone) never collides if copying phone
        this.db.prepare('DELETE FROM evangelism_signups WHERE id = ?').run(kRow.id);
        deletedSignupIds.push(kRow.id);

        const nextNote =
          fullRow.notes && fullRow.notes.trim() ? fullRow.notes : (kRow.notes || '').trim();
        const shouldCopyContact =
          fullRow.normalized_phone.startsWith('roster:') &&
          !kRow.normalized_phone.startsWith('roster:');
        if (shouldCopyContact) {
          this.db
            .prepare(
              `UPDATE evangelism_signups
               SET phone = ?, normalized_phone = ?, needs_transport = ?,
                   transport_mode = ?, pickup_area = ?, notes = ?
               WHERE id = ?`
            )
            .run(
              kRow.phone,
              kRow.normalized_phone,
              kRow.needs_transport ? 1 : 0,
              kRow.transport_mode || 'own',
              kRow.pickup_area || '',
              nextNote,
              fullRow.id
            );
        } else if (nextNote !== (fullRow.notes || '')) {
          this.db
            .prepare('UPDATE evangelism_signups SET notes = ? WHERE id = ?')
            .run(nextNote, fullRow.id);
        }
        changed = true;
      } else {
        const nextPhone =
          kRow.normalized_phone === 'roster:keshwin'
            ? 'roster:keshwin-logaraja'
            : kRow.normalized_phone;
        this.db
          .prepare(
            "UPDATE evangelism_signups SET volunteer_name = 'Keshwin Logaraja', normalized_phone = ? WHERE id = ?"
          )
          .run(nextPhone, kRow.id);
        changed = true;
      }
    }

    // Merge Dec 16 (Sutera -> Tampoi), Dec 17 (Aeon Bukit Indah -> Tasek), and Dec 18 (Tampoi -> Tasek)
    // preserving every single volunteer sign-up (deduplicating cleanly when someone signed up for both).
    const mergePlans: ReadonlyArray<{
      dayDate: string;
      fromMatch: string;
      toMatch: string;
    }> = [
      { dayDate: '2026-12-16', fromMatch: 'sutera', toMatch: 'tampoi' },
      { dayDate: '2026-12-17', fromMatch: 'bukit indah', toMatch: 'tasek' },
      { dayDate: '2026-12-18', fromMatch: 'tampoi', toMatch: 'tasek' },
    ];

    for (const plan of mergePlans) {
      const daySlots = this.db
        .prepare('SELECT * FROM evangelism_slots WHERE day_date = ? ORDER BY sort_order ASC, id ASC')
        .all(plan.dayDate) as unknown as PersistedEvangelismSlotRow[];
      const fromSlot = daySlots.find((s) => s.location.toLowerCase().includes(plan.fromMatch));
      const toSlot = daySlots.find((s) => s.location.toLowerCase().includes(plan.toMatch));
      if (!fromSlot || !toSlot || fromSlot.id === toSlot.id) continue;

      const fromSignups = this.db
        .prepare('SELECT * FROM evangelism_signups WHERE slot_id = ? ORDER BY id ASC')
        .all(fromSlot.id) as unknown as PersistedEvangelismSignupRow[];

      for (const sg of fromSignups) {
        const dupInTarget = this.db
          .prepare(
            `SELECT * FROM evangelism_signups
             WHERE slot_id = ?
               AND (normalized_phone = ? OR LOWER(TRIM(volunteer_name)) = LOWER(TRIM(?)))
             LIMIT 1`
          )
          .get(toSlot.id, sg.normalized_phone, sg.volunteer_name) as
          | PersistedEvangelismSignupRow
          | undefined;

        if (dupInTarget) {
          // Delete source duplicate first to avoid UNIQUE(slot_id, normalized_phone) collision
          this.db.prepare('DELETE FROM evangelism_signups WHERE id = ?').run(sg.id);
          deletedSignupIds.push(sg.id);

          // If target row is roster-only and moved row has real contact/transport details, upgrade target row
          const shouldCopyContact =
            dupInTarget.normalized_phone.startsWith('roster:') &&
            !sg.normalized_phone.startsWith('roster:');
          const mergedNote =
            dupInTarget.notes && dupInTarget.notes.trim()
              ? dupInTarget.notes
              : (sg.notes || '').trim();
          if (shouldCopyContact) {
            this.db
              .prepare(
                `UPDATE evangelism_signups
                 SET volunteer_name = ?, phone = ?, normalized_phone = ?,
                     needs_transport = ?, transport_mode = ?, pickup_area = ?, notes = ?
                 WHERE id = ?`
              )
              .run(
                sg.volunteer_name,
                sg.phone,
                sg.normalized_phone,
                sg.needs_transport ? 1 : 0,
                sg.transport_mode || 'own',
                sg.pickup_area || '',
                mergedNote,
                dupInTarget.id
              );
          } else if (mergedNote !== (dupInTarget.notes || '')) {
            this.db
              .prepare('UPDATE evangelism_signups SET notes = ? WHERE id = ?')
              .run(mergedNote, dupInTarget.id);
          }
        } else {
          this.db
            .prepare('UPDATE evangelism_signups SET slot_id = ? WHERE id = ?')
            .run(toSlot.id, sg.id);
        }
      }

      this.db.prepare('UPDATE evangelism_slots SET sort_order = 1 WHERE id = ?').run(toSlot.id);
      this.db.prepare('DELETE FROM evangelism_slots WHERE id = ?').run(fromSlot.id);
      deletedSlotIds.push(fromSlot.id);
      changed = true;
    }

    // Remove retired Dec 22 & Dec 23 placeholder slots from existing live DBs
    const retiredRows = this.db
      .prepare(
        "SELECT id FROM evangelism_slots WHERE day_date IN ('2026-12-22', '2026-12-23') AND LOWER(location) LIKE '%tbc%'"
      )
      .all() as Array<{ id: number }>;
    for (const r of retiredRows) {
      this.db.prepare('DELETE FROM evangelism_signups WHERE slot_id = ?').run(r.id);
      this.db.prepare('DELETE FROM evangelism_slots WHERE id = ?').run(r.id);
      deletedSlotIds.push(r.id);
      changed = true;
    }

    // Retire Mon 21 Dec Paradigm Mall (Sun 20 Dec is confirmed "ONE LAST ROUND THIS YEAR"; Monday starts Follow-Up)
    const retiredMon21 = this.db
      .prepare(
        "SELECT id FROM evangelism_slots WHERE day_date = '2026-12-21' AND LOWER(location) LIKE '%paradigm%'"
      )
      .all() as Array<{ id: number }>;
    for (const r of retiredMon21) {
      const realSignups = (
        this.db
          .prepare(
            "SELECT COUNT(*) AS cnt FROM evangelism_signups WHERE slot_id = ? AND normalized_phone NOT LIKE 'roster:%'"
          )
          .get(r.id) as { cnt: number }
      ).cnt;
      if (realSignups === 0) {
        this.db.prepare('DELETE FROM evangelism_signups WHERE slot_id = ?').run(r.id);
        this.db.prepare('DELETE FROM evangelism_slots WHERE id = ?').run(r.id);
        deletedSlotIds.push(r.id);
      } else {
        this.db.prepare('UPDATE evangelism_slots SET is_active = 0 WHERE id = ?').run(r.id);
      }
      changed = true;
    }

    // Ensure Sun 20 Dec Team B (Kip Mall Tampoi · Team B, sort_order = 2) exists on live DBs that only had 1 Sun 20 slot
    const sun20TeamA = this.db
      .prepare("SELECT id FROM evangelism_slots WHERE day_date = '2026-12-20' AND sort_order = 1 LIMIT 1")
      .get() as { id: number } | undefined;
    const sun20TeamB = this.db
      .prepare("SELECT id FROM evangelism_slots WHERE day_date = '2026-12-20' AND sort_order = 2 LIMIT 1")
      .get() as { id: number } | undefined;
    if (sun20TeamA && !sun20TeamB) {
      const teamBSpec = ArcadeDatabase.CONFIRMED_EVANGELISM_SCHEDULE.find(
        (d) => d.dayDate === '2026-12-20' && d.sortOrder === 2
      );
      if (teamBSpec) {
        this.db
          .prepare(
            `INSERT INTO evangelism_slots (
               day_date, day_label, location, time_label, leader_name,
               meeting_point, cards_planted, highlight_note,
               sort_order, is_active, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          )
          .run(
            teamBSpec.dayDate,
            teamBSpec.dayLabel,
            teamBSpec.location,
            teamBSpec.timeLabel,
            teamBSpec.leaderName,
            teamBSpec.meetingPoint || '',
            teamBSpec.cardsPlanted || 0,
            teamBSpec.highlightNote || '',
            teamBSpec.sortOrder,
            createdAt
          );
        changed = true;
      }
    }

    const findSlot = this.db.prepare(
      'SELECT * FROM evangelism_slots WHERE day_date = ? AND sort_order = ? LIMIT 1'
    );
    const updateSlot = this.db.prepare(
      'UPDATE evangelism_slots SET location = ?, time_label = ?, leader_name = ? WHERE id = ?'
    );
    const findMemberByPhone = this.db.prepare(
      'SELECT id FROM evangelism_signups WHERE slot_id = ? AND normalized_phone = ?'
    );
    const findMemberByName = this.db.prepare(
      'SELECT id FROM evangelism_signups WHERE slot_id = ? AND LOWER(volunteer_name) = LOWER(?)'
    );
    const insertRosterMember = this.db.prepare(
      `INSERT INTO evangelism_signups (
         slot_id, volunteer_name, phone, normalized_phone,
         needs_transport, transport_mode, pickup_area, notes, created_at
       ) VALUES (?, ?, '', ?, 0, 'own', '', ?, ?)`
    );

    const hasRosterAlready = (
      this.db
        .prepare("SELECT COUNT(*) AS cnt FROM evangelism_signups WHERE normalized_phone LIKE 'roster:%'")
        .get() as { cnt: number }
    ).cnt;

    for (const item of ArcadeDatabase.CONFIRMED_EVANGELISM_SCHEDULE) {
      if (item.roster.length === 0) continue;
      const slot = findSlot.get(item.dayDate, item.sortOrder) as
        | PersistedEvangelismSlotRow
        | undefined;
      if (!slot) continue;

      const isOldPlaceholder =
        (slot.location.toLowerCase().includes('tbc') && !item.location.toLowerCase().includes('tbc')) ||
        (slot.leader_name.toLowerCase().includes('tbc') && !item.leaderName.toLowerCase().includes('tbc')) ||
        (slot.day_date === '2026-12-14' &&
          slot.sort_order === 1 &&
          slot.location === 'Tampoi' &&
          slot.time_label === '7:00 PM') ||
        (slot.day_date === '2026-12-15' &&
          slot.sort_order === 1 &&
          (slot.location.toLowerCase().includes('ebi shop') ||
            slot.leader_name.toLowerCase() === 'jesse')) ||
        (slot.day_date === '2026-12-16' &&
          slot.sort_order === 1 &&
          slot.location.toLowerCase() === 'tampoi') ||
        (slot.day_date === '2026-12-17' &&
          slot.sort_order === 1 &&
          slot.location === 'Tasek') ||
        (slot.day_date === '2026-12-17' &&
          slot.sort_order === 2 &&
          slot.location.toLowerCase().includes('bukit indah') &&
          slot.time_label === '7:00 PM') ||
        (slot.day_date === '2026-12-18' &&
          slot.sort_order === 1 &&
          slot.location === 'Tasek') ||
        (slot.day_date === '2026-12-20' &&
          slot.sort_order === 1 &&
          (slot.location === 'Tasek' || slot.location === 'Mid Valley')) ||
        (slot.day_date === '2026-12-21' &&
          slot.sort_order === 1 &&
          slot.location === 'Paradigm Mall' &&
          slot.time_label === '7:45 PM');

      if (isOldPlaceholder) {
        updateSlot.run(item.location, item.timeLabel, item.leaderName, slot.id);
        changed = true;
      }

      // Idempotently populate confirmed meeting point, cards planted & highlight testimony from group reports
      const needCardsSync = Boolean(item.cardsPlanted && item.cardsPlanted > 0 && !(slot.cards_planted && slot.cards_planted > 0));
      const isOldDec16KipMall =
        slot.day_date === '2026-12-16' &&
        slot.sort_order === 1 &&
        (slot.meeting_point || '').trim().toLowerCase() === 'kip mall parking';
      const needMeetSync = Boolean(
        item.meetingPoint && (!(slot.meeting_point || '').trim() || isOldDec16KipMall)
      );
      const isOldDec20PreWrapNote =
        slot.day_date === '2026-12-20' &&
        (slot.highlight_note || '').includes('ONE LAST ROUND THIS YEAR');
      const needHighlightSync = Boolean(
        item.highlightNote && (!(slot.highlight_note || '').trim() || isOldDec20PreWrapNote)
      );
      if (needCardsSync || needMeetSync || needHighlightSync) {
        this.db
          .prepare(
            `UPDATE evangelism_slots
             SET meeting_point = CASE
                   WHEN TRIM(meeting_point) = '' OR (day_date = '2026-12-16' AND sort_order = 1 AND LOWER(TRIM(meeting_point)) = 'kip mall parking')
                   THEN ? ELSE meeting_point END,
                 cards_planted = CASE WHEN cards_planted = 0 THEN ? ELSE cards_planted END,
                 highlight_note = CASE
                   WHEN TRIM(highlight_note) = '' OR (day_date = '2026-12-20' AND highlight_note LIKE '%ONE LAST ROUND THIS YEAR%')
                   THEN ? ELSE highlight_note END
             WHERE id = ?`
          )
          .run(item.meetingPoint || '', item.cardsPlanted || 0, item.highlightNote || '', slot.id);
        changed = true;
      }

      // On Sun 20 Dec Team A, replace pre-event roster:michelle-k with confirmed Peter if present
      if (item.dayDate === '2026-12-20' && item.sortOrder === 1) {
        const oldMichelle = this.db
          .prepare(
            "SELECT id FROM evangelism_signups WHERE slot_id = ? AND normalized_phone = 'roster:michelle-k'"
          )
          .get(slot.id) as { id: number } | undefined;
        if (oldMichelle) {
          this.db.prepare('DELETE FROM evangelism_signups WHERE id = ?').run(oldMichelle.id);
          deletedSignupIds.push(oldMichelle.id);
          changed = true;
        }
      }

      // Sync roster members for Dec 14–20 confirmed group rosters (deduplicating against existing website sign-ups)
      const shouldSyncRoster =
        hasRosterAlready === 0 ||
        isOldPlaceholder ||
        needCardsSync ||
        needMeetSync ||
        item.dayDate === '2026-12-14' ||
        item.dayDate === '2026-12-15' ||
        item.dayDate === '2026-12-16' ||
        item.dayDate === '2026-12-17' ||
        item.dayDate === '2026-12-18' ||
        item.dayDate === '2026-12-20';
      if (shouldSyncRoster) {
        const existingNamesOnSlot = (
          this.db
            .prepare('SELECT volunteer_name FROM evangelism_signups WHERE slot_id = ?')
            .all(slot.id) as Array<{ volunteer_name: string }>
        ).map((r) => r.volunteer_name.trim().toLowerCase());

        for (const member of item.roster) {
          const slug = member.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
          const rosterPhone = `roster:${slug}`;
          const existsPhone = findMemberByPhone.get(slot.id, rosterPhone);
          const existsName = findMemberByName.get(slot.id, member.name);
          const targetLower = member.name.trim().toLowerCase();
          const targetFirst = targetLower.split(/\s+/)[0];
          const fuzzyMatch = existingNamesOnSlot.some((existingName) => {
            if (existingName === targetLower) return true;
            // Avoid duplicating "Reuben" when "Reuben Nathan" already signed up, or "Sheela" vs "Sis Sheela"
            const existingTokens = existingName.replace(/^(sis|bro|ps|pastor|mdm)\.?\s+/i, '').split(/\s+/);
            const targetTokens = targetLower.replace(/^(sis|bro|ps|pastor|mdm)\.?\s+/i, '').split(/\s+/);
            if (targetTokens.length === 1 && existingTokens[0] === targetTokens[0]) return true;
            if (existingTokens.length === 1 && targetTokens[0] === existingTokens[0]) return true;
            return targetFirst.length >= 4 && existingName.includes(targetLower);
          });
          if (!existsPhone && !existsName && !fuzzyMatch) {
            insertRosterMember.run(
              slot.id,
              member.name,
              rosterPhone,
              member.note || '',
              createdAt
            );
            existingNamesOnSlot.push(targetLower);
            changed = true;
          }
        }
      }
    }

    return { changed, deletedSlotIds, deletedSignupIds };
  }

  private toMalaysiaDateIso(isoTimestamp: string): string {
    const ms = Date.parse(isoTimestamp || '');
    if (!Number.isFinite(ms)) return '';
    const myt = new Date(ms + 8 * 60 * 60 * 1000);
    return myt.toISOString().slice(0, 10);
  }

  /**
   * Maps Johor Bahru street-outreach guest sign-ups (direct /register guests + non-church-member
   * JB Street Arcade leads, deduplicated by phone) to the matching evangelism slot on their
   * Malaysia Time (GMT+8) outreach date. When a day has multiple slots, volunteer/leader name
   * hints attribute sign-ups to the exact team; unmatched sign-ups go to the primary slot on that date.
   */
  private computeEvangelismGuestSignupsBySlot(
    slotRows: PersistedEvangelismSlotRow[],
    memberNamesBySlot: Map<number, string[]>,
    publicBaseUrl = ''
  ): Map<number, EvangelismOutreachGuestRecord[]> {
    const bySlot = new Map<number, EvangelismOutreachGuestRecord[]>();
    if (slotRows.length === 0) return bySlot;

    const slotsByDate = new Map<string, PersistedEvangelismSlotRow[]>();
    for (const s of slotRows) {
      const list = slotsByDate.get(s.day_date) ?? [];
      list.push(s);
      slotsByDate.set(s.day_date, list);
    }

    const pickSlotIdForDate = (dayDate: string, volunteerHint: string): number | null => {
      const candidates = slotsByDate.get(dayDate);
      if (!candidates || candidates.length === 0) return null;
      if (candidates.length === 1) return candidates[0].id;

      const hint = (volunteerHint || '').trim().toLowerCase();
      if (
        hint &&
        hint !== 'direct arcade scan' &&
        hint !== GUEST_SIGNUP_DEFAULT_INVITER.toLowerCase()
      ) {
        const hintFirst = hint.split(/\s+/)[0];
        for (const cand of candidates) {
          const leaderLower = (cand.leader_name || '').trim().toLowerCase();
          if (
            leaderLower &&
            (leaderLower.includes(hint) ||
              hint.includes(leaderLower) ||
              (hintFirst.length >= 3 && leaderLower.split(/\s+/)[0] === hintFirst))
          ) {
            return cand.id;
          }
          const rosterNames = memberNamesBySlot.get(cand.id) ?? [];
          for (const rn of rosterNames) {
            const rnLower = rn.trim().toLowerCase();
            if (
              rnLower &&
              (rnLower.includes(hint) ||
                hint.includes(rnLower) ||
                (hintFirst.length >= 3 && rnLower.split(/\s+/)[0] === hintFirst))
            ) {
              return cand.id;
            }
          }
        }
      }
      return candidates[0].id;
    };

    const settings = this.getSettings();
    const soulRows = this.db
      .prepare('SELECT * FROM soul_registrations ORDER BY id DESC')
      .all() as unknown as PersistedSoulRegistrationRow[];
    const leadRows = this.db
      .prepare('SELECT * FROM leads ORDER BY id DESC')
      .all() as unknown as RawLeadRow[];

    const reminderSentMap = new Map<string, { at: string; by: string }>();
    const wishesSentMap = new Map<string, { at: string; by: string }>();
    const campaignMsgRows = this.db
      .prepare(
        `SELECT record_source, record_id, action_type, detail, actor_name, created_at
         FROM followup_action_logs
         WHERE action_type IN ('send_reminder_click', 'send_wishes_click')
            OR detail IN ('reminder_tmr', 'thank_you')
         ORDER BY id ASC`
      )
      .all() as Array<{
      record_source: string;
      record_id: number;
      action_type: string;
      detail: string;
      actor_name: string;
      created_at: string;
    }>;
    for (const row of campaignMsgRows) {
      const uidKey = `${row.record_source}-${row.record_id}`;
      if (row.action_type === 'send_reminder_click' || row.detail === 'reminder_tmr') {
        reminderSentMap.set(uidKey, { at: row.created_at || '', by: row.actor_name || '' });
      }
      if (row.action_type === 'send_wishes_click' || row.detail === 'thank_you') {
        wishesSentMap.set(uidKey, { at: row.created_at || '', by: row.actor_name || '' });
      }
    }

    const existingSoulPhones = new Set<string>();
    for (const sr of soulRows) {
      const p1 = (sr.soul_normalized_phone || '').trim();
      if (p1.length >= 8) existingSoulPhones.add(p1);
      if (this.resolveSoulPersonType(sr) === 'church_member') {
        const p2 = (sr.member_normalized_phone || '').trim();
        if (p2.length >= 8) existingSoulPhones.add(p2);
      }
    }

    // 1. Direct /register JB guests signed up on outreach dates
    for (const sr of soulRows) {
      const isSgSoul =
        sr.church_zone === SG_GUEST_SIGNUP_ZONE || /^SG-/i.test(sr.confirmation_code || '');
      if (isSgSoul) continue;
      const personType = this.resolveSoulPersonType(sr);
      if (personType !== 'direct_guest') continue;

      const dayDate = this.toMalaysiaDateIso(sr.created_at);
      const slotId = pickSlotIdForDate(dayDate, sr.member_name);
      if (slotId === null) continue;

      const rec = this.toSoulRegistrationRecord(sr, settings, publicBaseUrl);
      const list = bySlot.get(slotId) ?? [];
      list.push({
        uid: `register-${rec.id}`,
        source: 'register',
        name: rec.soulName,
        phone: rec.soulPhone,
        seats: rec.memberCount,
        needsTransport: rec.needsTransport,
        pickupArea: rec.pickupArea,
        transportPickupTime: sr.transport_pickup_time || '',
        transportDriver: sr.transport_driver || '',
        transportStatus: this.normalizeTransportStatus(sr.transport_status),
        createdAt: rec.createdAt,
        whatsappUrl: rec.soulWhatsappUrl,
      });
      bySlot.set(slotId, list);
    }

    // 2. Non-church-member JB Street Arcade guests (excluding phones already in soul_registrations)
    for (const l of leadRows) {
      if (l.is_church_member) continue;
      const isSgLead = /^singapore\b/i.test((l.volunteer_name || '').trim());
      if (isSgLead) continue;
      const cleanPhone = (l.normalized_phone || '').trim();
      if (cleanPhone.length >= 8 && existingSoulPhones.has(cleanPhone)) continue;

      const dayDate = this.toMalaysiaDateIso(l.created_at);
      const slotId = pickSlotIdForDate(dayDate, l.volunteer_name);
      if (slotId === null) continue;

      const waUrl = buildPersonalWhatsAppUrl({
        normalizedPhone: l.normalized_phone,
        guestName: l.name,
        volunteerName: l.volunteer_name,
        claimToken: l.claim_token,
        settings,
        publicBaseUrl,
      });

      const list = bySlot.get(slotId) ?? [];
      list.push({
        uid: `arcade-${l.id}`,
        source: 'arcade',
        name: l.name,
        phone: l.raw_phone,
        seats: 1,
        gamePlayed: l.game_played,
        score: l.score,
        needsTransport: Boolean(l.needs_transport),
        pickupArea: l.pickup_area || '',
        transportPickupTime: l.transport_pickup_time || '',
        transportDriver: l.transport_driver || '',
        transportStatus: this.normalizeTransportStatus(l.transport_status),
        createdAt: l.created_at,
        whatsappUrl: waUrl,
      });
      bySlot.set(slotId, list);
    }

    for (const list of bySlot.values()) {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return bySlot;
  }

  listPublicEvangelismSlots(): EvangelismSlotPublic[] {
    const slotRows = this.db
      .prepare(
        `SELECT * FROM evangelism_slots
         WHERE is_active = 1
         ORDER BY day_date ASC, sort_order ASC, id ASC`
      )
      .all() as unknown as PersistedEvangelismSlotRow[];

    const signupRows = this.db
      .prepare(
        `SELECT slot_id, volunteer_name, notes
         FROM evangelism_signups
         ORDER BY id ASC`
      )
      .all() as Array<{ slot_id: number; volunteer_name: string; notes: string }>;

    const membersBySlot = new Map<number, EvangelismMemberBadge[]>();
    const memberNamesBySlot = new Map<number, string[]>();
    for (const r of signupRows) {
      const cleanName = (r.volunteer_name || '').trim();
      if (!cleanName) continue;
      const cleanNote = (r.notes || '').trim();
      const badge: EvangelismMemberBadge = cleanNote
        ? { name: cleanName, note: cleanNote }
        : { name: cleanName };
      const list = membersBySlot.get(r.slot_id) ?? [];
      list.push(badge);
      membersBySlot.set(r.slot_id, list);

      const names = memberNamesBySlot.get(r.slot_id) ?? [];
      names.push(cleanName);
      memberNamesBySlot.set(r.slot_id, names);
    }

    const guestSignupsBySlot = this.computeEvangelismGuestSignupsBySlot(slotRows, memberNamesBySlot);

    return slotRows.map((r) => {
      const members = membersBySlot.get(r.id) ?? [];
      const guestSignups = guestSignupsBySlot.get(r.id) ?? [];
      const guestSeatsCount = guestSignups.reduce((sum, g) => sum + g.seats, 0);
      return {
        id: r.id,
        dayDate: r.day_date,
        dayLabel: r.day_label,
        location: r.location,
        timeLabel: r.time_label,
        leaderName: r.leader_name,
        meetingPoint: r.meeting_point || '',
        cardsPlanted: Math.max(0, Number(r.cards_planted ?? 0)),
        highlightNote: r.highlight_note || '',
        sortOrder: Number(r.sort_order) || 0,
        isActive: Boolean(r.is_active),
        volunteerCount: members.length,
        members,
        guestSignupsCount: guestSignups.length,
        guestSeatsCount,
      };
    });
  }

  signupForEvangelism(
    input: EvangelismSignupInput
  ):
    | { ok: true; result: EvangelismSignupResult }
    | { ok: false; status: number; error: string } {
    const name = (input.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2) {
      return { ok: false, status: 400, error: 'Please enter your full name (at least 2 characters).' };
    }

    const settings = this.getSettings();
    const defaultCc = input.countryCode || settings.defaultCountryCode || '60';
    const rawPhone = (input.phone || '').trim().slice(0, 30);
    const phoneRes = normalizePhoneForWhatsApp(rawPhone, defaultCc);
    if (!phoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: phoneRes.error || 'Please enter a valid mobile / WhatsApp number.',
      };
    }

    const uniqueSlotIds = Array.from(
      new Set(
        (Array.isArray(input.slotIds) ? input.slotIds : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );
    if (uniqueSlotIds.length === 0) {
      return { ok: false, status: 400, error: 'Please select at least one evangelism slot.' };
    }

    const placeholders = uniqueSlotIds.map(() => '?').join(', ');
    const validSlots = this.db
      .prepare(
        `SELECT * FROM evangelism_slots
         WHERE is_active = 1 AND id IN (${placeholders})
         ORDER BY day_date ASC, sort_order ASC, id ASC`
      )
      .all(...uniqueSlotIds) as unknown as PersistedEvangelismSlotRow[];

    if (validSlots.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'The selected evangelism slots are no longer available. Please refresh and try again.',
      };
    }

    const notes = (input.notes || '').trim().slice(0, 240);
    const transportMode: EvangelismTransportMode =
      input.transportMode === 'need_ride' || input.transportMode === 'can_drive'
        ? input.transportMode
        : input.needsTransport
          ? 'need_ride'
          : 'own';
    const needsTransport = transportMode === 'need_ride';
    const pickupArea = (input.pickupArea || '').trim().slice(0, 120);
    const createdAt = new Date(this.now()).toISOString();
    const insertedIds: number[] = [];
    let alreadySignedUpCount = 0;

    const findExisting = this.db.prepare(
      'SELECT id FROM evangelism_signups WHERE slot_id = ? AND normalized_phone = ?'
    );
    const findRosterMatch = this.db.prepare(
      "SELECT id FROM evangelism_signups WHERE slot_id = ? AND normalized_phone LIKE 'roster:%' AND LOWER(volunteer_name) = LOWER(?) LIMIT 1"
    );
    const insertSignup = this.db.prepare(
      `INSERT INTO evangelism_signups (
         slot_id, volunteer_name, phone, normalized_phone,
         needs_transport, transport_mode, pickup_area, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updateExisting = this.db.prepare(
      `UPDATE evangelism_signups
       SET volunteer_name = ?,
           phone = ?,
           normalized_phone = ?,
           needs_transport = ?,
           transport_mode = ?,
           pickup_area = CASE WHEN ? != '' THEN ? ELSE pickup_area END,
           notes = CASE WHEN ? != '' THEN ? ELSE notes END
       WHERE id = ?`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const slot of validSlots) {
        const existing = (findExisting.get(slot.id, phoneRes.normalizedPhone) ||
          findRosterMatch.get(slot.id, name)) as { id: number } | undefined;
        if (existing) {
          alreadySignedUpCount += 1;
          updateExisting.run(
            name,
            rawPhone,
            phoneRes.normalizedPhone,
            needsTransport ? 1 : 0,
            transportMode,
            pickupArea,
            pickupArea,
            notes,
            notes,
            existing.id
          );
          insertedIds.push(existing.id);
        } else {
          const info = insertSignup.run(
            slot.id,
            name,
            rawPhone,
            phoneRes.normalizedPhone,
            needsTransport ? 1 : 0,
            transportMode,
            pickupArea,
            notes,
            createdAt
          );
          insertedIds.push(Number(info.lastInsertRowid));
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    for (const id of insertedIds) {
      this.syncEvangelismSignupById(id);
    }

    const confirmedIds = new Set(validSlots.map((s) => s.id));
    const confirmedSlots = this.listPublicEvangelismSlots().filter((s) => confirmedIds.has(s.id));

    return {
      ok: true,
      result: {
        volunteerName: name,
        phone: rawPhone,
        normalizedPhone: phoneRes.normalizedPhone,
        needsTransport,
        transportMode,
        pickupArea,
        addedCount: validSlots.length - alreadySignedUpCount,
        alreadySignedUpCount,
        confirmedSlots,
      },
    };
  }

  getEvangelismAdminOverview(publicBaseUrl = ''): EvangelismAdminResponse {
    const slotRows = this.db
      .prepare('SELECT * FROM evangelism_slots ORDER BY day_date ASC, sort_order ASC, id ASC')
      .all() as unknown as PersistedEvangelismSlotRow[];
    const signupRows = this.db
      .prepare('SELECT * FROM evangelism_signups ORDER BY id ASC')
      .all() as unknown as PersistedEvangelismSignupRow[];

    const bySlot = new Map<number, EvangelismSignupRecord[]>();
    const memberNamesBySlot = new Map<number, string[]>();
    const uniqueVolunteers = new Set<string>();
    const transportVolunteers = new Set<string>();
    const slotLookup = new Map<number, PersistedEvangelismSlotRow>();
    for (const s of slotRows) {
      slotLookup.set(s.id, s);
    }

    for (const sg of signupRows) {
      const isRosterOnly = sg.normalized_phone.startsWith('roster:');
      const uniqueKey = isRosterOnly
        ? `name:${sg.volunteer_name.trim().toLowerCase()}`
        : sg.normalized_phone;
      uniqueVolunteers.add(uniqueKey);
      const transportMode: EvangelismTransportMode =
        sg.transport_mode === 'need_ride' || sg.transport_mode === 'can_drive'
          ? sg.transport_mode
          : sg.needs_transport
            ? 'need_ride'
            : 'own';
      const needsTransport = transportMode === 'need_ride' || Boolean(sg.needs_transport);
      if (needsTransport) {
        transportVolunteers.add(uniqueKey);
      }
      const pickupArea = sg.pickup_area || '';
      const slot = slotLookup.get(sg.slot_id);
      const transportLine = needsTransport
        ? `\n🚗 Noted that you need transport${pickupArea ? ` (Pickup: ${pickupArea})` : ''} — we will arrange a ride for you!`
        : transportMode === 'can_drive'
          ? '\n🚐 Thank you for offering carpool transport!'
          : '';
      const msg = slot
        ? `Hi ${sg.volunteer_name}! 🎄 Thank you for signing up for Christmas Evangelism on *${slot.day_label}* at *${slot.location}* (${slot.time_label}, led by ${slot.leader_name}).${transportLine} See you there!`
        : `Hi ${sg.volunteer_name}! 🎄 Thank you for signing up for Christmas Evangelism!${transportLine}`;
      const rec: EvangelismSignupRecord = {
        id: sg.id,
        slotId: sg.slot_id,
        volunteerName: sg.volunteer_name,
        phone: sg.phone,
        normalizedPhone: sg.normalized_phone,
        needsTransport,
        transportMode,
        pickupArea,
        notes: sg.notes || '',
        createdAt: sg.created_at,
        whatsappUrl: isRosterOnly
          ? ''
          : `https://wa.me/${sg.normalized_phone}?text=${encodeURIComponent(msg)}`,
      };
      const arr = bySlot.get(sg.slot_id) ?? [];
      arr.push(rec);
      bySlot.set(sg.slot_id, arr);

      const names = memberNamesBySlot.get(sg.slot_id) ?? [];
      names.push(sg.volunteer_name);
      memberNamesBySlot.set(sg.slot_id, names);
    }

    const guestSignupsBySlot = this.computeEvangelismGuestSignupsBySlot(
      slotRows,
      memberNamesBySlot,
      publicBaseUrl
    );

    const slots: EvangelismSlotAdmin[] = slotRows.map((r) => {
      const volunteers = bySlot.get(r.id) ?? [];
      const members: EvangelismMemberBadge[] = volunteers.map((v) =>
        v.notes ? { name: v.volunteerName, note: v.notes } : { name: v.volunteerName }
      );
      const guestSignups = guestSignupsBySlot.get(r.id) ?? [];
      const guestSeatsCount = guestSignups.reduce((sum, g) => sum + g.seats, 0);
      return {
        id: r.id,
        dayDate: r.day_date,
        dayLabel: r.day_label,
        location: r.location,
        timeLabel: r.time_label,
        leaderName: r.leader_name,
        meetingPoint: r.meeting_point || '',
        cardsPlanted: Math.max(0, Number(r.cards_planted ?? 0)),
        highlightNote: r.highlight_note || '',
        sortOrder: Number(r.sort_order) || 0,
        isActive: Boolean(r.is_active),
        volunteerCount: volunteers.length,
        members,
        volunteers,
        guestSignupsCount: guestSignups.length,
        guestSeatsCount,
        guestSignups,
      };
    });

    const totalCardsPlanted = slots.reduce((sum, s) => sum + (s.cardsPlanted || 0), 0);
    const totalOutreachGuestSignups = slots.reduce((sum, s) => sum + s.guestSignupsCount, 0);
    const totalOutreachGuestSeats = slots.reduce((sum, s) => sum + s.guestSeatsCount, 0);

    return {
      totalUniqueVolunteers: uniqueVolunteers.size,
      totalSlotSignups: signupRows.length,
      totalNeedTransport: transportVolunteers.size,
      totalCardsPlanted,
      totalOutreachGuestSignups,
      totalOutreachGuestSeats,
      activeSlotsCount: slots.filter((s) => s.isActive).length,
      slots,
    };
  }

  createEvangelismSlot(input: EvangelismSlotMutationInput): EvangelismSlotAdmin {
    const dayDate = (input.dayDate || '').trim().slice(0, 20);
    const dayLabel = (input.dayLabel || '').trim().slice(0, 60);
    const location = (input.location || '').trim().slice(0, 100);
    const timeLabel = (input.timeLabel || '').trim().slice(0, 40) || '7:30 PM';
    const leaderName = (input.leaderName || '').trim().slice(0, 80) || 'Leader TBC';
    const meetingPoint = (input.meetingPoint || '').trim().slice(0, 120);
    const cardsPlanted = Number.isFinite(Number(input.cardsPlanted))
      ? Math.max(0, Math.round(Number(input.cardsPlanted)))
      : 0;
    const highlightNote = (input.highlightNote || '').trim().slice(0, 240);
    const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 1;
    const isActive = input.isActive !== false ? 1 : 0;
    const createdAt = new Date(this.now()).toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO evangelism_slots (
           day_date, day_label, location, time_label, leader_name,
           meeting_point, cards_planted, highlight_note,
           sort_order, is_active, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        dayDate,
        dayLabel,
        location,
        timeLabel,
        leaderName,
        meetingPoint,
        cardsPlanted,
        highlightNote,
        sortOrder,
        isActive,
        createdAt
      );
    const id = Number(info.lastInsertRowid);
    this.syncEvangelismSlotById(id);

    return {
      id,
      dayDate,
      dayLabel,
      location,
      timeLabel,
      leaderName,
      meetingPoint,
      cardsPlanted,
      highlightNote,
      sortOrder,
      isActive: Boolean(isActive),
      volunteerCount: 0,
      members: [],
      volunteers: [],
      guestSignupsCount: 0,
      guestSeatsCount: 0,
      guestSignups: [],
    };
  }

  updateEvangelismSlot(
    id: number,
    patch: Partial<EvangelismSlotMutationInput>
  ): EvangelismSlotAdmin | null {
    const existing = this.db
      .prepare('SELECT * FROM evangelism_slots WHERE id = ?')
      .get(id) as unknown as PersistedEvangelismSlotRow | undefined;
    if (!existing) return null;

    const dayDate =
      typeof patch.dayDate === 'string' && patch.dayDate.trim()
        ? patch.dayDate.trim().slice(0, 20)
        : existing.day_date;
    const dayLabel =
      typeof patch.dayLabel === 'string' && patch.dayLabel.trim()
        ? patch.dayLabel.trim().slice(0, 60)
        : existing.day_label;
    const location =
      typeof patch.location === 'string' && patch.location.trim()
        ? patch.location.trim().slice(0, 100)
        : existing.location;
    const timeLabel =
      typeof patch.timeLabel === 'string' && patch.timeLabel.trim()
        ? patch.timeLabel.trim().slice(0, 40)
        : existing.time_label;
    const leaderName =
      typeof patch.leaderName === 'string' && patch.leaderName.trim()
        ? patch.leaderName.trim().slice(0, 80)
        : existing.leader_name;
    const meetingPoint =
      typeof patch.meetingPoint === 'string'
        ? patch.meetingPoint.trim().slice(0, 120)
        : existing.meeting_point || '';
    const cardsPlanted =
      typeof patch.cardsPlanted === 'number' && Number.isFinite(patch.cardsPlanted)
        ? Math.max(0, Math.round(patch.cardsPlanted))
        : Math.max(0, Number(existing.cards_planted ?? 0));
    const highlightNote =
      typeof patch.highlightNote === 'string'
        ? patch.highlightNote.trim().slice(0, 240)
        : existing.highlight_note || '';
    const sortOrder =
      typeof patch.sortOrder === 'number' && Number.isFinite(patch.sortOrder)
        ? Math.round(patch.sortOrder)
        : existing.sort_order;
    const isActive =
      typeof patch.isActive === 'boolean' ? (patch.isActive ? 1 : 0) : existing.is_active;

    this.db
      .prepare(
        `UPDATE evangelism_slots
         SET day_date = ?, day_label = ?, location = ?, time_label = ?, leader_name = ?,
             meeting_point = ?, cards_planted = ?, highlight_note = ?,
             sort_order = ?, is_active = ?
         WHERE id = ?`
      )
      .run(
        dayDate,
        dayLabel,
        location,
        timeLabel,
        leaderName,
        meetingPoint,
        cardsPlanted,
        highlightNote,
        sortOrder,
        isActive,
        id
      );

    this.syncEvangelismSlotById(id);
    const overview = this.getEvangelismAdminOverview();
    return overview.slots.find((s) => s.id === id) ?? null;
  }

  deleteEvangelismSlot(id: number): boolean {
    const existing = this.db
      .prepare('SELECT id FROM evangelism_slots WHERE id = ?')
      .get(id) as { id: number } | undefined;
    if (!existing) return false;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM evangelism_signups WHERE slot_id = ?').run(id);
      this.db.prepare('DELETE FROM evangelism_slots WHERE id = ?').run(id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    if (this.remote) {
      this.enqueueRemote(async (remote) => {
        if (remote.deleteEvangelismSlot) {
          await remote.deleteEvangelismSlot(id);
        }
      });
    }
    return true;
  }

  deleteEvangelismSignup(id: number): boolean {
    const existing = this.db
      .prepare('SELECT id FROM evangelism_signups WHERE id = ?')
      .get(id) as { id: number } | undefined;
    if (!existing) return false;

    this.db.prepare('DELETE FROM evangelism_signups WHERE id = ?').run(id);
    if (this.remote) {
      this.enqueueRemote(async (remote) => {
        if (remote.deleteEvangelismSignup) {
          await remote.deleteEvangelismSignup(id);
        }
      });
    }
    return true;
  }

  /* ==========================================================================
     /homechurchselesajaya — Christmas @ Home Church Newcomer Sign-Up
     ========================================================================== */

  private syncHomeChurchNewcomerById(id: number): void {
    if (!this.remote) return;
    const row = this.db
      .prepare('SELECT * FROM home_church_newcomers WHERE id = ?')
      .get(id) as PersistedHomeChurchNewcomerRow | undefined;
    if (!row) return;
    this.enqueueRemote(async (remote) => {
      if (remote.upsertHomeChurchNewcomer) {
        await remote.upsertHomeChurchNewcomer(row);
      }
    });
  }

  submitHomeChurchNewcomer(
    groupSlug: string,
    input: HomeChurchNewcomerInput
  ):
    | { ok: true; result: HomeChurchSignupResult; totalCount: number }
    | { ok: false; status: number; error: string } {
    const cleanSlug = (groupSlug || 'selesajaya').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'selesajaya';
    const name = (input.name || '').trim().slice(0, 80);
    if (name.length < 2) {
      return { ok: false, status: 400, error: 'Please enter the newcomer’s full name.' };
    }

    const rawPhone = (input.phone || '').trim().slice(0, 32);
    const phoneRes = normalizePhoneForWhatsApp(rawPhone, input.countryCode || '60');
    if (!phoneRes.valid) {
      return { ok: false, status: 400, error: phoneRes.error || 'Please enter a valid mobile number.' };
    }

    const invitedBy = (input.invitedBy || '').trim().slice(0, 80);
    if (invitedBy.length < 2) {
      return { ok: false, status: 400, error: 'Please enter who brought / invited them.' };
    }

    const createdAt = new Date(this.now()).toISOString();
    const existing = this.db
      .prepare(
        'SELECT id, created_at FROM home_church_newcomers WHERE group_slug = ? AND normalized_phone = ?'
      )
      .get(cleanSlug, phoneRes.normalizedPhone) as { id: number; created_at: string } | undefined;

    let id: number;
    let updatedExisting = false;
    let savedCreatedAt = createdAt;

    if (existing) {
      updatedExisting = true;
      id = existing.id;
      savedCreatedAt = existing.created_at || createdAt;
      this.db
        .prepare(
          `UPDATE home_church_newcomers
           SET guest_name = ?, phone = ?, invited_by = ?
           WHERE id = ?`
        )
        .run(name, rawPhone, invitedBy, id);
    } else {
      const info = this.db
        .prepare(
          `INSERT INTO home_church_newcomers (
             group_slug, guest_name, phone, normalized_phone, invited_by, created_at
           ) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(cleanSlug, name, rawPhone, phoneRes.normalizedPhone, invitedBy, createdAt);
      id = Number(info.lastInsertRowid);
    }

    this.syncHomeChurchNewcomerById(id);

    const totalCount = this.getHomeChurchPublicSummary(cleanSlug).totalCount;
    return {
      ok: true,
      totalCount,
      result: {
        id,
        groupSlug: cleanSlug,
        name,
        phone: rawPhone,
        normalizedPhone: phoneRes.normalizedPhone,
        invitedBy,
        updatedExisting,
        createdAt: savedCreatedAt,
      },
    };
  }

  getHomeChurchPublicSummary(groupSlug = 'selesajaya'): { groupSlug: string; totalCount: number } {
    const cleanSlug = (groupSlug || 'selesajaya').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'selesajaya';
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM home_church_newcomers WHERE group_slug = ?')
      .get(cleanSlug) as { cnt: number };
    return { groupSlug: cleanSlug, totalCount: Number(row?.cnt || 0) };
  }

  getHomeChurchAdminOverview(groupSlug = 'selesajaya'): HomeChurchAdminResponse {
    const cleanSlug = (groupSlug || 'selesajaya').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'selesajaya';
    const rows = this.db
      .prepare(
        'SELECT * FROM home_church_newcomers WHERE group_slug = ? ORDER BY id DESC'
      )
      .all(cleanSlug) as unknown as PersistedHomeChurchNewcomerRow[];

    const newcomers: HomeChurchNewcomerRecord[] = rows.map((r) => {
      const msg = `Hi ${r.guest_name}! 🎄 So wonderful having you join us for *Christmas @ Home Church* (Selesa Jaya) at Bro Mahendran & Sis Jessica's place! Thank you for coming with ${r.invited_by} — we'd also love to welcome you to our main Christmas Celebration on *Thu, 24 Dec (7:30 PM)* at Menara Zurich, Level 8! ✨`;
      return {
        id: r.id,
        groupSlug: r.group_slug,
        name: r.guest_name,
        phone: r.phone,
        normalizedPhone: r.normalized_phone,
        invitedBy: r.invited_by,
        createdAt: r.created_at,
        whatsappUrl: `https://wa.me/${r.normalized_phone}?text=${encodeURIComponent(msg)}`,
      };
    });

    return {
      groupSlug: cleanSlug,
      totalCount: newcomers.length,
      newcomers,
    };
  }

  deleteHomeChurchNewcomer(id: number): { deleted: boolean; groupSlug: string } {
    const existing = this.db
      .prepare('SELECT id, group_slug FROM home_church_newcomers WHERE id = ?')
      .get(id) as { id: number; group_slug: string } | undefined;
    if (!existing) return { deleted: false, groupSlug: 'selesajaya' };

    this.db.prepare('DELETE FROM home_church_newcomers WHERE id = ?').run(id);
    if (this.remote) {
      this.enqueueRemote(async (remote) => {
        if (remote.deleteHomeChurchNewcomer) {
          await remote.deleteHomeChurchNewcomer(id);
        }
      });
    }
    return { deleted: true, groupSlug: existing.group_slug || 'selesajaya' };
  }

  /* ==========================================================================
     Christmas @ Shane Home — Isolated Home Party Arcade, TV Screen & Host Admin
     ========================================================================== */

  private syncShanePlayerById(id: number): void {
    if (!this.remote?.upsertShanePlayer) return;
    const row = this.db
      .prepare('SELECT * FROM shane_players WHERE id = ?')
      .get(id) as unknown as PersistedShanePlayerRow | undefined;
    if (!row) return;
    const upsert = this.remote.upsertShanePlayer.bind(this.remote);
    this.enqueueRemote(() => upsert(row));
  }

  private syncDeleteShanePlayer(id: number): void {
    if (!this.remote?.deleteShanePlayer) return;
    const del = this.remote.deleteShanePlayer.bind(this.remote);
    this.enqueueRemote(() => del(id));
  }

  private syncShaneRunById(runId: string): void {
    if (!this.remote?.upsertShaneRun) return;
    const row = this.db
      .prepare('SELECT * FROM shane_runs WHERE id = ?')
      .get(runId) as unknown as PersistedShaneRunRow | undefined;
    if (!row) return;
    const upsert = this.remote.upsertShaneRun.bind(this.remote);
    this.enqueueRemote(() => upsert(row));
  }

  private toShanePlayerProfile(row: PersistedShanePlayerRow): ShanePlayerProfile {
    const scoreRows = this.db
      .prepare(
        `SELECT game_id, MAX(score) AS best, COUNT(*) AS plays
         FROM shane_runs
         WHERE player_id = ? AND status = 'verified'
         GROUP BY game_id`
      )
      .all(row.id) as Array<{ game_id: string; best: number; plays: number }>;

    const bestScores: Partial<Record<ActiveGameId, number>> = {};
    let totalBestScore = 0;
    let gamesPlayedCount = 0;
    for (const s of scoreRows) {
      gamesPlayedCount += Number(s.plays || 0);
      if (ACTIVE_GAMES.includes(s.game_id as ActiveGameId) && Number(s.best) > 0) {
        bestScores[s.game_id as ActiveGameId] = Number(s.best);
        totalBestScore += Number(s.best);
      }
    }

    return {
      id: row.id,
      playerToken: row.player_token,
      name: row.name,
      phone: row.raw_phone,
      normalizedPhone: row.normalized_phone,
      notes: row.notes || '',
      bestScores,
      totalBestScore,
      gamesPlayedCount,
      createdAt: row.created_at,
      lastPlayedAt: row.last_played_at || '',
    };
  }

  registerOrResumeShanePlayer(input: { name: string; phone: string }):
    | { ok: true; created: boolean; player: ShanePlayerProfile }
    | { ok: false; status: number; error: string } {
    const name = (input.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2) {
      return { ok: false, status: 400, error: 'Please enter your name (at least 2 characters).' };
    }

    const rawPhone = (input.phone || '').trim().slice(0, 30);
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const defaultCc =
      digitsOnly.length === 8 && /^[689]/.test(digitsOnly) ? '65' : '60';
    const phoneRes = normalizePhoneForWhatsApp(rawPhone, defaultCc);
    if (!phoneRes.valid) {
      return {
        ok: false,
        status: 400,
        error: phoneRes.error || 'Please enter a valid mobile number to join.',
      };
    }

    const existing = this.db
      .prepare('SELECT * FROM shane_players WHERE normalized_phone = ? LIMIT 1')
      .get(phoneRes.normalizedPhone) as unknown as PersistedShanePlayerRow | undefined;

    if (existing) {
      if (name && name !== existing.name) {
        this.db
          .prepare('UPDATE shane_players SET name = ?, raw_phone = ? WHERE id = ?')
          .run(name, rawPhone, existing.id);
        this.syncShanePlayerById(existing.id);
      }
      const updated = this.db
        .prepare('SELECT * FROM shane_players WHERE id = ?')
        .get(existing.id) as unknown as PersistedShanePlayerRow;
      return { ok: true, created: false, player: this.toShanePlayerProfile(updated) };
    }

    const playerToken = crypto.randomBytes(18).toString('base64url');
    const nowIso = new Date(this.now()).toISOString();
    const info = this.db
      .prepare(
        `INSERT INTO shane_players (
           player_token, name, raw_phone, normalized_phone, notes, created_at, last_played_at
         ) VALUES (?, ?, ?, ?, '', ?, '')`
      )
      .run(playerToken, name, rawPhone, phoneRes.normalizedPhone, nowIso);
    const newId = Number(info.lastInsertRowid);
    this.syncShanePlayerById(newId);
    const inserted = this.db
      .prepare('SELECT * FROM shane_players WHERE id = ?')
      .get(newId) as unknown as PersistedShanePlayerRow;
    return { ok: true, created: true, player: this.toShanePlayerProfile(inserted) };
  }

  getShanePlayerByToken(playerToken: string): ShanePlayerProfile | null {
    const clean = (playerToken || '').trim();
    if (!clean) return null;
    const row = this.db
      .prepare('SELECT * FROM shane_players WHERE player_token = ? LIMIT 1')
      .get(clean) as unknown as PersistedShanePlayerRow | undefined;
    return row ? this.toShanePlayerProfile(row) : null;
  }

  startShaneRun(input: { gameId: ActiveGameId; playerToken: string }):
    | { ok: true; runId: string }
    | { ok: false; status: number; error: string } {
    const player = this.db
      .prepare('SELECT * FROM shane_players WHERE player_token = ? LIMIT 1')
      .get((input.playerToken || '').trim()) as unknown as PersistedShanePlayerRow | undefined;
    if (!player) {
      return {
        ok: false,
        status: 401,
        error: 'Please enter your name and mobile number first to play.',
      };
    }

    const runId = crypto.randomBytes(18).toString('base64url');
    this.db
      .prepare(
        `INSERT INTO shane_runs (id, player_id, game_id, status, score, end_reason, started_ms)
         VALUES (?, ?, ?, 'started', 0, '', ?)`
      )
      .run(runId, player.id, input.gameId, this.now());
    this.syncShaneRunById(runId);
    return { ok: true, runId };
  }

  finishShaneRun(input: {
    runId: string;
    playerToken: string;
    score: number;
    endReason: RoundEndReason;
  }):
    | { ok: true; result: RunFinishResult; player: ShanePlayerProfile }
    | { ok: false; status: number; error: string } {
    const playerRow = this.db
      .prepare('SELECT * FROM shane_players WHERE player_token = ? LIMIT 1')
      .get((input.playerToken || '').trim()) as unknown as PersistedShanePlayerRow | undefined;
    if (!playerRow) {
      return { ok: false, status: 401, error: 'Player session not found.' };
    }

    const run = this.db
      .prepare('SELECT * FROM shane_runs WHERE id = ?')
      .get(input.runId.trim()) as unknown as PersistedShaneRunRow | undefined;
    if (!run || run.player_id !== playerRow.id) {
      return { ok: false, status: 404, error: 'Round not found.' };
    }
    if (run.status !== 'started') {
      return { ok: false, status: 409, error: 'Round already finished.' };
    }

    const nowMs = this.now();
    const elapsedSec = (nowMs - run.started_ms) / 1000;
    const expired = nowMs - run.started_ms > RUN_EXPIRY_MS;
    const score = Math.max(0, Math.round(input.score));
    const gameId = run.game_id as ActiveGameId;
    const verified = !expired && isPlausibleScore(gameId, score, elapsedSec);

    const prevBest = this.db
      .prepare(
        `SELECT MAX(score) AS best FROM shane_runs
         WHERE game_id = ? AND player_id = ? AND status = 'verified' AND id != ?`
      )
      .get(gameId, playerRow.id, run.id) as { best: number | null };

    this.db
      .prepare(
        `UPDATE shane_runs
         SET status = ?, score = ?, end_reason = ?, finished_ms = ?
         WHERE id = ?`
      )
      .run(verified ? 'verified' : 'rejected', score, input.endReason, nowMs, run.id);
    this.syncShaneRunById(run.id);

    const nowIso = new Date(nowMs).toISOString();
    this.db
      .prepare('UPDATE shane_players SET last_played_at = ? WHERE id = ?')
      .run(nowIso, playerRow.id);
    this.syncShanePlayerById(playerRow.id);

    const board = this.getShaneGameBoard(gameId, playerRow.id);
    const isPersonalBest = verified && score > 0 && score > (prevBest.best ?? 0);
    const refreshedPlayerRow = this.db
      .prepare('SELECT * FROM shane_players WHERE id = ?')
      .get(playerRow.id) as unknown as PersistedShanePlayerRow;

    return {
      ok: true,
      result: {
        status: verified ? 'verified' : 'rejected',
        score,
        rank: board.me?.rank ?? null,
        wouldRank: null,
        isPersonalBest,
        board,
        claim: null,
      },
      player: this.toShanePlayerProfile(refreshedPlayerRow),
    };
  }

  private getShaneGameBoard(
    gameId: ActiveGameId,
    viewerPlayerId: number | null,
    topLimit = 5
  ): GameLeaderboard {
    const rows = this.db
      .prepare(
        `WITH best AS (
           SELECT player_id, score, finished_ms,
                  ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY score DESC, finished_ms ASC) AS rn
           FROM shane_runs
           WHERE game_id = ? AND status = 'verified' AND score > 0
         ),
         board AS (
           SELECT b.player_id, b.score, p.name,
                  ROW_NUMBER() OVER (ORDER BY b.score DESC, b.finished_ms ASC, b.player_id ASC) AS rank
           FROM best b JOIN shane_players p ON p.id = b.player_id
           WHERE b.rn = 1
         )
         SELECT player_id, score, name, rank, (SELECT COUNT(*) FROM board) AS total
         FROM board
         WHERE rank <= ? OR player_id = ?
         ORDER BY rank`
      )
      .all(gameId, topLimit, viewerPlayerId ?? -1) as Array<{
      player_id: number;
      score: number;
      name: string;
      rank: number;
      total: number;
    }>;

    const mine =
      viewerPlayerId !== null ? rows.find((r) => r.player_id === viewerPlayerId) : undefined;

    return {
      gameId,
      totalPlayers: rows[0]?.total ?? 0,
      top: rows
        .filter((r) => r.rank <= topLimit)
        .map((r) => ({
          rank: r.rank,
          name: formatBoardName(r.name),
          score: r.score,
          isMe: r.player_id === viewerPlayerId,
        })),
      me: mine ? { rank: mine.rank, score: mine.score } : null,
    };
  }

  getShaneFullGameLeaderboard(gameId: ActiveGameId, playerToken?: string): FullGameLeaderboard {
    let viewerPlayerId: number | null = null;
    if (playerToken) {
      const row = this.db
        .prepare('SELECT id FROM shane_players WHERE player_token = ?')
        .get(playerToken.trim()) as { id: number } | undefined;
      viewerPlayerId = row?.id ?? null;
    }

    const rows = this.db
      .prepare(
        `WITH best AS (
           SELECT player_id, score, finished_ms,
                  ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY score DESC, finished_ms ASC) AS rn
           FROM shane_runs
           WHERE game_id = ? AND status = 'verified' AND score > 0
         )
         SELECT b.player_id, b.score, b.finished_ms, p.name,
                ROW_NUMBER() OVER (ORDER BY b.score DESC, b.finished_ms ASC, b.player_id ASC) AS rank
         FROM best b JOIN shane_players p ON p.id = b.player_id
         WHERE b.rn = 1
         ORDER BY rank`
      )
      .all(gameId) as Array<{
      player_id: number;
      score: number;
      finished_ms: number | null;
      name: string;
      rank: number;
    }>;

    const mine =
      viewerPlayerId !== null ? rows.find((r) => r.player_id === viewerPlayerId) : undefined;

    return {
      gameId,
      totalPlayers: rows.length,
      entries: rows.map((r) => ({
        rank: r.rank,
        name: formatBoardName(r.name),
        score: r.score,
        isMe: r.player_id === viewerPlayerId,
        achievedAt: new Date(r.finished_ms ?? this.now()).toISOString(),
      })),
      me: mine ? { rank: mine.rank, score: mine.score } : null,
    };
  }

  private getShaneOverallStandings(
    viewerPlayerId: number | null,
    maskNames = true
  ): ShaneOverallEntry[] {
    const players = this.db
      .prepare('SELECT * FROM shane_players ORDER BY id ASC')
      .all() as unknown as PersistedShanePlayerRow[];

    const scored = players
      .map((p) => {
        const prof = this.toShanePlayerProfile(p);
        return { prof, raw: p };
      })
      .filter(({ prof }) => prof.totalBestScore > 0);

    scored.sort((a, b) => {
      if (b.prof.totalBestScore !== a.prof.totalBestScore) {
        return b.prof.totalBestScore - a.prof.totalBestScore;
      }
      if (b.prof.gamesPlayedCount !== a.prof.gamesPlayedCount) {
        return b.prof.gamesPlayedCount - a.prof.gamesPlayedCount;
      }
      return a.raw.id - b.raw.id;
    });

    return scored.map(({ prof }, idx) => ({
      rank: idx + 1,
      playerId: prof.id,
      name: maskNames ? formatBoardName(prof.name) : prof.name,
      totalBestScore: prof.totalBestScore,
      gamesPlayed: prof.gamesPlayedCount,
      bestScores: prof.bestScores,
      isMe: prof.id === viewerPlayerId,
      lastPlayedAt: prof.lastPlayedAt,
    }));
  }

  private getShaneRecentRuns(limit = 15): ShaneRecentRunEntry[] {
    const rows = this.db
      .prepare(
        `SELECT r.id, r.game_id, r.score, r.finished_ms, p.name
         FROM shane_runs r
         JOIN shane_players p ON p.id = r.player_id
         WHERE r.status = 'verified' AND r.score > 0
         ORDER BY COALESCE(r.finished_ms, r.started_ms) DESC
         LIMIT ?`
      )
      .all(limit) as Array<{
      id: string;
      game_id: string;
      score: number;
      finished_ms: number | null;
      name: string;
    }>;

    return rows
      .filter((r) => ACTIVE_GAMES.includes(r.game_id as ActiveGameId))
      .map((r) => ({
        id: r.id,
        playerName: formatBoardName(r.name),
        gameId: r.game_id as ActiveGameId,
        score: r.score,
        finishedAt: new Date(r.finished_ms ?? this.now()).toISOString(),
      }));
  }

  getShaneOverviewPublic(publicBaseUrl: string, playerToken?: string): ShanePresentResponse {
    let viewerPlayerId: number | null = null;
    if (playerToken) {
      const row = this.db
        .prepare('SELECT id FROM shane_players WHERE player_token = ?')
        .get(playerToken.trim()) as { id: number } | undefined;
      viewerPlayerId = row?.id ?? null;
    }

    const totalPlayersRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM shane_players')
      .get() as { cnt: number };
    const totalRunsRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM shane_runs WHERE status = 'verified'")
      .get() as { cnt: number };

    const standings = this.getShaneOverallStandings(viewerPlayerId, true);
    const meOverall =
      viewerPlayerId !== null ? standings.find((e) => e.playerId === viewerPlayerId) ?? null : null;

    return {
      shaneUrl: `${publicBaseUrl.replace(/\/+$/, '')}/shanechristmas`,
      totalPlayers: totalPlayersRow.cnt,
      totalRuns: totalRunsRow.cnt,
      overallTop: standings.slice(0, 12),
      games: ACTIVE_GAMES.map((gameId) => this.getShaneGameBoard(gameId, viewerPlayerId, 5)),
      recentRuns: this.getShaneRecentRuns(12),
      meOverall,
      updatedAt: new Date(this.now()).toISOString(),
    };
  }

  getShaneAdminOverview(): ShaneAdminOverviewResponse {
    const rawPlayers = this.db
      .prepare('SELECT * FROM shane_players ORDER BY id DESC')
      .all() as unknown as PersistedShanePlayerRow[];
    const players = rawPlayers.map((p) => this.toShanePlayerProfile(p));
    const overallStandings = this.getShaneOverallStandings(null, false);
    const games = ACTIVE_GAMES.map((gameId) => this.getShaneGameBoard(gameId, null, 10));
    const recentRuns = this.getShaneRecentRuns(30);

    const totalRunsRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM shane_runs WHERE status = 'verified'")
      .get() as { cnt: number };
    const popularRow = this.db
      .prepare(
        `SELECT game_id, COUNT(*) AS cnt
         FROM shane_runs
         WHERE status = 'verified'
         GROUP BY game_id
         ORDER BY cnt DESC LIMIT 1`
      )
      .get() as { game_id: string; cnt: number } | undefined;

    return {
      players,
      overallStandings,
      games,
      recentRuns,
      stats: {
        totalPlayers: players.length,
        totalRuns: totalRunsRow.cnt,
        highestTotalScore: overallStandings[0]?.totalBestScore ?? 0,
        topPlayerName: overallStandings[0]?.name ?? '',
        mostPopularGameId:
          popularRow && ACTIVE_GAMES.includes(popularRow.game_id as ActiveGameId)
            ? (popularRow.game_id as ActiveGameId)
            : null,
      },
    };
  }

  updateShanePlayerAdmin(
    id: number,
    patch: { name?: string; notes?: string }
  ): ShanePlayerProfile | null {
    const existing = this.db
      .prepare('SELECT * FROM shane_players WHERE id = ?')
      .get(id) as unknown as PersistedShanePlayerRow | undefined;
    if (!existing) return null;

    const nextName =
      patch.name !== undefined && patch.name.trim().length >= 2
        ? patch.name.trim().replace(/\s+/g, ' ').slice(0, 80)
        : existing.name;
    const nextNotes =
      patch.notes !== undefined ? patch.notes.trim().slice(0, 500) : existing.notes || '';

    this.db
      .prepare('UPDATE shane_players SET name = ?, notes = ? WHERE id = ?')
      .run(nextName, nextNotes, id);
    this.syncShanePlayerById(id);

    const updated = this.db
      .prepare('SELECT * FROM shane_players WHERE id = ?')
      .get(id) as unknown as PersistedShanePlayerRow;
    return this.toShanePlayerProfile(updated);
  }

  deleteShanePlayerAdmin(id: number): boolean {
    const existing = this.db
      .prepare('SELECT id FROM shane_players WHERE id = ?')
      .get(id) as { id: number } | undefined;
    if (!existing) return false;
    this.db.prepare('DELETE FROM shane_runs WHERE player_id = ?').run(id);
    this.db.prepare('DELETE FROM shane_players WHERE id = ?').run(id);
    this.syncDeleteShanePlayer(id);
    return true;
  }

  resetShaneData(mode: 'scores_only' | 'all'): void {
    this.db.exec('DELETE FROM shane_runs');
    if (mode === 'all') {
      this.db.exec('DELETE FROM shane_players');
      if (this.remote?.clearAllShaneData) {
        const clearAll = this.remote.clearAllShaneData.bind(this.remote);
        this.enqueueRemote(() => clearAll());
      }
    } else {
      this.db.exec("UPDATE shane_players SET last_played_at = ''");
      if (this.remote?.clearShaneRuns) {
        const clearRuns = this.remote.clearShaneRuns.bind(this.remote);
        this.enqueueRemote(() => clearRuns());
      }
    }
  }

  buildShaneCsvExport(): string {
    const overview = this.getShaneAdminOverview();
    const headers = [
      'Name',
      'Phone',
      'Total Best Score',
      'Games Played',
      ...ACTIVE_GAMES.map((g) => GAME_LABELS_MAP[g] || g),
      'Notes',
      'Joined At',
      'Last Played At',
    ];
    const rows = overview.players.map((p) =>
      [
        p.name,
        p.normalizedPhone ? `+${p.normalizedPhone}` : p.phone,
        String(p.totalBestScore),
        String(p.gamesPlayedCount),
        ...ACTIVE_GAMES.map((g) => String(p.bestScores[g] ?? 0)),
        p.notes,
        p.createdAt,
        p.lastPlayedAt,
      ]
        .map((cell) => sanitizeCsvCell(cell))
        .join(',')
    );
    return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
  }

  buildShaneVcardExport(): { vcf: string; count: number } {
    const overview = this.getShaneAdminOverview();
    const cards: string[] = [];
    for (const p of overview.players) {
      const tel = p.normalizedPhone ? `+${p.normalizedPhone}` : p.phone.trim();
      if (!tel) continue;
      const fn = `${p.name.trim()} - Shane Xmas`.replace(/[\r\n]/g, ' ');
      const note = `Christmas @ Shane Home · Best Total ${p.totalBestScore} pts${
        p.notes ? ` · ${p.notes.replace(/[\r\n]/g, ' ')}` : ''
      }`;
      cards.push(
        [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:;${fn};;;`,
          `FN:${fn}`,
          `TEL;TYPE=CELL:${tel}`,
          `NOTE:${note}`,
          'END:VCARD',
        ].join('\r\n')
      );
    }
    return {
      vcf: cards.join('\r\n'),
      count: cards.length,
    };
  }
}
