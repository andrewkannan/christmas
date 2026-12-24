export type ActiveGameId =
  | 'gift-breaker'
  | 'santa-dash'
  | 'present-drop'
  | 'gift-slash'
  | 'candy-match';

export type LegacyGameId =
  | 'gift-tetris'
  | 'ice-hockey'
  | 'claw-machine'
  | 'gift-rush'
  | 'tap-duel'
  | 'starlight-drop';

export type GameId = ActiveGameId | LegacyGameId;

export interface ArcadeGameMeta {
  id: ActiveGameId;
  title: string;
  shortTag: string;
  durationLabel: string;
  controlHint: string;
  emoji: string;
  accentBg: string;
  accentFg: string;
}

export const ACTIVE_ARCADE_GAMES: readonly ArcadeGameMeta[] = [
  {
    id: 'santa-dash',
    title: 'Santa Dash',
    shortTag: '3-Lane Run',
    durationLabel: '3 lives',
    controlHint: 'Swipe Left / Right',
    emoji: '🛷',
    accentBg: 'linear-gradient(135deg, #15803d, #0f5132)',
    accentFg: '#ffffff',
  },
  {
    id: 'present-drop',
    title: 'Present Drop',
    shortTag: 'Tower Stacker',
    durationLabel: '3 lives',
    controlHint: 'Tap to Drop · Stack High for Perfect Combos',
    emoji: '🎄',
    accentBg: 'linear-gradient(135deg, #d97706, #b45309)',
    accentFg: '#ffffff',
  },
  {
    id: 'gift-slash',
    title: 'Berry Slash',
    shortTag: 'Fruit Ninja',
    durationLabel: '3 lives',
    controlHint: 'Swipe Across Ornaments',
    emoji: '⚔️',
    accentBg: 'linear-gradient(135deg, #e11d48, #9f1239)',
    accentFg: '#ffffff',
  },
  {
    id: 'candy-match',
    title: 'Candy Match',
    shortTag: 'Candy Crush',
    durationLabel: '12 moves',
    controlHint: 'Swap Candies · Bombs & Rainbow Stars',
    emoji: '🍬',
    accentBg: 'linear-gradient(135deg, #0284c7, #0369a1)',
    accentFg: '#ffffff',
  },
  {
    id: 'gift-breaker',
    title: 'Gift Breaker',
    shortTag: 'Brick Breaker',
    durationLabel: '3 lives',
    controlHint: 'Drag Paddle · Smash Gifts & Grab Power-Ups',
    emoji: '🎁',
    accentBg: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
    accentFg: '#ffffff',
  },
] as const;

export const GAME_LABELS_MAP: Record<string, string> = {
  'gift-breaker': '🎁 Gift Breaker',
  'ice-hockey': '🏒 Starlight Hockey',
  'claw-machine': '🧸 Claw Grab',
  'santa-dash': '🛷 Santa Dash',
  'present-drop': '🎄 Present Drop',
  'gift-tetris': '🧱 Block Stack',
  'gift-slash': '⚔️ Berry Slash',
  'candy-match': '🍬 Candy Match',
  'gift-rush': '⚡ Gift Rush',
  'tap-duel': '🥊 Tap Duel',
  'starlight-drop': '🎯 Starlight Drop',
};

export type AnalyticsEventType =
  | 'page_view'
  | 'game_start'
  | 'game_complete'
  | 'lead_registered'
  | 'gift_claimed'
  | 'e_invite_view'
  | 'ticket_download'
  | 'invite_share_whatsapp'
  | 'calendar_google'
  | 'calendar_ics'
  | 'maps_click'
  | 'waze_click'
  | 'team_whatsapp_followup';

export type ActivityLogCategory =
  | 'all'
  | 'page_views'
  | 'return_views'
  | 'games_started'
  | 'games_after'
  | 'registered_contacts'
  | 'physical_gifts'
  | 'viral_actions'
  | 'directions'
  | 'maps_only'
  | 'waze_only'
  | 'invite_views'
  | 'shares'
  | 'tickets'
  | 'calendar'
  | 'team_whatsapp';

export type FollowUpStatus = 'new' | 'contacted' | 'replied' | 'confirmed' | 'not_free';

export interface CampaignTargets {
  pageViews: number;
  gamesStarted: number;
  leads: number;
  giftsHandedOut: number;
  gamesAfter: number;
  viralActions: number;
}

export const DEFAULT_CAMPAIGN_TARGETS: CampaignTargets = {
  pageViews: 1500,
  gamesStarted: 500,
  leads: 500,
  giftsHandedOut: 500,
  gamesAfter: 100,
  viralActions: 100,
};

export const DEFAULT_CHURCH_ZONES: readonly string[] = [
  'Zone 1 · JB Central & City',
  'Zone 2 · Mount Austin & Tebrau',
  'Zone 3 · Skudai & Tampoi',
  'Zone 4 · Bukit Indah & Iskandar Puteri',
  'Zone 5 · Permas Jaya & Masai',
  'Zone 6 · Kulai & Senai',
  'Zone 7 · Youth & Young Adults',
  'Zone 8 · Mandarin & Bilingual Fellowship',
  'Zone 9 · Kids & Family Ministry',
  'Other / New Member',
] as const;

export interface EventSettings {
  churchName: string;
  eventTitle: string;
  eventSubtitle: string;
  eventDateIso: string; // YYYY-MM-DDTHH:mm local time
  timezoneOffset: string; // e.g. "+08:00"
  durationMinutes: number;
  venueName: string;
  venueAddress: string;
  mapsUrl: string;
  wazeUrl?: string;
  defaultCountryCode: string; // digits only, e.g. "60" or "65"
  giftDescription: string;
  whatsappTemplate: string;
  reminderTemplate?: string;
  campaignTargets?: CampaignTargets;
  crownTargetSouls?: number;
  crownCountArcadeLeads?: boolean;
  churchZones?: string[];
}

export interface LeadSubmissionInput {
  name: string;
  phone: string;
  countryCode: string;
  gamePlayed: GameId;
  score: number;
  targetScore: number;
  volunteerName: string;
  clientRequestId: string;
  visitorId?: string;
}

export interface PublicClaimResult {
  redemptionCode: string;
  claimToken: string;
  name: string;
  gamePlayed: GameId;
  score: number;
  targetScore: number;
  volunteerName: string;
  giftClaimed: boolean;
  createdAt: string;
  totalGamesPlayed?: number;
  gamesAfterInteraction?: number;
  bestScores?: Partial<Record<GameId, number>>;
}

export interface TrackEventInput {
  visitorId: string;
  claimToken?: string;
  eventType: AnalyticsEventType;
  gameId?: GameId;
  score?: number;
  isPostInteraction?: boolean;
  volunteerName?: string;
}

export interface LeadPatchInput {
  giftClaimed?: boolean;
  whatsappSent?: boolean;
  notes?: string;
  followUpStatus?: FollowUpStatus;
  volunteerName?: string;
  attended?: boolean;
  needsTransport?: boolean;
  pickupArea?: string;
  transportPickupTime?: string;
  transportDriver?: string;
  transportStatus?: TransportArrangementStatus;
  isChurchMember?: boolean;
}

export interface TeamLeadRecord {
  id: number;
  redemptionCode: string;
  name: string;
  rawPhone: string;
  normalizedPhone: string;
  whatsappUrl: string;
  reminderWhatsappUrl: string;
  personalInviteUrl: string;
  gamePlayed: GameId;
  score: number;
  targetScore: number;
  volunteerName: string;
  giftClaimed: boolean;
  whatsappSent: boolean;
  followUpStatus: FollowUpStatus;
  notes: string;
  notesUpdatedAt: string;
  createdAt: string;
  attended?: boolean;
  attendedAt?: string;
  totalGamesPlayed: number;
  gamesAfterInteraction: number;
  inviteShares: number;
  ticketDownloads: number;
  calendarAdds: number;
  eInviteViews: number;
  directionsClicks: number;
  googleMapsClicks: number;
  wazeClicks: number;
  lastActiveAt: string;
}

export interface TeamDashboardStats {
  totalLeads: number;
  giftsClaimed: number;
  whatsappSentCount: number;
  withRemarksCount: number;
  confirmedRsvpCount: number;
  repliedCount: number;
  hotLeadsCount: number;
  byVolunteer: Record<string, number>;
}

export interface TeamLeadsResponse {
  leads: TeamLeadRecord[];
  stats: TeamDashboardStats;
}

export interface MasterOverviewTotals {
  totalPageViews: number;
  uniqueVisitors: number;
  qrScanViews: number;
  returnViewsAfterInteraction: number;
  totalGamesStarted: number;
  totalGamesPlayed: number;
  gamesDuringInteraction: number;
  gamesAfterInteraction: number;
  uniquePlayersAfterInteraction: number;
  avgGamesPerLead: number;
  totalLeads: number;
  visitorToLeadRatePct: number;
  giftsClaimed: number;
  eInviteViews: number;
  repeatEInviteViews: number;
  eTicketDownloads: number;
  invitationsShared: number;
  googleCalendarAdds: number;
  icsCalendarDownloads: number;
  mapsDirectionsClicks: number;
  googleMapsClicks: number;
  wazeClicks: number;
  teamWhatsappFollowupsSent: number;
  teamWhatsappClicksTotal: number;
  confirmedRsvps: number;
  repliedContacts: number;
  contactsWithRemarks: number;
}

export interface GameAnalyticsRow {
  gameId: GameId;
  starts: number;
  completions: number;
  duringInteraction: number;
  afterInteraction: number;
  avgScore: number;
  highScore: number;
}

export interface VolunteerAnalyticsRow {
  volunteerName: string;
  views: number;
  uniqueVisitors: number;
  gamesPlayed: number;
  gamesAfterInteraction: number;
  leadsCount: number;
  giftsClaimed: number;
  sharedInvites: number;
  whatsappFollowedUp: number;
  confirmedRsvps: number;
  withRemarks: number;
}

export interface RecentActivityItem {
  id: number;
  eventType: AnalyticsEventType;
  leadId: number | null;
  guestName: string | null;
  guestPhone: string | null;
  redemptionCode: string | null;
  visitorTag: string;
  volunteerName: string;
  gameId: string;
  score: number;
  isPostInteraction: boolean;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  eventType: AnalyticsEventType;
  leadId: number | null;
  guestName: string | null;
  guestPhone: string | null;
  redemptionCode: string | null;
  followUpStatus: FollowUpStatus | null;
  visitorId: string;
  visitorTag: string;
  volunteerName: string;
  gameId: string;
  score: number;
  isPostInteraction: boolean;
  createdAt: string;
}

export interface ActivityLogResponse {
  category: ActivityLogCategory;
  totalMatching: number;
  entries: ActivityLogEntry[];
}

export interface StorageStatusInfo {
  engine: 'postgres' | 'sqlite';
  persistent: boolean;
  warning: string | null;
}

export interface MasterAnalyticsResponse {
  overview: MasterOverviewTotals;
  targets: CampaignTargets;
  storage?: StorageStatusInfo;
  byGame: GameAnalyticsRow[];
  byVolunteer: VolunteerAnalyticsRow[];
  recentActivity: RecentActivityItem[];
}

/** One row on a public leaderboard. Names are always privacy-formatted ("Mei L."). */
export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isMe: boolean;
}

export interface GameLeaderboard {
  gameId: ActiveGameId;
  totalPlayers: number;
  top: LeaderboardEntry[];
  /** The requesting player's own all-time best and rank, when a valid claim token was supplied. */
  me: { rank: number; score: number } | null;
}

export interface LeaderboardResponse {
  games: GameLeaderboard[];
}

/** One player's all-time personal best row in the unlimited game standings. */
export interface FullLeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isMe: boolean;
  achievedAt: string;
}

export interface FullGameLeaderboard {
  gameId: ActiveGameId;
  totalPlayers: number;
  entries: FullLeaderboardEntry[];
  me: { rank: number; score: number } | null;
}

export type RunStatus = 'verified' | 'rejected';

export interface RunFinishResult {
  status: RunStatus;
  score: number;
  /** Rank of this player's all-time best on this game (registered players only). */
  rank: number | null;
  /** Where this score WOULD place if the player registered (unregistered players only). */
  wouldRank: number | null;
  /** True when this run beat the player's previous best on the board. */
  isPersonalBest: boolean;
  board: GameLeaderboard;
  claim: PublicClaimResult | null;
}

export type HockeyRole = 'host' | 'joiner';
export type HockeySessionMode = 'solo' | 'host' | 'joiner';
export type HockeyRoomStatus = 'waiting' | 'countdown' | 'playing' | 'finished';

export interface HockeySessionConfig {
  mode: HockeySessionMode;
  roomCode?: string;
  playerToken?: string;
  myName: string;
  opponentName: string;
  initialSnapshot?: HockeyRoomSnapshot;
}

export interface HockeyMatchTallies {
  myGoals: number;
  oppGoals: number;
  opponentName: string;
}

export interface HockeyPuckSnapshot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turbo: boolean;
}

export interface HockeyStrikerSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  connected: boolean;
  botControlled: boolean;
  name: string;
}

export interface HockeyGoalBanner {
  scorer: 'me' | 'opp';
  points: number;
  turbo: boolean;
  seq: number;
}

/**
 * Player-centric room snapshot: coordinates are already oriented so THIS player's half
 * is always the bottom half (y in [450, 900]) and the opponent's half is above the top portal (y in [0, 450]).
 */
export interface HockeyRoomSnapshot {
  code: string;
  role: HockeyRole;
  status: HockeyRoomStatus;
  countdown: number;
  elapsedMs: number;
  timeLeftMs: number;
  winGoals: number;
  myGoals: number;
  oppGoals: number;
  myArcadeScore: number;
  oppArcadeScore: number;
  myStriker: HockeyStrikerSnapshot;
  oppStriker: HockeyStrikerSnapshot;
  pucks: HockeyPuckSnapshot[];
  starGateX: number;
  starGateActive: boolean;
  lastGoal: HockeyGoalBanner | null;
  serverTimeMs: number;
}

export interface CreateHockeyRoomResponse {
  code: string;
  playerToken: string;
  role: 'host';
  snapshot: HockeyRoomSnapshot;
}

export interface JoinHockeyRoomResponse {
  code: string;
  playerToken: string;
  role: 'joiner';
  snapshot: HockeyRoomSnapshot;
}

export type TeamUserRole = 'admin' | 'member' | 'sg_admin' | 'followup';

export interface TeamSessionUser {
  id: number | null;
  name: string;
  role: TeamUserRole;
  authMethod: 'master_pin' | 'sg_pin' | 'passcode';
}

export interface TeamMemberRecord {
  id: number;
  name: string;
  role: TeamUserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface TeamUsersResponse {
  users: TeamMemberRecord[];
}

export type BoothGameId =
  | 'star-plinko'
  | 'wise-gifts'
  | 'blessing-basket'
  | 'tree-light';

export type BoothRelationship = 'Friend' | 'Family' | 'Colleague' | 'Neighbor';

export interface BoothGameMeta {
  id: BoothGameId;
  title: string;
  subtitle: string;
  generationTag: string;
  durationLabel: string;
  controlHint: string;
  emoji: string;
  accentBg: string;
  accentFg: string;
}

export const BOOTH_ARCADE_GAMES: readonly BoothGameMeta[] = [
  {
    id: 'star-plinko',
    title: 'Star of Bethlehem Drop',
    subtitle: 'Drop 3 glowing Christmas stars through musical pegs into Golden Seat buckets!',
    generationTag: 'Seniors, Kids & All Ages · 1-Tap',
    durationLabel: '3 Star Drops',
    controlHint: '1-Tap Drop · Zero Stress · 100% Win',
    emoji: '🌟',
    accentBg: 'linear-gradient(135deg, #d97706, #92400e)',
    accentFg: '#ffffff',
  },
  {
    id: 'wise-gifts',
    title: '3 Wise Gifts Shuffle',
    subtitle: 'Follow the Nativity Star hidden inside 3 shuffling golden gift boxes!',
    generationTag: 'Aunties, Uncles & Families · 3 Speeds',
    durationLabel: '3 Rounds',
    controlHint: 'Gentle, Festive or Turbo Speed',
    emoji: '🎁',
    accentBg: 'linear-gradient(135deg, #d70015, #99000f)',
    accentFg: '#ffffff',
  },
  {
    id: 'blessing-basket',
    title: 'Overflowing Blessing Basket',
    subtitle: 'Slide the wide Christmas basket to catch Joy, Peace, Hope & Love for your friend!',
    generationTag: 'Kids, Parents & Seniors · Forgiving Catch',
    durationLabel: '20 Seconds',
    controlHint: 'Slide or Tap Left / Right · No Bombs',
    emoji: '🧺',
    accentBg: 'linear-gradient(135deg, #15803d, #0f5132)',
    accentFg: '#ffffff',
  },
  {
    id: 'tree-light',
    title: 'Light Up the Christmas Tree',
    subtitle: 'Ring the dual Christmas bells & answer the Star Bonus to ignite the giant tree!',
    generationTag: 'Youth, Young Adults & Duos · High Energy',
    durationLabel: '20 Seconds',
    controlHint: 'Rapid Bell Tap + Bonus Trivia Star',
    emoji: '🎄',
    accentBg: 'linear-gradient(135deg, #0284c7, #0369a1)',
    accentFg: '#ffffff',
  },
] as const;

export const BOOTH_GAME_LABELS_MAP: Record<BoothGameId, string> = {
  'star-plinko': '🌟 Star of Bethlehem Drop',
  'wise-gifts': '🎁 3 Wise Gifts Shuffle',
  'blessing-basket': '🧺 Overflowing Blessing Basket',
  'tree-light': '🎄 Light Up the Christmas Tree',
};

export interface BoothWinnerSubmissionInput {
  memberName: string;
  memberPhone: string;
  countryCode: string;
  friendName: string;
  relationship: BoothRelationship;
  seatsReserved: number;
  friendPhone?: string;
  gamePlayed: BoothGameId;
  score: number;
  clientRequestId: string;
}

export interface BoothWinnerPatchInput {
  tokenHandedOut?: boolean;
  whatsappSent?: boolean;
  friendOpened?: boolean;
  notes?: string;
  seatsReserved?: number;
}

export interface BoothWinnerRecord {
  id: number;
  voucherCode: string;
  memberName: string;
  memberPhone: string;
  normalizedPhone: string;
  friendName: string;
  relationship: BoothRelationship;
  seatsReserved: number;
  friendPhone: string;
  gamePlayed: BoothGameId;
  score: number;
  tokenHandedOut: boolean;
  whatsappSent: boolean;
  friendOpened: boolean;
  notes: string;
  createdAt: string;
  friendInviteUrl: string;
  friendWhatsappUrl: string;
  memberFollowupWhatsappUrl: string;
}

export interface BoothWinnersStats {
  totalMembersPlayed: number;
  totalNewSoulSeats: number;
  tokensHandedOut: number;
  whatsappSentCount: number;
  friendsOpenedCount: number;
  byGame: Record<BoothGameId, number>;
  byRelationship: Record<string, number>;
}

export interface BoothWinnersResponse {
  winners: BoothWinnerRecord[];
  stats: BoothWinnersStats;
}

export interface BoothPublicTickerItem {
  voucherCode: string;
  memberName: string;
  friendName: string;
  relationship: BoothRelationship;
  seatsReserved: number;
  gamePlayed: BoothGameId;
  score: number;
  createdAt: string;
}

export interface BoothPublicSummaryResponse {
  totalMembersPlayed: number;
  totalNewSoulSeats: number;
  tokensHandedOut: number;
  recentWinners: BoothPublicTickerItem[];
}

/* ==========================================================================
   /register (Church Member Soul Registration), /present (King of Glory Crown),
   and /admin (Unified Christmas Registration & Attendance Console)
   ========================================================================== */

export interface SoulRegistrationInput {
  memberName: string;
  memberPhone: string;
  churchZone: string;
  soulName: string;
  memberCount: number;
  soulPhone: string;
  address?: string;
  countryCode?: string;
  clientRequestId?: string;
}

/**
 * /register guest self sign-up (from the physical "Jesus, the King of Glory" invitation card).
 * Stored in soul_registrations with church_zone = GUEST_SIGNUP_ZONE so it shows up in /admin
 * and counts toward the /present crown with no database migration.
 */
export const GUEST_SIGNUP_ZONE = 'Guest Self Sign-up';
export const SG_GUEST_SIGNUP_ZONE = 'Singapore Guest Sign-up';
export const GUEST_SIGNUP_DEFAULT_INVITER = 'Self sign-up (invitation card)';
export const MEMBER_RESERVE_DEFAULT_ZONE = 'Johor Bahru';
export const MEMBER_SELF_NOTE = 'Church member seat';
export const MEMBER_SOUL_NOTE = 'Invited soul / friend';

export interface MemberDirectoryStatus {
  totalContacts: number;
  sharedPhonesSkipped: number;
  lastImportedAt: string;
}

export interface MemberDirectoryImportResult {
  totalRowsRead: number;
  locationFilteredOut: number;
  invalidRowsSkipped: number;
  duplicatesRemoved: number;
  sharedPhonesFlagged: number;
  importedContacts: number;
  lastImportedAt: string;
}

export interface ExistingReservedGuest {
  id: number;
  name: string;
  phone: string;
  seats: number;
}

export interface ExistingMemberReservationLookup {
  hasSelf: boolean;
  selfId?: number;
  memberSeats: number;
  guests: ExistingReservedGuest[];
}

export interface MemberLookupResult {
  matched: boolean;
  source?: 'reservation' | 'revival';
  name?: string;
  defaultSeats?: number;
  existingReservation?: ExistingMemberReservationLookup;
}

export interface MemberReserveSoulInput {
  id?: number;
  name: string;
  phone: string;
  seats?: number;
}

export interface MemberReserveInput {
  memberName: string;
  memberPhone: string;
  churchZone?: string;
  includeSelf: boolean;
  memberSeats?: number;
  souls: MemberReserveSoulInput[];
  countryCode?: string;
  clientRequestId?: string;
}

export interface MemberReservedEntry {
  id: number;
  name: string;
  phone: string;
  seats: number;
  isSelf: boolean;
  whatsappInviteUrl?: string;
}

export interface MemberReserveResult {
  memberName: string;
  memberPhone: string;
  churchZone: string;
  totalSeats: number;
  memberSeats: number;
  soulsSeats: number;
  entries: MemberReservedEntry[];
  createdAt: string;
}

export interface GuestSignupInput {
  guestName: string;
  guestPhone: string;
  seats: number;
  invitedBy?: string;
  needsTransport?: boolean;
  pickupArea?: string;
  transportPickupTime?: string;
  transportDriver?: string;
  transportStatus?: TransportArrangementStatus;
  countryCode?: string;
  campus?: 'jb' | 'sg';
  clientRequestId?: string;
}

export interface GuestSignupResult {
  confirmationCode: string;
  guestName: string;
  guestPhone: string;
  seats: number;
  invitedBy: string;
  needsTransport: boolean;
  pickupArea: string;
  createdAt: string;
}

export type SoulPersonType = 'church_member' | 'invited_guest' | 'direct_guest';
export type AdminPersonType = SoulPersonType | 'arcade_guest';

export interface SoulRegistrationPatchInput {
  attended?: boolean;
  whatsappSent?: boolean;
  notes?: string;
  memberCount?: number;
  churchZone?: string;
  address?: string;
  personType?: SoulPersonType;
  needsTransport?: boolean;
  pickupArea?: string;
  transportPickupTime?: string;
  transportDriver?: string;
  transportStatus?: TransportArrangementStatus;
}

export interface SoulRegistrationRecord {
  id: number;
  confirmationCode: string;
  personType: SoulPersonType;
  memberName: string;
  memberPhone: string;
  memberNormalizedPhone: string;
  churchZone: string;
  soulName: string;
  memberCount: number;
  soulPhone: string;
  soulNormalizedPhone: string;
  address: string;
  needsTransport: boolean;
  pickupArea: string;
  attended: boolean;
  attendedAt: string;
  whatsappSent: boolean;
  notes: string;
  createdAt: string;
  soulWhatsappUrl: string;
  memberWhatsappUrl: string;
  assignedToMemberId?: number | null;
  assignedToName?: string;
  followupOutcome?: GuestFollowupOutcome;
  cardWaClicks?: number;
  cardWaLastAt?: string;
  cardWaLastBy?: string;
  waTextClicks?: number;
  waTextLastAt?: string;
  waTextLastBy?: string;
  notesUpdatedAt?: string;
  notesUpdatedBy?: string;
  reminderSent?: boolean;
  reminderSentAt?: string;
  reminderSentBy?: string;
  wishesSent?: boolean;
  wishesSentAt?: string;
  wishesSentBy?: string;
  guestCategory?: string;
  checkedInBy?: string;
}

export interface CrownZoneStat {
  zone: string;
  registrationsCount: number;
  soulsCount: number;
  attendedSoulsCount: number;
}

export interface CrownFeedItem {
  id: string;
  source: 'register' | 'arcade';
  confirmationCode: string;
  memberName: string;
  churchZone: string;
  soulName: string;
  memberCount: number;
  createdAt: string;
}

export interface TvGoldMemberCard {
  key: string;
  memberName: string;
  familySeats: number;
  invitedGuestSeats: number;
  invitedGuestCount: number;
  latestAt: string;
}

export interface TvRedMemberCard {
  key: string;
  memberName: string;
  familySeats: number;
  latestAt: string;
}

export interface TvDirectGuestBadge {
  id: string;
  name: string;
  seats: number;
  source: 'register' | 'arcade';
  createdAt: string;
}

export interface TvBoardData {
  totalSeatsReserved: number;
  churchMemberSeats: number;
  churchMemberCount: number;
  invitedGuestSeats: number;
  invitedGuestEntries: number;
  directGuestSeats: number;
  arcadeGuestCount: number;
  totalGuestsCount: number;
  goldMembers: TvGoldMemberCard[];
  redMembers: TvRedMemberCard[];
  directGuests: TvDirectGuestBadge[];
}

export interface CrownStatusResponse {
  targetSouls: number;
  countArcadeLeads: boolean;
  totalProgressSouls: number;
  registeredSoulsHeadcount: number;
  registeredGroupsCount: number;
  arcadeLeadsCount: number;
  attendedSoulsCount: number;
  fillPercentage: number;
  churchZones: string[];
  zoneLeaderboard: CrownZoneStat[];
  recentRegistrations: CrownFeedItem[];
  tvBoard: TvBoardData;
}

export interface CrownSettingsPatchInput {
  crownTargetSouls?: number;
  crownCountArcadeLeads?: boolean;
  churchZones?: string[];
}

export type GuestRsvpStatus = 'pending' | 'confirmed' | 'declined';

export type GuestFollowupOutcome =
  | 'pending'
  | 'sent_no_reply'
  | 'will_come'
  | 'needs_transport'
  | 'no_whatsapp'
  | 'not_reachable'
  | 'declined';

export type TransportArrangementStatus =
  | 'pending'
  | 'arranged'
  | 'confirmed'
  | 'picked_up';

export type FollowupActionType =
  | 'card_wa_click'
  | 'wa_text_click'
  | 'send_reminder_click'
  | 'send_wishes_click'
  | 'note_saved'
  | 'outcome_changed'
  | 'transport_updated'
  | 'seats_updated'
  | 'assigned';

export interface FollowupAssigneeOption {
  id: number;
  name: string;
  active: boolean;
  lastLoginAt: string;
}

export interface FollowupWorkerStat {
  memberId: number;
  name: string;
  active: boolean;
  lastLoginAt: string;
  lastActionAt: string;
  assignedCount: number;
  assignedSeats: number;
  cardWaClickedRecords: number;
  totalCardWaClicks: number;
  waTextClickedRecords: number;
  totalWaTextClicks: number;
  contactedCount: number;
  notesCount: number;
  willComeCount: number;
  willComeSeats: number;
  declinedCount: number;
  transportCount: number;
  reminderSentCount: number;
  wishesTargetCount: number;
  wishesSentCount: number;
}

export interface FollowupActionLogEntry {
  id: number;
  actorMemberId: number | null;
  actorName: string;
  recordSource: 'register' | 'arcade';
  recordId: number;
  guestName: string;
  actionType: FollowupActionType;
  detail: string;
  createdAt: string;
}

export interface FollowupMonitorSummary {
  unassignedJbGuestsCount: number;
  unassignedJbGuestsSeats: number;
  workers: FollowupWorkerStat[];
  recentActions: FollowupActionLogEntry[];
}

export interface PersonalInviteRecord {
  code: string;
  guestName: string;
  seats: number;
  campus: 'jb' | 'sg';
  source: 'register' | 'arcade';
  rsvpStatus: GuestRsvpStatus;
  rsvpConfirmedAt: string;
  needsTransport: boolean;
  pickupArea: string;
}

export interface AdminUnifiedRecord {
  uid: string;
  source: 'register' | 'arcade';
  campus: 'jb' | 'sg';
  personType: AdminPersonType;
  recordId: number;
  code: string;
  soulName: string;
  soulPhone: string;
  soulNormalizedPhone: string;
  memberCount: number;
  address: string;
  needsTransport?: boolean;
  pickupArea?: string;
  transportPickupTime?: string;
  transportDriver?: string;
  transportStatus?: TransportArrangementStatus;
  memberName: string;
  memberPhone: string;
  memberNormalizedPhone: string;
  churchZone: string;
  gamePlayed: string;
  score: number;
  arcadeMerged?: boolean;
  mergedLeadId?: number;
  attended: boolean;
  attendedAt: string;
  rsvpStatus: GuestRsvpStatus;
  rsvpConfirmedAt: string;
  whatsappSent: boolean;
  giftClaimed: boolean;
  notes: string;
  createdAt: string;
  soulWhatsappUrl: string;
  memberWhatsappUrl: string;
  assignedToMemberId?: number | null;
  assignedToName?: string;
  followupOutcome?: GuestFollowupOutcome;
  cardWaClicks?: number;
  cardWaLastAt?: string;
  cardWaLastBy?: string;
  waTextClicks?: number;
  waTextLastAt?: string;
  waTextLastBy?: string;
  notesUpdatedAt?: string;
  notesUpdatedBy?: string;
  reminderSent?: boolean;
  reminderSentAt?: string;
  reminderSentBy?: string;
  wishesSent?: boolean;
  wishesSentAt?: string;
  wishesSentBy?: string;
  guestCategory?: string;
  checkedInBy?: string;
}

export interface AdminOverviewStats {
  crownTargetSouls: number;
  crownCountArcadeLeads: boolean;
  crownProgressSouls: number;
  crownFillPercentage: number;
  totalUnifiedRecords: number;
  totalCombinedHeadcount: number;
  registerRecordsCount: number;
  registerHeadcount: number;
  churchMemberRecordsCount: number;
  churchMemberHeadcount: number;
  invitedGuestRecordsCount: number;
  invitedGuestHeadcount: number;
  directGuestRecordsCount: number;
  directGuestHeadcount: number;
  newGuestsTotalRecordsCount: number;
  newGuestsTotalHeadcount: number;
  arcadeRecordsCount: number;
  mergedArcadeLeadsCount: number;
  attendedRecordsCount: number;
  attendedHeadcount: number;
  rsvpConfirmedRecordsCount: number;
  rsvpConfirmedHeadcount: number;
  whatsappSentCount: number;
  jbRecordsCount: number;
  jbHeadcount: number;
  jbChurchMemberHeadcount: number;
  jbGuestHeadcount: number;
  jbAttendedHeadcount: number;
  jbTransportCount: number;
  sgRecordsCount: number;
  sgHeadcount: number;
  sgDirectGuestHeadcount: number;
  sgArcadeHeadcount: number;
  sgAttendedHeadcount: number;
  sgTransportCount: number;
}

export const TRACKED_PAGES = [
  { path: '/', label: 'Christmas Arcade Lobby', category: 'public' },
  { path: '/register', label: 'Guest Sign-Up (QR Card)', category: 'public' },
  { path: '/reserve', label: 'Church Member Reserve', category: 'public' },
  { path: '/sggame', label: 'Singapore Christmas Arcade', category: 'public' },
  { path: '/sgregister', label: 'Singapore Guest Sign-Up', category: 'public' },
] as const;

export type TrackedPagePath = (typeof TRACKED_PAGES)[number]['path'];

export interface PageVisitRow {
  pagePath: TrackedPagePath;
  label: string;
  category: 'public' | 'staff';
  totalVisits: number;
  uniqueVisitors: number;
  visitsToday: number;
  lastVisitedAt: string;
}

export interface PageVisitSummary {
  totalVisits: number;
  publicTotalVisits: number;
  uniqueVisitors: number;
  visitsToday: number;
  pages: PageVisitRow[];
}

export interface DeletedRecordBackup {
  id: number;
  source: 'register' | 'arcade';
  originalId: number;
  personType: AdminPersonType;
  code: string;
  soulName: string;
  soulPhone: string;
  memberCount: number;
  memberName: string;
  memberPhone: string;
  churchZone: string;
  notes: string;
  deletedBy: string;
  deletedAt: string;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  crownStatus: CrownStatusResponse;
  pageVisits: PageVisitSummary;
  deletedBackups: DeletedRecordBackup[];
  records: AdminUnifiedRecord[];
  followupTeam?: FollowupAssigneeOption[];
  followupMonitor?: FollowupMonitorSummary;
}

export interface EvangelismMemberBadge {
  name: string;
  note?: string;
}

export interface EvangelismOutreachGuestRecord {
  uid: string;
  source: 'arcade' | 'register';
  name: string;
  phone: string;
  seats: number;
  gamePlayed?: string;
  score?: number;
  needsTransport?: boolean;
  pickupArea?: string;
  transportPickupTime?: string;
  transportDriver?: string;
  transportStatus?: TransportArrangementStatus;
  createdAt: string;
  whatsappUrl: string;
}

export interface EvangelismSlotPublic {
  id: number;
  dayDate: string;
  dayLabel: string;
  location: string;
  timeLabel: string;
  leaderName: string;
  meetingPoint: string;
  cardsPlanted: number;
  highlightNote: string;
  sortOrder: number;
  isActive: boolean;
  volunteerCount: number;
  members: EvangelismMemberBadge[];
  guestSignupsCount: number;
  guestSeatsCount: number;
}

export type EvangelismTransportMode = 'own' | 'need_ride' | 'can_drive';

export interface EvangelismSignupRecord {
  id: number;
  slotId: number;
  volunteerName: string;
  phone: string;
  normalizedPhone: string;
  needsTransport: boolean;
  transportMode: EvangelismTransportMode;
  pickupArea: string;
  notes: string;
  createdAt: string;
  whatsappUrl: string;
}

export interface EvangelismSlotAdmin extends EvangelismSlotPublic {
  volunteers: EvangelismSignupRecord[];
  guestSignups: EvangelismOutreachGuestRecord[];
}

export interface EvangelismAdminResponse {
  totalUniqueVolunteers: number;
  totalSlotSignups: number;
  totalNeedTransport: number;
  totalCardsPlanted: number;
  totalOutreachGuestSignups: number;
  totalOutreachGuestSeats: number;
  activeSlotsCount: number;
  slots: EvangelismSlotAdmin[];
}

export interface EvangelismSignupInput {
  name: string;
  phone: string;
  slotIds: number[];
  needsTransport?: boolean;
  transportMode?: EvangelismTransportMode;
  pickupArea?: string;
  notes?: string;
  countryCode?: string;
}

export interface EvangelismSignupResult {
  volunteerName: string;
  phone: string;
  normalizedPhone: string;
  needsTransport: boolean;
  transportMode: EvangelismTransportMode;
  pickupArea: string;
  addedCount: number;
  alreadySignedUpCount: number;
  confirmedSlots: EvangelismSlotPublic[];
}

export interface EvangelismSlotMutationInput {
  dayDate: string;
  dayLabel: string;
  location: string;
  timeLabel: string;
  leaderName: string;
  meetingPoint?: string;
  cardsPlanted?: number;
  highlightNote?: string;
  sortOrder?: number;
  isActive?: boolean;
}

/* ==========================================================================
   /homechurchselesajaya — Christmas @ Home Church Newcomer Sign-Up
   ========================================================================== */

export interface HomeChurchNewcomerInput {
  name: string;
  phone: string;
  invitedBy: string;
  countryCode?: string;
}

export interface HomeChurchNewcomerRecord {
  id: number;
  groupSlug: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  invitedBy: string;
  createdAt: string;
  whatsappUrl: string;
}

export interface HomeChurchSignupResult {
  id: number;
  groupSlug: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  invitedBy: string;
  updatedExisting: boolean;
  createdAt: string;
}

export interface HomeChurchAdminResponse {
  groupSlug: string;
  totalCount: number;
  newcomers: HomeChurchNewcomerRecord[];
}

/* ==========================================================================
   /come — JB Christmas Eve Door Check-In & Walk-In Crew Station
   ========================================================================== */

export const GUEST_AGE_CATEGORIES = [
  { value: 'church_member_tag', label: 'Church Member', shortLabel: 'Church Member', sub: '', emoji: '⛪', group: 'status' },
  { value: 'newcomer', label: 'New Comer', shortLabel: 'New Comer', sub: '', emoji: '🌱', group: 'status' },
  { value: 'visitor', label: 'Visitor', shortLabel: 'Visitor', sub: '', emoji: '🎟️', group: 'status' },
  { value: 'kids', label: 'Kids (Below 12 Years Old)', shortLabel: 'Kids (<12)', sub: 'Below 12 yrs', emoji: '🧒', group: 'life' },
  { value: 'youth', label: 'Youth (Below 24 Years Old)', shortLabel: 'Youth (<24)', sub: 'Below 24 yrs', emoji: '🧑', group: 'life' },
  { value: 'young_adult', label: 'Young Adult (Above 24 Years Old)', shortLabel: 'Young Adult (24+)', sub: 'Above 24 yrs', emoji: '✨', group: 'life' },
  { value: 'young_couple', label: 'Young Couple', shortLabel: 'Young Couple', sub: '', emoji: '💑', group: 'life' },
  { value: 'senior_couple', label: 'Senior Couple', shortLabel: 'Senior Couple', sub: '', emoji: '🤍', group: 'life' },
  { value: 'single_parent', label: 'Single Parent', shortLabel: 'Single Parent', sub: '', emoji: '🫶', group: 'life' },
  { value: 'family_kids', label: 'Family with Children (All Below 12 Years Old)', shortLabel: 'Family (<12)', sub: 'All below 12 yrs', emoji: '👨‍👩‍👧', group: 'life' },
  { value: 'family_mixed', label: 'Family with Mixed Age Children (Youth and Below 12 Years Old)', shortLabel: 'Family (Mixed)', sub: 'Youth & below 12', emoji: '👨‍👩‍👧‍👦', group: 'life' },
  { value: 'senior', label: 'Senior Citizen', shortLabel: 'Senior', sub: '', emoji: '🧓', group: 'life' },
] as const;

export type GuestAgeCategory = (typeof GUEST_AGE_CATEGORIES)[number]['value'];

export function parseGuestCategories(raw: string | undefined | null): GuestAgeCategory[] {
  if (!raw) return [];
  const valid = new Set<string>(GUEST_AGE_CATEGORIES.map((c) => c.value));
  const out: GuestAgeCategory[] = [];
  for (const part of String(raw).split(',')) {
    const v = part.trim().toLowerCase();
    if (v && valid.has(v) && !out.includes(v as GuestAgeCategory)) {
      out.push(v as GuestAgeCategory);
    }
  }
  return out;
}

export interface ComeAttendeeRecord {
  uid: string;
  source: 'register' | 'arcade';
  recordId: number;
  personType: AdminPersonType;
  code: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  seats: number;
  location: string;
  invitedBy: string;
  notes: string;
  category: string;
  attended: boolean;
  attendedAt: string;
  checkedInBy: string;
  assignedToName: string;
  rsvpStatus: GuestRsvpStatus;
  followupOutcome: GuestFollowupOutcome;
  needsTransport: boolean;
  createdAt: string;
  isWalkIn: boolean;
}

export interface ComeOverviewStats {
  checkedInSeats: number;
  checkedInRecords: number;
  totalReservedSeats: number;
  totalRecords: number;
  expectedComingSeats: number;
  membersInSeats: number;
  membersTotalSeats: number;
  invitedInSeats: number;
  invitedTotalSeats: number;
  directInSeats: number;
  directTotalSeats: number;
  walkInsInSeats: number;
  walkInsRecords: number;
  taggedRecords: number;
}

export interface ComeOverviewResponse {
  records: ComeAttendeeRecord[];
  locations: string[];
  inviters: string[];
  stats: ComeOverviewStats;
}

export interface ComeWalkInInput {
  name: string;
  phone: string;
  seats: number;
  location?: string;
  invitedBy?: string;
  notes?: string;
  category?: string;
  attended?: boolean;
}

export interface ComeRecordPatchInput {
  attended?: boolean;
  seats?: number;
  name?: string;
  phone?: string;
  location?: string;
  invitedBy?: string;
  notes?: string;
  category?: string;
}

/* ============================================================================
   Christmas @ Shane Home — Isolated Home Arcade, TV Present & Host Admin Types
   ============================================================================ */

export interface ShanePlayerProfile {
  id: number;
  playerToken: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  notes: string;
  bestScores: Partial<Record<ActiveGameId, number>>;
  totalBestScore: number;
  gamesPlayedCount: number;
  createdAt: string;
  lastPlayedAt: string;
}

export interface ShaneOverallEntry {
  rank: number;
  playerId: number;
  name: string;
  totalBestScore: number;
  gamesPlayed: number;
  bestScores: Partial<Record<ActiveGameId, number>>;
  isMe: boolean;
  lastPlayedAt: string;
}

export interface ShaneRecentRunEntry {
  id: string;
  playerName: string;
  gameId: ActiveGameId;
  score: number;
  finishedAt: string;
}

export interface ShanePresentResponse {
  shaneUrl: string;
  totalPlayers: number;
  totalRuns: number;
  overallTop: ShaneOverallEntry[];
  games: GameLeaderboard[];
  recentRuns: ShaneRecentRunEntry[];
  meOverall: ShaneOverallEntry | null;
  updatedAt: string;
}

export interface ShaneAdminOverviewResponse {
  players: ShanePlayerProfile[];
  overallStandings: ShaneOverallEntry[];
  games: GameLeaderboard[];
  recentRuns: ShaneRecentRunEntry[];
  stats: {
    totalPlayers: number;
    totalRuns: number;
    highestTotalScore: number;
    topPlayerName: string;
    mostPopularGameId: ActiveGameId | null;
  };
}




