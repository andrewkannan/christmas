import type {
  ActiveGameId,
  ActivityLogCategory,
  ActivityLogResponse,
  AdminOverviewResponse,
  BoothPublicSummaryResponse,
  BoothWinnerPatchInput,
  BoothWinnerRecord,
  BoothWinnersResponse,
  BoothWinnerSubmissionInput,
  ComeOverviewResponse,
  ComeRecordPatchInput,
  ComeWalkInInput,
  ComeAttendeeRecord,
  CreateHockeyRoomResponse,
  CrownSettingsPatchInput,
  CrownStatusResponse,
  EvangelismAdminResponse,
  EvangelismSignupInput,
  EvangelismSignupResult,
  EvangelismSlotAdmin,
  EvangelismSlotMutationInput,
  EvangelismSlotPublic,
  EventSettings,
  FullGameLeaderboard,
  GuestFollowupOutcome,
  HockeyRoomSnapshot,
  HomeChurchAdminResponse,
  HomeChurchNewcomerInput,
  HomeChurchSignupResult,
  JoinHockeyRoomResponse,
  LeadSubmissionInput,
  LeaderboardResponse,
  MasterAnalyticsResponse,
  MemberDirectoryImportResult,
  MemberDirectoryStatus,
  MemberLookupResult,
  MemberReserveInput,
  MemberReserveResult,
  PersonalInviteRecord,
  PublicClaimResult,
  RunFinishResult,
  ShaneAdminOverviewResponse,
  ShanePlayerProfile,
  ShanePresentResponse,
  SoulRegistrationInput,
  GuestSignupInput,
  GuestSignupResult,
  SoulRegistrationPatchInput,
  SoulRegistrationRecord,
  TeamLeadRecord,
  TeamLeadsResponse,
  TeamMemberRecord,
  TeamSessionUser,
  TeamUserRole,
  TransportArrangementStatus,
  TeamUsersResponse,
} from '../types.ts';
import type { RoundEndReason } from '../games/rules.ts';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchPublicConfig(): Promise<{
  settings: EventSettings;
  googleCalendarUrl: string;
}> {
  const res = await fetch('/api/public/config');
  return parseJsonOrThrow(res);
}

export async function fetchSavedPass(
  claimToken: string
): Promise<{ claim: PublicClaimResult }> {
  const res = await fetch(`/api/public/pass/${encodeURIComponent(claimToken)}`);
  return parseJsonOrThrow(res);
}

const ROUND_REQUEST_TIMEOUT_MS = 8000;

export async function startGameRun(payload: {
  gameId: ActiveGameId;
  visitorId: string;
  claimToken?: string;
  volunteerName?: string;
}): Promise<{ runId: string }> {
  const res = await fetch('/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function finishGameRun(
  runId: string,
  payload: { visitorId: string; score: number; endReason: RoundEndReason }
): Promise<RunFinishResult> {
  const res = await fetch(`/api/runs/${encodeURIComponent(runId)}/finish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function fetchLeaderboards(claimToken?: string): Promise<LeaderboardResponse> {
  const qs = claimToken ? `?claimToken=${encodeURIComponent(claimToken)}` : '';
  const res = await fetch(`/api/leaderboard${qs}`, {
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function fetchFullGameLeaderboard(
  gameId: ActiveGameId,
  claimToken?: string
): Promise<FullGameLeaderboard> {
  const qs = claimToken ? `?claimToken=${encodeURIComponent(claimToken)}` : '';
  const res = await fetch(`/api/leaderboard/${encodeURIComponent(gameId)}${qs}`, {
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function submitWinnerLead(
  payload: LeadSubmissionInput
): Promise<{ claim: PublicClaimResult }> {
  const res = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function markGiftClaimedPublic(
  claimToken: string
): Promise<{ claim: PublicClaimResult }> {
  const res = await fetch(`/api/public/claim/${encodeURIComponent(claimToken)}`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function createHockeyRoom(hostName?: string): Promise<CreateHockeyRoomResponse> {
  const res = await fetch('/api/versus/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostName }),
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function joinHockeyRoom(
  code: string,
  joinerName?: string
): Promise<JoinHockeyRoomResponse> {
  const res = await fetch('/api/versus/rooms/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, joinerName }),
    signal: AbortSignal.timeout(ROUND_REQUEST_TIMEOUT_MS),
  });
  return parseJsonOrThrow(res);
}

export async function fetchHockeyRoomSnapshot(
  code: string,
  token: string
): Promise<{ snapshot: HockeyRoomSnapshot }> {
  const res = await fetch(
    `/api/versus/rooms/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(4000) }
  );
  return parseJsonOrThrow(res);
}

export async function sendHockeyStrikerInput(
  code: string,
  token: string,
  x: number,
  y: number
): Promise<{ snapshot: HockeyRoomSnapshot }> {
  const res = await fetch(`/api/versus/rooms/${encodeURIComponent(code)}/input`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, x, y }),
    signal: AbortSignal.timeout(2500),
  });
  return parseJsonOrThrow(res);
}

export function leaveHockeyRoomKeepalive(code: string, token: string): void {
  void fetch(`/api/versus/rooms/${encodeURIComponent(code)}/leave`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {});
}

export async function checkTeamSession(): Promise<{
  authenticated: boolean;
  user?: TeamSessionUser | null;
}> {
  const res = await fetch('/api/team/session', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function loginTeamPin(pin: string): Promise<{
  authenticated: boolean;
  user?: TeamSessionUser | null;
}> {
  const res = await fetch('/api/team/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  return parseJsonOrThrow(res);
}

export async function logoutTeam(): Promise<void> {
  await fetch('/api/team/logout', { method: 'POST', credentials: 'include' });
}

export async function fetchTeamUsers(): Promise<TeamUsersResponse> {
  const res = await fetch('/api/team/users', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function createTeamMember(payload: {
  name: string;
  passcode: string;
  role: TeamUserRole;
}): Promise<{ user: TeamMemberRecord }> {
  const res = await fetch('/api/team/users', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function patchTeamMember(
  id: number,
  patch: {
    name?: string;
    role?: TeamUserRole;
    active?: boolean;
    passcode?: string;
  }
): Promise<{ user: TeamMemberRecord }> {
  const res = await fetch(`/api/team/users/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteTeamMember(id: number): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/team/users/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function fetchMasterAnalytics(): Promise<MasterAnalyticsResponse> {
  const res = await fetch('/api/team/master-stats', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function fetchTeamLeads(): Promise<TeamLeadsResponse> {
  const res = await fetch('/api/team/leads', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function fetchTeamActivityLog(params: {
  category?: ActivityLogCategory;
  gameId?: string;
  leadId?: number;
  volunteer?: string;
  search?: string;
  limit?: number;
}): Promise<ActivityLogResponse> {
  const qs = new URLSearchParams();
  if (params.category) qs.set('category', params.category);
  if (params.gameId) qs.set('gameId', params.gameId);
  if (params.leadId !== undefined) qs.set('leadId', String(params.leadId));
  if (params.volunteer) qs.set('volunteer', params.volunteer);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  if (params.limit !== undefined) qs.set('limit', String(params.limit));

  const query = qs.toString();
  const res = await fetch(`/api/team/activity-log${query ? `?${query}` : ''}`, {
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function patchTeamLead(
  id: number,
  patch: import('../types.ts').LeadPatchInput
): Promise<{ lead: TeamLeadRecord }> {
  const res = await fetch(`/api/team/leads/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function saveTeamEventSettings(settings: EventSettings): Promise<{
  settings: EventSettings;
  googleCalendarUrl: string;
}> {
  const res = await fetch('/api/team/settings', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return parseJsonOrThrow(res);
}

export async function fetchBoothPublicSummary(): Promise<BoothPublicSummaryResponse> {
  const res = await fetch('/api/public/booth-summary');
  return parseJsonOrThrow(res);
}

export async function fetchBoothWinnerByVoucher(
  voucherCode: string
): Promise<{ winner: BoothWinnerRecord }> {
  const res = await fetch(`/api/public/booth-winners/${encodeURIComponent(voucherCode)}`);
  return parseJsonOrThrow(res);
}

export async function submitBoothWinner(
  payload: BoothWinnerSubmissionInput
): Promise<{ winner: BoothWinnerRecord }> {
  const res = await fetch('/api/public/booth-winners', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function patchBoothWinnerPublic(
  voucherCode: string,
  patch: { tokenHandedOut?: boolean; whatsappSent?: boolean; friendOpened?: boolean }
): Promise<{ winner: BoothWinnerRecord }> {
  const res = await fetch(`/api/public/booth-winners/${encodeURIComponent(voucherCode)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function fetchTeamBoothWinners(): Promise<BoothWinnersResponse> {
  const res = await fetch('/api/team/booth-winners', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function patchTeamBoothWinner(
  id: number,
  patch: BoothWinnerPatchInput
): Promise<{ winner: BoothWinnerRecord }> {
  const res = await fetch(`/api/team/booth-winners/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function fetchCrownStatus(): Promise<CrownStatusResponse> {
  const res = await fetch('/api/public/crown-status');
  return parseJsonOrThrow(res);
}

export async function submitSoulRegistration(
  payload: SoulRegistrationInput
): Promise<{ registration: SoulRegistrationRecord; crownStatus: CrownStatusResponse }> {
  const res = await fetch('/api/public/register-soul', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

/** /register guest self sign-up from the physical invitation card. */
export async function submitGuestSignup(
  payload: GuestSignupInput
): Promise<{ guest: GuestSignupResult }> {
  const res = await fetch('/api/public/guest-signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

/** /reserve church member seat + souls/friends batch reservation. */
export async function submitMemberReservation(
  payload: MemberReserveInput
): Promise<{ reservation: MemberReserveResult; crownStatus: CrownStatusResponse }> {
  const res = await fetch('/api/public/member-reserve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

/** /reserve exact-phone autofill lookup (returns name only when full phone matches uniquely). */
export async function lookupMemberByPhone(phone: string): Promise<MemberLookupResult> {
  const res = await fetch('/api/public/member-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  return parseJsonOrThrow(res);
}

/** Records a page visit for the /admin Page Visits dashboard (fire-and-forget). */
export function recordPageVisit(path: string, visitorId: string): void {
  const body = JSON.stringify({ path, visitorId });
  fetch('/api/public/page-visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}

export async function fetchMemberDirectoryStatus(): Promise<{ status: MemberDirectoryStatus }> {
  const res = await fetch('/api/team/member-directory/status', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function importMemberDirectoryCsv(
  payload: string | { csvText?: string; xlsxBase64?: string },
  locationFilter = 'JOHOR_BAHRU'
): Promise<{ result: MemberDirectoryImportResult; status: MemberDirectoryStatus }> {
  const body =
    typeof payload === 'string'
      ? { csvText: payload, locationFilter }
      : { ...payload, locationFilter };
  const res = await fetch('/api/team/member-directory/import', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow(res);
}

export async function clearMemberDirectory(): Promise<{ status: MemberDirectoryStatus }> {
  const res = await fetch('/api/team/member-directory', {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const res = await fetch('/api/team/admin-overview', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function patchSoulRegistration(
  id: number,
  patch: SoulRegistrationPatchInput
): Promise<{ registration: SoulRegistrationRecord; crownStatus: CrownStatusResponse }> {
  const res = await fetch(`/api/team/soul-registrations/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteSoulRegistration(
  id: number,
  passcode: string
): Promise<{ deleted: true; id: number; crownStatus: CrownStatusResponse }> {
  const res = await fetch(`/api/team/soul-registrations/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseJsonOrThrow(res);
}

export async function deleteTeamLead(
  id: number,
  passcode: string
): Promise<{ deleted: true; id: number; crownStatus: CrownStatusResponse }> {
  const res = await fetch(`/api/team/leads/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseJsonOrThrow(res);
}

export async function resetVisitsAndArcadeCounts(passcode: string): Promise<{
  ok: true;
  clearedVisits: number;
  clearedGameRuns: number;
  clearedAnalyticsEvents: number;
}> {
  const res = await fetch('/api/team/reset-visits-and-arcade', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseJsonOrThrow(res);
}

export async function patchCrownSettings(
  patch: CrownSettingsPatchInput
): Promise<{ settings: EventSettings; crownStatus: CrownStatusResponse }> {
  const res = await fetch('/api/team/crown-settings', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

// --- Christmas Evangelism (/evangelism) ---

export async function fetchEvangelismSlots(): Promise<{ slots: EvangelismSlotPublic[] }> {
  const res = await fetch('/api/public/evangelism/slots', { cache: 'no-store' });
  return parseJsonOrThrow(res);
}

export async function submitEvangelismSignup(
  input: EvangelismSignupInput
): Promise<{ result: EvangelismSignupResult; slots: EvangelismSlotPublic[] }> {
  const res = await fetch('/api/public/evangelism/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function fetchEvangelismAdminOverview(): Promise<EvangelismAdminResponse> {
  const res = await fetch('/api/team/evangelism', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function createEvangelismSlot(
  input: EvangelismSlotMutationInput
): Promise<{ slot: EvangelismSlotAdmin; overview: EvangelismAdminResponse }> {
  const res = await fetch('/api/team/evangelism/slots', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function updateEvangelismSlot(
  id: number,
  patch: Partial<EvangelismSlotMutationInput>
): Promise<{ slot: EvangelismSlotAdmin; overview: EvangelismAdminResponse }> {
  const res = await fetch(`/api/team/evangelism/slots/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteEvangelismSlot(
  id: number
): Promise<{ deleted: true; overview: EvangelismAdminResponse }> {
  const res = await fetch(`/api/team/evangelism/slots/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function deleteEvangelismSignup(
  id: number
): Promise<{ deleted: true; overview: EvangelismAdminResponse }> {
  const res = await fetch(`/api/team/evangelism/signups/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

// --- Home Church Newcomer Sign-Up (/homechurchselesajaya) ---

export async function fetchHomeChurchSummary(
  slug = 'selesajaya'
): Promise<{ groupSlug: string; totalCount: number }> {
  const res = await fetch(`/api/public/home-church/${encodeURIComponent(slug)}/summary`, {
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function submitHomeChurchNewcomer(
  input: HomeChurchNewcomerInput,
  slug = 'selesajaya'
): Promise<{ result: HomeChurchSignupResult; totalCount: number }> {
  const res = await fetch(`/api/public/home-church/${encodeURIComponent(slug)}/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function fetchHomeChurchAdminOverview(
  slug = 'selesajaya'
): Promise<HomeChurchAdminResponse> {
  const res = await fetch(`/api/team/home-church/${encodeURIComponent(slug)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function deleteHomeChurchNewcomer(
  id: number
): Promise<{ deleted: true; overview: HomeChurchAdminResponse }> {
  const res = await fetch(`/api/team/home-church/newcomers/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

// --- Personal Bilingual VIP Invitation & 1-Tap RSVP (/invite/:code) ---

export async function fetchPersonalInvite(
  code: string
): Promise<{ invite: PersonalInviteRecord }> {
  const res = await fetch(`/api/public/invite/${encodeURIComponent(code)}`, {
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function submitPersonalInviteRsvp(
  code: string,
  input: { status: 'confirmed' | 'declined'; seats?: number }
): Promise<{ invite: PersonalInviteRecord }> {
  const res = await fetch(`/api/public/invite/${encodeURIComponent(code)}/rsvp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

// --- Follow-Up Team Assignment, Action Tracking & Inline Updates ---

export async function assignFollowupRecords(
  records: ReadonlyArray<{ source: 'register' | 'arcade'; recordId: number }>,
  assigneeId: number | null
): Promise<{ ok: true; updatedCount: number; assigneeName: string }> {
  const res = await fetch('/api/team/followup-assign', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ records, assigneeId }),
  });
  return parseJsonOrThrow(res);
}

export async function autoSplitUnassignedFollowup(
  guestsOnly = true
): Promise<{
  ok: true;
  assignedCount: number;
  breakdown: Array<{ name: string; added: number }>;
}> {
  const res = await fetch('/api/team/followup-auto-split', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guestsOnly }),
  });
  return parseJsonOrThrow(res);
}

export async function recordFollowupAction(input: {
  source: 'register' | 'arcade';
  recordId: number;
  actionType: 'card_wa_click' | 'wa_text_click' | 'send_reminder_click' | 'send_wishes_click';
  detail?: string;
}): Promise<{ ok: true }> {
  const res = await fetch('/api/team/followup-action', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function patchFollowupRecord(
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
  }
): Promise<{ ok: true }> {
  const res = await fetch(`/api/team/followup-record/${source}/${recordId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

// --- /come Door Check-In & Walk-In Crew Station ---

export async function fetchComeOverview(): Promise<ComeOverviewResponse> {
  const res = await fetch('/api/team/come/overview', { credentials: 'include' });
  return parseJsonOrThrow(res);
}

export async function submitComeWalkIn(
  input: ComeWalkInInput
): Promise<{ ok: true; record: ComeAttendeeRecord; created: boolean; overview: ComeOverviewResponse }> {
  const res = await fetch('/api/team/come/walkin', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function patchComeRecord(
  source: 'register' | 'arcade',
  recordId: number,
  patch: ComeRecordPatchInput
): Promise<{ ok: true; record: ComeAttendeeRecord; overview: ComeOverviewResponse }> {
  const res = await fetch(`/api/team/come/${source}/${recordId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

// --- Christmas @ Shane Home APIs ---

export async function registerOrResumeShanePlayer(input: {
  name: string;
  phone: string;
}): Promise<{ created: boolean; player: ShanePlayerProfile }> {
  const res = await fetch('/api/shane/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function fetchShanePlayer(
  playerToken: string
): Promise<{ player: ShanePlayerProfile }> {
  const res = await fetch(`/api/shane/player/${encodeURIComponent(playerToken)}`);
  return parseJsonOrThrow(res);
}

export async function startShaneGameRun(params: {
  gameId: ActiveGameId;
  playerToken: string;
}): Promise<{ runId: string }> {
  const res = await fetch('/api/shane/runs/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function finishShaneGameRun(
  runId: string,
  body: {
    playerToken: string;
    score: number;
    endReason: RoundEndReason;
  }
): Promise<RunFinishResult & { player: ShanePlayerProfile }> {
  const res = await fetch(`/api/shane/runs/${encodeURIComponent(runId)}/finish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow(res);
}

export async function fetchShanePresent(playerToken?: string): Promise<ShanePresentResponse> {
  const qs = playerToken ? `?playerToken=${encodeURIComponent(playerToken)}` : '';
  const res = await fetch(`/api/shane/present${qs}`, { cache: 'no-store' });
  return parseJsonOrThrow(res);
}

export async function fetchShaneFullLeaderboard(
  gameId: ActiveGameId,
  playerToken?: string
): Promise<FullGameLeaderboard> {
  const qs = playerToken ? `?playerToken=${encodeURIComponent(playerToken)}` : '';
  const res = await fetch(`/api/shane/leaderboard/${encodeURIComponent(gameId)}${qs}`, {
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function fetchShaneAdminOverview(): Promise<ShaneAdminOverviewResponse> {
  const res = await fetch('/api/shane/admin/overview', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonOrThrow(res);
}

export async function patchShaneAdminPlayer(
  id: number,
  patch: { name?: string; notes?: string }
): Promise<{ player: ShanePlayerProfile }> {
  const res = await fetch(`/api/shane/admin/players/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function deleteShaneAdminPlayer(id: number): Promise<{ deleted: true }> {
  const res = await fetch(`/api/shane/admin/players/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function resetShaneAdminData(
  mode: 'scores_only' | 'all'
): Promise<{ reset: true; overview: ShaneAdminOverviewResponse }> {
  const res = await fetch('/api/shane/admin/reset', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  });
  return parseJsonOrThrow(res);
}




