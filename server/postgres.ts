import pg from 'pg';
import type { FollowUpStatus, GameId, TeamUserRole } from '../src/types.ts';

const { Pool } = pg;

export interface PersistedSettingsRow {
  id: number;
  json: string;
  updated_at: string;
}

export interface PersistedLeadRow {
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

export interface PersistedAnalyticsEventRow {
  id: number;
  visitor_id: string;
  lead_id: number | null;
  event_type: string;
  game_id: string;
  score: number;
  is_post_interaction: number;
  volunteer_name: string;
  created_at: string;
}

export interface PersistedGameRunRow {
  id: string;
  visitor_id: string;
  lead_id: number | null;
  game_id: string;
  is_post_interaction: number;
  volunteer_name: string;
  status: string;
  score: number;
  end_reason: string;
  started_ms: number;
  finished_ms: number | null;
}

export interface PersistedTeamUserRow {
  id: number;
  name: string;
  role: TeamUserRole;
  passcode_digest: string;
  passcode_hash: string;
  active: number;
  created_at: string;
  last_login_at: string;
}

export interface PersistedBoothWinnerRow {
  id: number;
  client_request_id: string;
  voucher_code: string;
  member_name: string;
  member_phone: string;
  normalized_phone: string;
  friend_name: string;
  relationship: string;
  seats_reserved: number;
  friend_phone: string;
  game_played: string;
  score: number;
  token_handed_out: number;
  whatsapp_sent: number;
  friend_opened: number;
  notes: string;
  created_at: string;
}

export interface PersistedSoulRegistrationRow {
  id: number;
  client_request_id: string;
  confirmation_code: string;
  person_type?: string;
  member_name: string;
  member_phone: string;
  member_normalized_phone: string;
  church_zone: string;
  soul_name: string;
  member_count: number;
  soul_phone: string;
  soul_normalized_phone: string;
  address: string;
  needs_transport?: number;
  pickup_area?: string;
  attended: number;
  attended_at: string;
  rsvp_status?: string;
  rsvp_confirmed_at?: string;
  whatsapp_sent: number;
  notes: string;
  created_at: string;
  assigned_to_member_id?: number | null;
  assigned_to_name?: string;
  followup_outcome?: string;
  card_wa_clicks?: number;
  card_wa_last_at?: string;
  card_wa_last_by?: string;
  wa_text_clicks?: number;
  wa_text_last_at?: string;
  wa_text_last_by?: string;
  notes_updated_at?: string;
  notes_updated_by?: string;
  transport_pickup_time?: string;
  transport_driver?: string;
  transport_status?: string;
  guest_category?: string;
  checked_in_by?: string;
}

export interface PersistedFollowupActionLogRow {
  id: number;
  actor_member_id: number | null;
  actor_name: string;
  record_source: string;
  record_id: number;
  guest_name: string;
  action_type: string;
  detail: string;
  created_at: string;
}

export interface PersistedMemberDirectoryRow {
  normalized_phone: string;
  name: string;
  default_seats: number;
  shared: number;
  imported_at: string;
}

export interface PersistedPageVisitRow {
  id: number;
  page_path: string;
  visitor_id: string;
  created_at: string;
}

export interface PersistedDeletedRecordBackupRow {
  id: number;
  source: string;
  original_id: number;
  person_type: string;
  code: string;
  soul_name: string;
  soul_phone: string;
  member_count: number;
  member_name: string;
  member_phone: string;
  church_zone: string;
  notes: string;
  raw_json: string;
  deleted_by: string;
  deleted_at: string;
}

export interface PersistedEvangelismSlotRow {
  id: number;
  day_date: string;
  day_label: string;
  location: string;
  time_label: string;
  leader_name: string;
  meeting_point?: string;
  cards_planted?: number;
  highlight_note?: string;
  sort_order: number;
  is_active: number;
  created_at: string;
}

export interface PersistedEvangelismSignupRow {
  id: number;
  slot_id: number;
  volunteer_name: string;
  phone: string;
  normalized_phone: string;
  needs_transport: number;
  transport_mode: string;
  pickup_area: string;
  notes: string;
  created_at: string;
}

export interface PersistedHomeChurchNewcomerRow {
  id: number;
  group_slug: string;
  guest_name: string;
  phone: string;
  normalized_phone: string;
  invited_by: string;
  created_at: string;
}

export interface PersistedShanePlayerRow {
  id: number;
  player_token: string;
  name: string;
  raw_phone: string;
  normalized_phone: string;
  notes: string;
  created_at: string;
  last_played_at: string;
}

export interface PersistedShaneRunRow {
  id: string;
  player_id: number;
  game_id: string;
  status: string;
  score: number;
  end_reason: string;
  started_ms: number;
  finished_ms: number | null;
}

export interface HydratedSnapshot {
  settings: PersistedSettingsRow | null;
  leads: PersistedLeadRow[];
  events: PersistedAnalyticsEventRow[];
  runs: PersistedGameRunRow[];
  teamUsers: PersistedTeamUserRow[];
  boothWinners?: PersistedBoothWinnerRow[];
  soulRegistrations?: PersistedSoulRegistrationRow[];
  memberDirectory?: PersistedMemberDirectoryRow[];
  pageVisits?: PersistedPageVisitRow[];
  deletedBackups?: PersistedDeletedRecordBackupRow[];
  evangelismSlots?: PersistedEvangelismSlotRow[];
  evangelismSignups?: PersistedEvangelismSignupRow[];
  homeChurchNewcomers?: PersistedHomeChurchNewcomerRow[];
  followupActionLogs?: PersistedFollowupActionLogRow[];
  shanePlayers?: PersistedShanePlayerRow[];
  shaneRuns?: PersistedShaneRunRow[];
}

export interface RemotePersistenceAdapter {
  readonly kind: 'postgres';
  loadSnapshot(): Promise<HydratedSnapshot>;
  upsertSettings(row: PersistedSettingsRow): Promise<void>;
  upsertLead(row: PersistedLeadRow): Promise<void>;
  upsertAnalyticsEvent(row: PersistedAnalyticsEventRow): Promise<void>;
  upsertGameRun(row: PersistedGameRunRow): Promise<void>;
  upsertTeamUser(row: PersistedTeamUserRow): Promise<void>;
  deleteTeamUser(id: number): Promise<void>;
  upsertBoothWinner?(row: PersistedBoothWinnerRow): Promise<void>;
  upsertSoulRegistration?(row: PersistedSoulRegistrationRow): Promise<void>;
  deleteSoulRegistration?(id: number): Promise<void>;
  deleteLead?(id: number): Promise<void>;
  replaceMemberDirectory?(rows: PersistedMemberDirectoryRow[]): Promise<void>;
  clearMemberDirectory?(): Promise<void>;
  upsertPageVisit?(row: PersistedPageVisitRow): Promise<void>;
  upsertDeletedRecordBackup?(row: PersistedDeletedRecordBackupRow): Promise<void>;
  clearVisitsAndArcadeMetrics?(): Promise<void>;
  upsertEvangelismSlot?(row: PersistedEvangelismSlotRow): Promise<void>;
  deleteEvangelismSlot?(id: number): Promise<void>;
  upsertEvangelismSignup?(row: PersistedEvangelismSignupRow): Promise<void>;
  deleteEvangelismSignup?(id: number): Promise<void>;
  upsertHomeChurchNewcomer?(row: PersistedHomeChurchNewcomerRow): Promise<void>;
  deleteHomeChurchNewcomer?(id: number): Promise<void>;
  upsertFollowupActionLog?(row: PersistedFollowupActionLogRow): Promise<void>;
  upsertShanePlayer?(row: PersistedShanePlayerRow): Promise<void>;
  deleteShanePlayer?(playerId: number): Promise<void>;
  upsertShaneRun?(row: PersistedShaneRunRow): Promise<void>;
  clearShaneRuns?(): Promise<void>;
  clearAllShaneData?(): Promise<void>;
  linkVisitorToLead(leadId: number, visitorId: string): Promise<void>;
  close(): Promise<void>;
}

export interface QueryablePool {
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<{ rows: R[] }>;
  end(): Promise<void>;
}

export const POSTGRES_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY,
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

  ALTER TABLE leads ADD COLUMN IF NOT EXISTS attended INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS attended_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS needs_transport INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS pickup_area TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS is_church_member INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS rsvp_status TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS rsvp_confirmed_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_member_id INTEGER;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_name TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS followup_outcome TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS card_wa_clicks INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS card_wa_last_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS card_wa_last_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS wa_text_clicks INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS wa_text_last_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS wa_text_last_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS notes_updated_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS transport_pickup_time TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS transport_driver TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS transport_status TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS member_count INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS guest_category TEXT NOT NULL DEFAULT '';
  ALTER TABLE leads ADD COLUMN IF NOT EXISTS checked_in_by TEXT NOT NULL DEFAULT '';

  CREATE INDEX IF NOT EXISTS idx_pg_leads_created_at ON leads(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_pg_leads_volunteer ON leads(volunteer_name);

  CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    lead_id INTEGER,
    event_type TEXT NOT NULL,
    game_id TEXT NOT NULL DEFAULT '',
    score INTEGER NOT NULL DEFAULT 0,
    is_post_interaction INTEGER NOT NULL DEFAULT 0,
    volunteer_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_pg_events_type ON analytics_events(event_type);
  CREATE INDEX IF NOT EXISTS idx_pg_events_lead_id ON analytics_events(lead_id);
  CREATE INDEX IF NOT EXISTS idx_pg_events_visitor_id ON analytics_events(visitor_id);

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
    started_ms BIGINT NOT NULL,
    finished_ms BIGINT
  );

  CREATE INDEX IF NOT EXISTS idx_pg_runs_board ON game_runs(game_id, status, score DESC);
  CREATE INDEX IF NOT EXISTS idx_pg_runs_visitor ON game_runs(visitor_id);
  CREATE INDEX IF NOT EXISTS idx_pg_runs_lead ON game_runs(lead_id);

  CREATE TABLE IF NOT EXISTS team_users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    passcode_digest TEXT NOT NULL UNIQUE,
    passcode_hash TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_pg_team_users_digest ON team_users(passcode_digest);

  CREATE TABLE IF NOT EXISTS booth_winners (
    id INTEGER PRIMARY KEY,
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

  CREATE INDEX IF NOT EXISTS idx_pg_booth_winners_created_at ON booth_winners(created_at DESC);

  CREATE TABLE IF NOT EXISTS soul_registrations (
    id INTEGER PRIMARY KEY,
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

  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS person_type TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS needs_transport INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS pickup_area TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS rsvp_status TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS rsvp_confirmed_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS assigned_to_member_id INTEGER;
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS assigned_to_name TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS followup_outcome TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS card_wa_clicks INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS card_wa_last_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS card_wa_last_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS wa_text_clicks INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS wa_text_last_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS wa_text_last_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS notes_updated_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS notes_updated_by TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS transport_pickup_time TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS transport_driver TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS transport_status TEXT NOT NULL DEFAULT 'pending';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS guest_category TEXT NOT NULL DEFAULT '';
  ALTER TABLE soul_registrations ADD COLUMN IF NOT EXISTS checked_in_by TEXT NOT NULL DEFAULT '';

  CREATE INDEX IF NOT EXISTS idx_pg_soul_registrations_created_at ON soul_registrations(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_pg_soul_registrations_zone ON soul_registrations(church_zone);

  CREATE TABLE IF NOT EXISTS member_directory (
    normalized_phone TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    default_seats INTEGER NOT NULL DEFAULT 1,
    shared INTEGER NOT NULL DEFAULT 0,
    imported_at TEXT NOT NULL
  );

  ALTER TABLE member_directory ADD COLUMN IF NOT EXISTS default_seats INTEGER NOT NULL DEFAULT 1;

  CREATE TABLE IF NOT EXISTS page_visits (
    id INTEGER PRIMARY KEY,
    page_path TEXT NOT NULL,
    visitor_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_pg_page_visits_path ON page_visits(page_path);
  CREATE INDEX IF NOT EXISTS idx_pg_page_visits_created_at ON page_visits(created_at DESC);

  CREATE TABLE IF NOT EXISTS deleted_records_backup (
    id INTEGER PRIMARY KEY,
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

  CREATE INDEX IF NOT EXISTS idx_pg_deleted_backup_at ON deleted_records_backup(deleted_at DESC);

  CREATE TABLE IF NOT EXISTS evangelism_slots (
    id INTEGER PRIMARY KEY,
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

  ALTER TABLE evangelism_slots ADD COLUMN IF NOT EXISTS meeting_point TEXT NOT NULL DEFAULT '';
  ALTER TABLE evangelism_slots ADD COLUMN IF NOT EXISTS cards_planted INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE evangelism_slots ADD COLUMN IF NOT EXISTS highlight_note TEXT NOT NULL DEFAULT '';

  CREATE TABLE IF NOT EXISTS evangelism_signups (
    id INTEGER PRIMARY KEY,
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

  ALTER TABLE evangelism_signups ADD COLUMN IF NOT EXISTS needs_transport INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE evangelism_signups ADD COLUMN IF NOT EXISTS transport_mode TEXT NOT NULL DEFAULT 'own';
  ALTER TABLE evangelism_signups ADD COLUMN IF NOT EXISTS pickup_area TEXT NOT NULL DEFAULT '';

  CREATE INDEX IF NOT EXISTS idx_pg_evang_signups_slot ON evangelism_signups(slot_id);

  CREATE TABLE IF NOT EXISTS home_church_newcomers (
    id INTEGER PRIMARY KEY,
    group_slug TEXT NOT NULL DEFAULT 'selesajaya',
    guest_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    normalized_phone TEXT NOT NULL,
    invited_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_pg_hc_newcomers_slug ON home_church_newcomers(group_slug);

  CREATE TABLE IF NOT EXISTS followup_action_logs (
    id INTEGER PRIMARY KEY,
    actor_member_id INTEGER,
    actor_name TEXT NOT NULL DEFAULT '',
    record_source TEXT NOT NULL DEFAULT 'register',
    record_id INTEGER NOT NULL,
    guest_name TEXT NOT NULL DEFAULT '',
    action_type TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_pg_followup_logs_created ON followup_action_logs(created_at DESC);

  CREATE TABLE IF NOT EXISTS shane_players (
    id INTEGER PRIMARY KEY,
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
    started_ms BIGINT NOT NULL,
    finished_ms BIGINT
  );

  CREATE INDEX IF NOT EXISTS idx_pg_shane_runs_game ON shane_runs(game_id, status, score DESC);
  CREATE INDEX IF NOT EXISTS idx_pg_shane_runs_player ON shane_runs(player_id);
`;

/**
 * Resolves a PostgreSQL connection string from Railway or standard environment variables.
 * Supports DATABASE_URL, DATABASE_PRIVATE_URL, POSTGRES_URL, DATABASE_PUBLIC_URL, or PG* vars.
 */
export function resolvePostgresConnectionUrl(
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const candidates = [
    env.DATABASE_URL,
    env.DATABASE_PRIVATE_URL,
    env.POSTGRES_URL,
    env.DATABASE_PUBLIC_URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (trimmed && /^postgres(ql)?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }

  const host = env.PGHOST?.trim();
  const user = env.PGUSER?.trim();
  const database = env.PGDATABASE?.trim();
  if (host && user && database) {
    const port = env.PGPORT?.trim() || '5432';
    const password = env.PGPASSWORD ?? '';
    const auth = password
      ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}`
      : encodeURIComponent(user);
    return `postgresql://${auth}@${host}:${port}/${encodeURIComponent(database)}`;
  }

  return null;
}

function shouldPreferPlainTcp(connectionString: string, env: NodeJS.ProcessEnv): boolean {
  const sslMode = (env.PGSSLMODE || '').trim().toLowerCase();
  if (sslMode === 'disable') return true;
  if (sslMode === 'require' || sslMode === 'verify-full' || sslMode === 'verify-ca') return false;
  if (/sslmode=(require|verify)/i.test(connectionString)) return false;
  if (/sslmode=disable/i.test(connectionString)) return true;

  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.railway.internal') ||
      host.endsWith('.internal')
    );
  } catch {
    return false;
  }
}

export class PostgresPersistenceAdapter implements RemotePersistenceAdapter {
  readonly kind = 'postgres' as const;
  private readonly pool: QueryablePool;

  constructor(pool: QueryablePool) {
    this.pool = pool;
  }

  async initSchema(): Promise<void> {
    await this.pool.query(POSTGRES_SCHEMA_SQL);
  }

  async loadSnapshot(): Promise<HydratedSnapshot> {
    const [
      settingsRes,
      leadsRes,
      eventsRes,
      runsRes,
      teamUsersRes,
      boothWinnersRes,
      soulRegistrationsRes,
      memberDirectoryRes,
      pageVisitsRes,
      deletedBackupsRes,
      evangSlotsRes,
      evangSignupsRes,
      hcNewcomersRes,
      followupLogsRes,
      shanePlayersRes,
      shaneRunsRes,
    ] = await Promise.all([
      this.pool.query<{ id: number; json: string | Record<string, unknown>; updated_at: string }>(
        'SELECT id, json, updated_at FROM settings WHERE id = 1'
      ),
      this.pool.query<Record<string, unknown>>('SELECT * FROM leads ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM analytics_events ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM game_runs ORDER BY started_ms ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM team_users ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM booth_winners ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM soul_registrations ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM member_directory ORDER BY normalized_phone ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM page_visits ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM deleted_records_backup ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM evangelism_slots ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM evangelism_signups ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM home_church_newcomers ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM followup_action_logs ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM shane_players ORDER BY id ASC'),
      this.pool.query<Record<string, unknown>>('SELECT * FROM shane_runs ORDER BY started_ms ASC'),
    ]);

    const rawSetting = settingsRes.rows[0];
    const settings: PersistedSettingsRow | null = rawSetting
      ? {
          id: 1,
          json:
            typeof rawSetting.json === 'string'
              ? rawSetting.json
              : JSON.stringify(rawSetting.json),
          updated_at: String(rawSetting.updated_at),
        }
      : null;

    const leads: PersistedLeadRow[] = leadsRes.rows.map((r) => ({
      id: Number(r.id),
      client_request_id: String(r.client_request_id),
      visitor_id: String(r.visitor_id ?? ''),
      redemption_code: String(r.redemption_code),
      claim_token: String(r.claim_token),
      name: String(r.name),
      raw_phone: String(r.raw_phone),
      normalized_phone: String(r.normalized_phone),
      game_played: String(r.game_played) as GameId,
      score: Number(r.score ?? 0),
      target_score: Number(r.target_score ?? 15),
      volunteer_name: String(r.volunteer_name ?? ''),
      gift_claimed: r.gift_claimed ? 1 : 0,
      whatsapp_sent: r.whatsapp_sent ? 1 : 0,
      followup_status: String(r.followup_status || 'new') as FollowUpStatus,
      notes: String(r.notes ?? ''),
      notes_updated_at: String(r.notes_updated_at ?? ''),
      created_at: String(r.created_at),
      attended: r.attended ? 1 : 0,
      attended_at: String(r.attended_at ?? ''),
      needs_transport: r.needs_transport ? 1 : 0,
      pickup_area: String(r.pickup_area ?? ''),
      is_church_member: r.is_church_member ? 1 : 0,
      rsvp_status: String(r.rsvp_status || 'pending'),
      rsvp_confirmed_at: String(r.rsvp_confirmed_at ?? ''),
      assigned_to_member_id:
        r.assigned_to_member_id !== null && r.assigned_to_member_id !== undefined
          ? Number(r.assigned_to_member_id)
          : null,
      assigned_to_name: String(r.assigned_to_name ?? ''),
      followup_outcome: String(r.followup_outcome || 'pending'),
      card_wa_clicks: Math.max(0, Number(r.card_wa_clicks ?? 0)),
      card_wa_last_at: String(r.card_wa_last_at ?? ''),
      card_wa_last_by: String(r.card_wa_last_by ?? ''),
      wa_text_clicks: Math.max(0, Number(r.wa_text_clicks ?? 0)),
      wa_text_last_at: String(r.wa_text_last_at ?? ''),
      wa_text_last_by: String(r.wa_text_last_by ?? ''),
      notes_updated_by: String(r.notes_updated_by ?? ''),
      transport_pickup_time: String(r.transport_pickup_time ?? ''),
      transport_driver: String(r.transport_driver ?? ''),
      transport_status: String(r.transport_status || 'pending'),
      member_count: Math.max(1, Number(r.member_count ?? 1)),
      guest_category: String(r.guest_category ?? ''),
      checked_in_by: String(r.checked_in_by ?? ''),
    }));

    const events: PersistedAnalyticsEventRow[] = eventsRes.rows.map((r) => ({
      id: Number(r.id),
      visitor_id: String(r.visitor_id),
      lead_id: r.lead_id !== null && r.lead_id !== undefined ? Number(r.lead_id) : null,
      event_type: String(r.event_type),
      game_id: String(r.game_id ?? ''),
      score: Number(r.score ?? 0),
      is_post_interaction: r.is_post_interaction ? 1 : 0,
      volunteer_name: String(r.volunteer_name ?? ''),
      created_at: String(r.created_at),
    }));

    const runs: PersistedGameRunRow[] = runsRes.rows.map((r) => ({
      id: String(r.id),
      visitor_id: String(r.visitor_id),
      lead_id: r.lead_id !== null && r.lead_id !== undefined ? Number(r.lead_id) : null,
      game_id: String(r.game_id),
      is_post_interaction: r.is_post_interaction ? 1 : 0,
      volunteer_name: String(r.volunteer_name ?? ''),
      status: String(r.status ?? 'started'),
      score: Number(r.score ?? 0),
      end_reason: String(r.end_reason ?? ''),
      started_ms: Number(r.started_ms),
      finished_ms:
        r.finished_ms !== null && r.finished_ms !== undefined ? Number(r.finished_ms) : null,
    }));

    const teamUsers: PersistedTeamUserRow[] = teamUsersRes.rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      role: (
        r.role === 'admin'
          ? 'admin'
          : r.role === 'sg_admin'
            ? 'sg_admin'
            : r.role === 'followup'
              ? 'followup'
              : 'member'
      ) as TeamUserRole,
      passcode_digest: String(r.passcode_digest),
      passcode_hash: String(r.passcode_hash),
      active: r.active ? 1 : 0,
      created_at: String(r.created_at),
      last_login_at: String(r.last_login_at ?? ''),
    }));

    const boothWinners: PersistedBoothWinnerRow[] = (boothWinnersRes?.rows ?? []).map((r) => ({
      id: Number(r.id),
      client_request_id: String(r.client_request_id),
      voucher_code: String(r.voucher_code),
      member_name: String(r.member_name),
      member_phone: String(r.member_phone),
      normalized_phone: String(r.normalized_phone),
      friend_name: String(r.friend_name),
      relationship: String(r.relationship || 'Friend'),
      seats_reserved: Number(r.seats_reserved ?? 1),
      friend_phone: String(r.friend_phone ?? ''),
      game_played: String(r.game_played),
      score: Number(r.score ?? 0),
      token_handed_out: r.token_handed_out ? 1 : 0,
      whatsapp_sent: r.whatsapp_sent ? 1 : 0,
      friend_opened: r.friend_opened ? 1 : 0,
      notes: String(r.notes ?? ''),
      created_at: String(r.created_at),
    }));

    const soulRegistrations: PersistedSoulRegistrationRow[] = (
      soulRegistrationsRes?.rows ?? []
    ).map((r) => ({
      id: Number(r.id),
      client_request_id: String(r.client_request_id),
      confirmation_code: String(r.confirmation_code),
      person_type: String(r.person_type ?? ''),
      member_name: String(r.member_name),
      member_phone: String(r.member_phone),
      member_normalized_phone: String(r.member_normalized_phone),
      church_zone: String(r.church_zone),
      soul_name: String(r.soul_name),
      member_count: Math.max(1, Number(r.member_count ?? 1)),
      soul_phone: String(r.soul_phone),
      soul_normalized_phone: String(r.soul_normalized_phone),
      address: String(r.address ?? ''),
      needs_transport: r.needs_transport ? 1 : 0,
      pickup_area: String(r.pickup_area ?? ''),
      attended: r.attended ? 1 : 0,
      attended_at: String(r.attended_at ?? ''),
      rsvp_status: String(r.rsvp_status || 'pending'),
      rsvp_confirmed_at: String(r.rsvp_confirmed_at ?? ''),
      whatsapp_sent: r.whatsapp_sent ? 1 : 0,
      notes: String(r.notes ?? ''),
      created_at: String(r.created_at),
      assigned_to_member_id:
        r.assigned_to_member_id !== null && r.assigned_to_member_id !== undefined
          ? Number(r.assigned_to_member_id)
          : null,
      assigned_to_name: String(r.assigned_to_name ?? ''),
      followup_outcome: String(r.followup_outcome || 'pending'),
      card_wa_clicks: Math.max(0, Number(r.card_wa_clicks ?? 0)),
      card_wa_last_at: String(r.card_wa_last_at ?? ''),
      card_wa_last_by: String(r.card_wa_last_by ?? ''),
      wa_text_clicks: Math.max(0, Number(r.wa_text_clicks ?? 0)),
      wa_text_last_at: String(r.wa_text_last_at ?? ''),
      wa_text_last_by: String(r.wa_text_last_by ?? ''),
      notes_updated_at: String(r.notes_updated_at ?? ''),
      notes_updated_by: String(r.notes_updated_by ?? ''),
      transport_pickup_time: String(r.transport_pickup_time ?? ''),
      transport_driver: String(r.transport_driver ?? ''),
      transport_status: String(r.transport_status || 'pending'),
      guest_category: String(r.guest_category ?? ''),
      checked_in_by: String(r.checked_in_by ?? ''),
    }));

    const memberDirectory: PersistedMemberDirectoryRow[] = (
      memberDirectoryRes?.rows ?? []
    ).map((r) => ({
      normalized_phone: String(r.normalized_phone),
      name: String(r.name),
      default_seats: Math.max(1, Number(r.default_seats ?? 1)),
      shared: r.shared ? 1 : 0,
      imported_at: String(r.imported_at ?? ''),
    }));

    const pageVisits: PersistedPageVisitRow[] = (pageVisitsRes?.rows ?? []).map((r) => ({
      id: Number(r.id),
      page_path: String(r.page_path),
      visitor_id: String(r.visitor_id ?? ''),
      created_at: String(r.created_at ?? ''),
    }));

    const deletedBackups: PersistedDeletedRecordBackupRow[] = (
      deletedBackupsRes?.rows ?? []
    ).map((r) => ({
      id: Number(r.id),
      source: String(r.source ?? 'register'),
      original_id: Number(r.original_id ?? 0),
      person_type: String(r.person_type ?? ''),
      code: String(r.code ?? ''),
      soul_name: String(r.soul_name ?? ''),
      soul_phone: String(r.soul_phone ?? ''),
      member_count: Math.max(1, Number(r.member_count ?? 1)),
      member_name: String(r.member_name ?? ''),
      member_phone: String(r.member_phone ?? ''),
      church_zone: String(r.church_zone ?? ''),
      notes: String(r.notes ?? ''),
      raw_json: String(r.raw_json ?? '{}'),
      deleted_by: String(r.deleted_by ?? ''),
      deleted_at: String(r.deleted_at ?? ''),
    }));

    const evangelismSlots: PersistedEvangelismSlotRow[] = (evangSlotsRes?.rows ?? []).map((r) => ({
      id: Number(r.id),
      day_date: String(r.day_date ?? ''),
      day_label: String(r.day_label ?? ''),
      location: String(r.location ?? ''),
      time_label: String(r.time_label ?? ''),
      leader_name: String(r.leader_name ?? ''),
      meeting_point: String(r.meeting_point ?? ''),
      cards_planted: Math.max(0, Number(r.cards_planted ?? 0)),
      highlight_note: String(r.highlight_note ?? ''),
      sort_order: Number(r.sort_order ?? 0),
      is_active: r.is_active ? 1 : 0,
      created_at: String(r.created_at ?? ''),
    }));

    const evangelismSignups: PersistedEvangelismSignupRow[] = (evangSignupsRes?.rows ?? []).map(
      (r) => ({
        id: Number(r.id),
        slot_id: Number(r.slot_id),
        volunteer_name: String(r.volunteer_name ?? ''),
        phone: String(r.phone ?? ''),
        normalized_phone: String(r.normalized_phone ?? ''),
        needs_transport: r.needs_transport ? 1 : 0,
        transport_mode: String(r.transport_mode || (r.needs_transport ? 'need_ride' : 'own')),
        pickup_area: String(r.pickup_area ?? ''),
        notes: String(r.notes ?? ''),
        created_at: String(r.created_at ?? ''),
      })
    );

    const homeChurchNewcomers: PersistedHomeChurchNewcomerRow[] = hcNewcomersRes.rows.map((r) => ({
      id: Number(r.id),
      group_slug: String(r.group_slug || 'selesajaya'),
      guest_name: String(r.guest_name ?? ''),
      phone: String(r.phone ?? ''),
      normalized_phone: String(r.normalized_phone ?? ''),
      invited_by: String(r.invited_by ?? ''),
      created_at: String(r.created_at ?? ''),
    }));

    const followupActionLogs: PersistedFollowupActionLogRow[] = (
      followupLogsRes?.rows ?? []
    ).map((r) => ({
      id: Number(r.id),
      actor_member_id:
        r.actor_member_id !== null && r.actor_member_id !== undefined
          ? Number(r.actor_member_id)
          : null,
      actor_name: String(r.actor_name ?? ''),
      record_source: String(r.record_source || 'register'),
      record_id: Number(r.record_id),
      guest_name: String(r.guest_name ?? ''),
      action_type: String(r.action_type ?? ''),
      detail: String(r.detail ?? ''),
      created_at: String(r.created_at ?? ''),
    }));

    const shanePlayers: PersistedShanePlayerRow[] = (shanePlayersRes?.rows ?? []).map((r) => ({
      id: Number(r.id),
      player_token: String(r.player_token ?? ''),
      name: String(r.name ?? ''),
      raw_phone: String(r.raw_phone ?? ''),
      normalized_phone: String(r.normalized_phone ?? ''),
      notes: String(r.notes ?? ''),
      created_at: String(r.created_at ?? ''),
      last_played_at: String(r.last_played_at ?? ''),
    }));

    const shaneRuns: PersistedShaneRunRow[] = (shaneRunsRes?.rows ?? []).map((r) => ({
      id: String(r.id),
      player_id: Number(r.player_id),
      game_id: String(r.game_id ?? ''),
      status: String(r.status || 'started'),
      score: Number(r.score ?? 0),
      end_reason: String(r.end_reason ?? ''),
      started_ms: Number(r.started_ms),
      finished_ms:
        r.finished_ms !== null && r.finished_ms !== undefined ? Number(r.finished_ms) : null,
    }));

    return {
      settings,
      leads,
      events,
      runs,
      teamUsers,
      boothWinners,
      soulRegistrations,
      memberDirectory,
      pageVisits,
      deletedBackups,
      evangelismSlots,
      evangelismSignups,
      homeChurchNewcomers,
      followupActionLogs,
      shanePlayers,
      shaneRuns,
    };
  }

  async upsertSettings(row: PersistedSettingsRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (id, json, updated_at)
       VALUES (1, $1, $2)
       ON CONFLICT (id) DO UPDATE SET
         json = EXCLUDED.json,
         updated_at = EXCLUDED.updated_at`,
      [row.json, row.updated_at]
    );
  }

  async upsertLead(row: PersistedLeadRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO leads (
         id, client_request_id, visitor_id, redemption_code, claim_token,
         name, raw_phone, normalized_phone, game_played, score, target_score,
         volunteer_name, gift_claimed, whatsapp_sent, followup_status,
         notes, notes_updated_at, created_at, attended, attended_at,
         needs_transport, pickup_area, is_church_member, rsvp_status, rsvp_confirmed_at,
         assigned_to_member_id, assigned_to_name, followup_outcome,
         card_wa_clicks, card_wa_last_at, card_wa_last_by,
         wa_text_clicks, wa_text_last_at, wa_text_last_by, notes_updated_by,
         transport_pickup_time, transport_driver, transport_status, member_count, guest_category, checked_in_by
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10, $11,
         $12, $13, $14, $15,
         $16, $17, $18, $19, $20,
         $21, $22, $23, $24, $25,
         $26, $27, $28,
         $29, $30, $31,
         $32, $33, $34, $35,
         $36, $37, $38, $39, $40, $41
       )
       ON CONFLICT (id) DO UPDATE SET
         visitor_id = EXCLUDED.visitor_id,
         name = EXCLUDED.name,
         raw_phone = EXCLUDED.raw_phone,
         normalized_phone = EXCLUDED.normalized_phone,
         game_played = EXCLUDED.game_played,
         score = EXCLUDED.score,
         target_score = EXCLUDED.target_score,
         volunteer_name = EXCLUDED.volunteer_name,
         gift_claimed = EXCLUDED.gift_claimed,
         whatsapp_sent = EXCLUDED.whatsapp_sent,
         followup_status = EXCLUDED.followup_status,
         notes = EXCLUDED.notes,
         notes_updated_at = EXCLUDED.notes_updated_at,
         attended = EXCLUDED.attended,
         attended_at = EXCLUDED.attended_at,
         needs_transport = EXCLUDED.needs_transport,
         pickup_area = EXCLUDED.pickup_area,
         is_church_member = EXCLUDED.is_church_member,
         rsvp_status = EXCLUDED.rsvp_status,
         rsvp_confirmed_at = EXCLUDED.rsvp_confirmed_at,
         assigned_to_member_id = EXCLUDED.assigned_to_member_id,
         assigned_to_name = EXCLUDED.assigned_to_name,
         followup_outcome = EXCLUDED.followup_outcome,
         card_wa_clicks = EXCLUDED.card_wa_clicks,
         card_wa_last_at = EXCLUDED.card_wa_last_at,
         card_wa_last_by = EXCLUDED.card_wa_last_by,
         wa_text_clicks = EXCLUDED.wa_text_clicks,
         wa_text_last_at = EXCLUDED.wa_text_last_at,
         wa_text_last_by = EXCLUDED.wa_text_last_by,
         notes_updated_by = EXCLUDED.notes_updated_by,
         transport_pickup_time = EXCLUDED.transport_pickup_time,
         transport_driver = EXCLUDED.transport_driver,
         transport_status = EXCLUDED.transport_status,
         member_count = EXCLUDED.member_count,
         guest_category = EXCLUDED.guest_category,
         checked_in_by = EXCLUDED.checked_in_by`,
      [
        row.id,
        row.client_request_id,
        row.visitor_id,
        row.redemption_code,
        row.claim_token,
        row.name,
        row.raw_phone,
        row.normalized_phone,
        row.game_played,
        row.score,
        row.target_score,
        row.volunteer_name,
        row.gift_claimed,
        row.whatsapp_sent,
        row.followup_status,
        row.notes,
        row.notes_updated_at,
        row.created_at,
        row.attended ? 1 : 0,
        row.attended_at ?? '',
        row.needs_transport ? 1 : 0,
        row.pickup_area ?? '',
        row.is_church_member ? 1 : 0,
        row.rsvp_status || 'pending',
        row.rsvp_confirmed_at ?? '',
        row.assigned_to_member_id ?? null,
        row.assigned_to_name ?? '',
        row.followup_outcome || 'pending',
        row.card_wa_clicks ?? 0,
        row.card_wa_last_at ?? '',
        row.card_wa_last_by ?? '',
        row.wa_text_clicks ?? 0,
        row.wa_text_last_at ?? '',
        row.wa_text_last_by ?? '',
        row.notes_updated_by ?? '',
        row.transport_pickup_time ?? '',
        row.transport_driver ?? '',
        row.transport_status || 'pending',
        Math.max(1, Number(row.member_count ?? 1)),
        row.guest_category ?? '',
        row.checked_in_by ?? '',
      ]
    );
  }

  async upsertAnalyticsEvent(row: PersistedAnalyticsEventRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO analytics_events (
         id, visitor_id, lead_id, event_type, game_id,
         score, is_post_interaction, volunteer_name, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE SET
         lead_id = EXCLUDED.lead_id`,
      [
        row.id,
        row.visitor_id,
        row.lead_id,
        row.event_type,
        row.game_id,
        row.score,
        row.is_post_interaction,
        row.volunteer_name,
        row.created_at,
      ]
    );
  }

  async upsertGameRun(row: PersistedGameRunRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO game_runs (
         id, visitor_id, lead_id, game_id, is_post_interaction,
         volunteer_name, status, score, end_reason, started_ms, finished_ms
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO UPDATE SET
         lead_id = EXCLUDED.lead_id,
         status = EXCLUDED.status,
         score = EXCLUDED.score,
         end_reason = EXCLUDED.end_reason,
         finished_ms = EXCLUDED.finished_ms`,
      [
        row.id,
        row.visitor_id,
        row.lead_id,
        row.game_id,
        row.is_post_interaction,
        row.volunteer_name,
        row.status,
        row.score,
        row.end_reason,
        row.started_ms,
        row.finished_ms,
      ]
    );
  }

  async upsertTeamUser(row: PersistedTeamUserRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO team_users (
         id, name, role, passcode_digest, passcode_hash, active, created_at, last_login_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         passcode_digest = EXCLUDED.passcode_digest,
         passcode_hash = EXCLUDED.passcode_hash,
         active = EXCLUDED.active,
         last_login_at = EXCLUDED.last_login_at`,
      [
        row.id,
        row.name,
        row.role,
        row.passcode_digest,
        row.passcode_hash,
        row.active,
        row.created_at,
        row.last_login_at,
      ]
    );
  }

  async deleteTeamUser(id: number): Promise<void> {
    await this.pool.query('DELETE FROM team_users WHERE id = $1', [id]);
  }

  async upsertBoothWinner(row: PersistedBoothWinnerRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO booth_winners (
         id, client_request_id, voucher_code, member_name, member_phone,
         normalized_phone, friend_name, relationship, seats_reserved,
         friend_phone, game_played, score, token_handed_out,
         whatsapp_sent, friend_opened, notes, created_at
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9,
         $10, $11, $12, $13,
         $14, $15, $16, $17
       )
       ON CONFLICT (id) DO UPDATE SET
         member_name = EXCLUDED.member_name,
         member_phone = EXCLUDED.member_phone,
         normalized_phone = EXCLUDED.normalized_phone,
         friend_name = EXCLUDED.friend_name,
         relationship = EXCLUDED.relationship,
         seats_reserved = EXCLUDED.seats_reserved,
         friend_phone = EXCLUDED.friend_phone,
         game_played = EXCLUDED.game_played,
         score = EXCLUDED.score,
         token_handed_out = EXCLUDED.token_handed_out,
         whatsapp_sent = EXCLUDED.whatsapp_sent,
         friend_opened = EXCLUDED.friend_opened,
         notes = EXCLUDED.notes`,
      [
        row.id,
        row.client_request_id,
        row.voucher_code,
        row.member_name,
        row.member_phone,
        row.normalized_phone,
        row.friend_name,
        row.relationship,
        row.seats_reserved,
        row.friend_phone,
        row.game_played,
        row.score,
        row.token_handed_out,
        row.whatsapp_sent,
        row.friend_opened,
        row.notes,
        row.created_at,
      ]
    );
  }

  async upsertSoulRegistration(row: PersistedSoulRegistrationRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO soul_registrations (
         id, client_request_id, confirmation_code, person_type, member_name, member_phone,
         member_normalized_phone, church_zone, soul_name, member_count,
         soul_phone, soul_normalized_phone, address, needs_transport, pickup_area, attended,
         attended_at, rsvp_status, rsvp_confirmed_at, whatsapp_sent, notes, created_at,
         assigned_to_member_id, assigned_to_name, followup_outcome,
         card_wa_clicks, card_wa_last_at, card_wa_last_by,
         wa_text_clicks, wa_text_last_at, wa_text_last_by,
         notes_updated_at, notes_updated_by,
         transport_pickup_time, transport_driver, transport_status, guest_category, checked_in_by
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16,
         $17, $18, $19, $20, $21, $22,
         $23, $24, $25,
         $26, $27, $28,
         $29, $30, $31,
         $32, $33,
         $34, $35, $36, $37, $38
       )
       ON CONFLICT (id) DO UPDATE SET
         person_type = EXCLUDED.person_type,
         member_name = EXCLUDED.member_name,
         member_phone = EXCLUDED.member_phone,
         member_normalized_phone = EXCLUDED.member_normalized_phone,
         church_zone = EXCLUDED.church_zone,
         soul_name = EXCLUDED.soul_name,
         member_count = EXCLUDED.member_count,
         soul_phone = EXCLUDED.soul_phone,
         soul_normalized_phone = EXCLUDED.soul_normalized_phone,
         address = EXCLUDED.address,
         needs_transport = EXCLUDED.needs_transport,
         pickup_area = EXCLUDED.pickup_area,
         attended = EXCLUDED.attended,
         attended_at = EXCLUDED.attended_at,
         rsvp_status = EXCLUDED.rsvp_status,
         rsvp_confirmed_at = EXCLUDED.rsvp_confirmed_at,
         whatsapp_sent = EXCLUDED.whatsapp_sent,
         notes = EXCLUDED.notes,
         assigned_to_member_id = EXCLUDED.assigned_to_member_id,
         assigned_to_name = EXCLUDED.assigned_to_name,
         followup_outcome = EXCLUDED.followup_outcome,
         card_wa_clicks = EXCLUDED.card_wa_clicks,
         card_wa_last_at = EXCLUDED.card_wa_last_at,
         card_wa_last_by = EXCLUDED.card_wa_last_by,
         wa_text_clicks = EXCLUDED.wa_text_clicks,
         wa_text_last_at = EXCLUDED.wa_text_last_at,
         wa_text_last_by = EXCLUDED.wa_text_last_by,
         notes_updated_at = EXCLUDED.notes_updated_at,
         notes_updated_by = EXCLUDED.notes_updated_by,
         transport_pickup_time = EXCLUDED.transport_pickup_time,
         transport_driver = EXCLUDED.transport_driver,
         transport_status = EXCLUDED.transport_status,
         guest_category = EXCLUDED.guest_category,
         checked_in_by = EXCLUDED.checked_in_by`,
      [
        row.id,
        row.client_request_id,
        row.confirmation_code,
        row.person_type || '',
        row.member_name,
        row.member_phone,
        row.member_normalized_phone,
        row.church_zone,
        row.soul_name,
        row.member_count,
        row.soul_phone,
        row.soul_normalized_phone,
        row.address,
        row.needs_transport ? 1 : 0,
        row.pickup_area || '',
        row.attended,
        row.attended_at,
        row.rsvp_status || 'pending',
        row.rsvp_confirmed_at || '',
        row.whatsapp_sent,
        row.notes,
        row.created_at,
        row.assigned_to_member_id ?? null,
        row.assigned_to_name ?? '',
        row.followup_outcome || 'pending',
        row.card_wa_clicks ?? 0,
        row.card_wa_last_at ?? '',
        row.card_wa_last_by ?? '',
        row.wa_text_clicks ?? 0,
        row.wa_text_last_at ?? '',
        row.wa_text_last_by ?? '',
        row.notes_updated_at ?? '',
        row.notes_updated_by ?? '',
        row.transport_pickup_time ?? '',
        row.transport_driver ?? '',
        row.transport_status || 'pending',
        row.guest_category ?? '',
        row.checked_in_by ?? '',
      ]
    );
  }

  async upsertFollowupActionLog(row: PersistedFollowupActionLogRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO followup_action_logs (
         id, actor_member_id, actor_name, record_source, record_id,
         guest_name, action_type, detail, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [
        row.id,
        row.actor_member_id ?? null,
        row.actor_name,
        row.record_source,
        row.record_id,
        row.guest_name,
        row.action_type,
        row.detail,
        row.created_at,
      ]
    );
  }

  async deleteSoulRegistration(id: number): Promise<void> {
    await this.pool.query('DELETE FROM soul_registrations WHERE id = $1', [id]);
  }

  async deleteLead(id: number): Promise<void> {
    await Promise.all([
      this.pool.query('UPDATE analytics_events SET lead_id = NULL WHERE lead_id = $1', [id]),
      this.pool.query('UPDATE game_runs SET lead_id = NULL WHERE lead_id = $1', [id]),
    ]);
    await this.pool.query('DELETE FROM leads WHERE id = $1', [id]);
  }

  async replaceMemberDirectory(rows: PersistedMemberDirectoryRow[]): Promise<void> {
    await this.pool.query('DELETE FROM member_directory');
    for (const row of rows) {
      await this.pool.query(
        `INSERT INTO member_directory (normalized_phone, name, default_seats, shared, imported_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (normalized_phone) DO UPDATE SET
           name = EXCLUDED.name,
           default_seats = EXCLUDED.default_seats,
           shared = EXCLUDED.shared,
           imported_at = EXCLUDED.imported_at`,
        [
          row.normalized_phone,
          row.name,
          Math.max(1, Number(row.default_seats) || 1),
          row.shared ? 1 : 0,
          row.imported_at,
        ]
      );
    }
  }

  async clearMemberDirectory(): Promise<void> {
    await this.pool.query('DELETE FROM member_directory');
  }

  async upsertPageVisit(row: PersistedPageVisitRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO page_visits (id, page_path, visitor_id, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET
         page_path = EXCLUDED.page_path,
         visitor_id = EXCLUDED.visitor_id,
         created_at = EXCLUDED.created_at`,
      [row.id, row.page_path, row.visitor_id, row.created_at]
    );
  }

  async upsertDeletedRecordBackup(row: PersistedDeletedRecordBackupRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO deleted_records_backup (
         id, source, original_id, person_type, code, soul_name, soul_phone,
         member_count, member_name, member_phone, church_zone, notes,
         raw_json, deleted_by, deleted_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (id) DO UPDATE SET
         raw_json = EXCLUDED.raw_json,
         deleted_by = EXCLUDED.deleted_by,
         deleted_at = EXCLUDED.deleted_at`,
      [
        row.id,
        row.source,
        row.original_id,
        row.person_type,
        row.code,
        row.soul_name,
        row.soul_phone,
        row.member_count,
        row.member_name,
        row.member_phone,
        row.church_zone,
        row.notes,
        row.raw_json,
        row.deleted_by,
        row.deleted_at,
      ]
    );
  }

  async clearVisitsAndArcadeMetrics(): Promise<void> {
    await Promise.all([
      this.pool.query('DELETE FROM page_visits'),
      this.pool.query('DELETE FROM game_runs'),
      this.pool.query('DELETE FROM analytics_events'),
    ]);
  }

  async upsertEvangelismSlot(row: PersistedEvangelismSlotRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO evangelism_slots (
         id, day_date, day_label, location, time_label, leader_name,
         meeting_point, cards_planted, highlight_note,
         sort_order, is_active, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO UPDATE SET
         day_date = EXCLUDED.day_date,
         day_label = EXCLUDED.day_label,
         location = EXCLUDED.location,
         time_label = EXCLUDED.time_label,
         leader_name = EXCLUDED.leader_name,
         meeting_point = EXCLUDED.meeting_point,
         cards_planted = EXCLUDED.cards_planted,
         highlight_note = EXCLUDED.highlight_note,
         sort_order = EXCLUDED.sort_order,
         is_active = EXCLUDED.is_active`,
      [
        row.id,
        row.day_date,
        row.day_label,
        row.location,
        row.time_label,
        row.leader_name,
        row.meeting_point || '',
        Math.max(0, Number(row.cards_planted ?? 0)),
        row.highlight_note || '',
        row.sort_order,
        row.is_active,
        row.created_at,
      ]
    );
  }

  async deleteEvangelismSlot(id: number): Promise<void> {
    await Promise.all([
      this.pool.query('DELETE FROM evangelism_signups WHERE slot_id = $1', [id]),
      this.pool.query('DELETE FROM evangelism_slots WHERE id = $1', [id]),
    ]);
  }

  async upsertEvangelismSignup(row: PersistedEvangelismSignupRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO evangelism_signups (
         id, slot_id, volunteer_name, phone, normalized_phone,
         needs_transport, transport_mode, pickup_area, notes, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO UPDATE SET
         slot_id = EXCLUDED.slot_id,
         volunteer_name = EXCLUDED.volunteer_name,
         phone = EXCLUDED.phone,
         normalized_phone = EXCLUDED.normalized_phone,
         needs_transport = EXCLUDED.needs_transport,
         transport_mode = EXCLUDED.transport_mode,
         pickup_area = EXCLUDED.pickup_area,
         notes = EXCLUDED.notes`,
      [
        row.id,
        row.slot_id,
        row.volunteer_name,
        row.phone,
        row.normalized_phone,
        row.needs_transport ? 1 : 0,
        row.transport_mode || 'own',
        row.pickup_area || '',
        row.notes,
        row.created_at,
      ]
    );
  }

  async deleteEvangelismSignup(id: number): Promise<void> {
    await this.pool.query('DELETE FROM evangelism_signups WHERE id = $1', [id]);
  }

  async upsertHomeChurchNewcomer(row: PersistedHomeChurchNewcomerRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO home_church_newcomers (
         id, group_slug, guest_name, phone, normalized_phone, invited_by, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         group_slug = EXCLUDED.group_slug,
         guest_name = EXCLUDED.guest_name,
         phone = EXCLUDED.phone,
         normalized_phone = EXCLUDED.normalized_phone,
         invited_by = EXCLUDED.invited_by`,
      [
        row.id,
        row.group_slug,
        row.guest_name,
        row.phone,
        row.normalized_phone,
        row.invited_by,
        row.created_at,
      ]
    );
  }

  async deleteHomeChurchNewcomer(id: number): Promise<void> {
    await this.pool.query('DELETE FROM home_church_newcomers WHERE id = $1', [id]);
  }

  async upsertShanePlayer(row: PersistedShanePlayerRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO shane_players (
         id, player_token, name, raw_phone, normalized_phone, notes, created_at, last_played_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         player_token = EXCLUDED.player_token,
         name = EXCLUDED.name,
         raw_phone = EXCLUDED.raw_phone,
         normalized_phone = EXCLUDED.normalized_phone,
         notes = EXCLUDED.notes,
         last_played_at = EXCLUDED.last_played_at`,
      [
        row.id,
        row.player_token,
        row.name,
        row.raw_phone,
        row.normalized_phone,
        row.notes || '',
        row.created_at,
        row.last_played_at || '',
      ]
    );
  }

  async deleteShanePlayer(playerId: number): Promise<void> {
    await Promise.all([
      this.pool.query('DELETE FROM shane_runs WHERE player_id = $1', [playerId]),
      this.pool.query('DELETE FROM shane_players WHERE id = $1', [playerId]),
    ]);
  }

  async upsertShaneRun(row: PersistedShaneRunRow): Promise<void> {
    await this.pool.query(
      `INSERT INTO shane_runs (
         id, player_id, game_id, status, score, end_reason, started_ms, finished_ms
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         player_id = EXCLUDED.player_id,
         game_id = EXCLUDED.game_id,
         status = EXCLUDED.status,
         score = EXCLUDED.score,
         end_reason = EXCLUDED.end_reason,
         finished_ms = EXCLUDED.finished_ms`,
      [
        row.id,
        row.player_id,
        row.game_id,
        row.status,
        Math.max(0, Math.round(Number(row.score ?? 0))),
        row.end_reason || '',
        row.started_ms,
        row.finished_ms,
      ]
    );
  }

  async clearShaneRuns(): Promise<void> {
    await Promise.all([
      this.pool.query('DELETE FROM shane_runs'),
      this.pool.query("UPDATE shane_players SET last_played_at = ''"),
    ]);
  }

  async clearAllShaneData(): Promise<void> {
    await Promise.all([
      this.pool.query('DELETE FROM shane_runs'),
      this.pool.query('DELETE FROM shane_players'),
    ]);
  }

  async linkVisitorToLead(leadId: number, visitorId: string): Promise<void> {
    await Promise.all([
      this.pool.query(
        'UPDATE analytics_events SET lead_id = $1 WHERE visitor_id = $2 AND lead_id IS NULL',
        [leadId, visitorId]
      ),
      this.pool.query(
        'UPDATE game_runs SET lead_id = $1 WHERE visitor_id = $2 AND lead_id IS NULL',
        [leadId, visitorId]
      ),
    ]);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

async function openVerifiedPool(
  connectionString: string,
  useSsl: boolean
): Promise<pg.Pool> {
  const pool = new Pool({
    connectionString,
    max: 6,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });
  try {
    await pool.query('SELECT 1');
    return pool;
  } catch (err) {
    await pool.end().catch(() => {});
    throw err;
  }
}

/**
 * Connects to PostgreSQL with automatic SSL mode negotiation (Railway internal plain TCP
 * vs Railway public proxy / cloud TLS) and startup warm-up retries.
 */
export async function connectPostgresFromEnv(
  env: NodeJS.ProcessEnv = process.env
): Promise<PostgresPersistenceAdapter | null> {
  const connectionString = resolvePostgresConnectionUrl(env);
  if (!connectionString) {
    return null;
  }

  const preferPlain = shouldPreferPlainTcp(connectionString, env);
  const sslOrder = preferPlain ? [false, true] : [true, false];
  const retryDelaysMs = [0, 750, 1500, 3000];
  let lastError: unknown = null;

  for (const delayMs of retryDelaysMs) {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    for (const useSsl of sslOrder) {
      try {
        const pool = await openVerifiedPool(connectionString, useSsl);
        const adapter = new PostgresPersistenceAdapter(pool as unknown as QueryablePool);
        await adapter.initSchema();
        return adapter;
      } catch (err) {
        lastError = err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to connect to PostgreSQL via DATABASE_URL.');
}
