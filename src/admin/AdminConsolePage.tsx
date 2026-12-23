import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_CHURCH_ZONES,
  GAME_LABELS_MAP,
  GUEST_AGE_CATEGORIES,
  parseGuestCategories,
  GUEST_SIGNUP_DEFAULT_INVITER,
  MEMBER_SELF_NOTE,
  MEMBER_SOUL_NOTE,
  SG_GUEST_SIGNUP_ZONE,
  type AdminOverviewResponse,
  type AdminPersonType,
  type AdminUnifiedRecord,
  type EventSettings,
  type FollowupActionType,
  type GuestFollowupOutcome,
  type MemberDirectoryStatus,
  type SoulPersonType,
  type TeamSessionUser,
} from '../types.ts';
import {
  assignFollowupRecords,
  autoSplitUnassignedFollowup,
  clearMemberDirectory,
  deleteSoulRegistration,
  deleteTeamLead,
  fetchAdminOverview,
  fetchMemberDirectoryStatus,
  importMemberDirectoryCsv,
  logoutTeam,
  patchCrownSettings,
  patchFollowupRecord,
  patchSoulRegistration,
  patchTeamLead,
  recordFollowupAction,
  resetVisitsAndArcadeCounts,
} from '../lib/api.ts';
import { ChristmasCrownArt } from '../crown/ChristmasCrownArt.tsx';
import { AdminEvangelismPanel } from './AdminEvangelismPanel.tsx';
import { AdminHomeChurchPanel } from './AdminHomeChurchPanel.tsx';
import { AdminTransportBoard } from './AdminTransportBoard.tsx';
import { FollowupWorkerList } from './FollowupWorkerList.tsx';
import { formatPhoneWithPrefix, normalizeDialDigits } from '../lib/phoneFormat.ts';
import {
  buildChristmasWishesWaUrl,
  buildTomorrowReminderWaUrl,
  shareTomorrowReminderWithImage,
} from '../lib/followupMessages.ts';
import {
  buildBilingualFollowUpMessage,
  buildChurchMemberReminderMessage,
  buildForwardGuestCardToMemberMessage,
  type FollowUpMessageStage,
} from '../invite/kingOfGloryInvite.ts';
import { renderBilingualInviteCardBlob } from '../lib/ticketCanvas.ts';
import {
  CheckCircleIcon,
  CloseIcon,
  CrownIcon,
  DownloadIcon,
  LockIcon,
  RefreshIcon,
  SparkleIcon,
  WhatsAppIcon,
} from '../components/Icons.tsx';

interface AdminConsolePageProps {
  currentUser: TeamSessionUser | null;
  settings: EventSettings;
  onSettingsUpdated: (next: EventSettings) => void;
  onOpenPresent: () => void;
  onOpenRegister: () => void;
  onOpenTeamConsole: () => void;
  onLoggedOut: () => void;
}

type AdminTab = 'registrations' | 'transport' | 'evangelism' | 'homechurch' | 'visits' | 'settings';
type CampusFilter = 'all' | 'jb' | 'sg';
type RoleFilter =
  | 'all'
  | 'church_member'
  | 'invited_guest'
  | 'direct_no_inviter'
  | 'direct_invited'
  | 'direct_guest'
  | 'new_guests'
  | 'unassigned_newcomers'
  | 'needs_transport'
  | 'arcade_guest';
type AttendanceFilter =
  | 'all'
  | 'attended'
  | 'pending'
  | 'rsvp_confirmed'
  | 'rsvp_declined'
  | 'no_whatsapp'
  | 'not_reachable'
  | 'rsvp_unconfirmed';
type ListArrangement = 'grouped' | 'flat';

function hasDirectRegisterInviter(rec: AdminUnifiedRecord): boolean {
  if (rec.source !== 'register' || rec.personType !== 'direct_guest') return false;
  const name = (rec.memberName || '').trim();
  if (!name) return false;
  if (name === GUEST_SIGNUP_DEFAULT_INVITER) return false;
  if (name === 'Singapore Guest Self Sign-Up') return false;
  return true;
}

function isSingaporeRecord(rec: AdminUnifiedRecord): boolean {
  if (rec.campus === 'sg') return true;
  if (rec.campus === 'jb') return false;
  return (
    rec.churchZone === SG_GUEST_SIGNUP_ZONE ||
    /^SG-/i.test(rec.code || '') ||
    /^singapore\b/i.test((rec.memberName || '').trim())
  );
}

const ADMIN_SNOW = [
  { left: 5, size: 10, dur: 16, delay: -2 },
  { left: 18, size: 7, dur: 20, delay: -7 },
  { left: 33, size: 11, dur: 18, delay: -4 },
  { left: 52, size: 8, dur: 22, delay: -11 },
  { left: 69, size: 10, dur: 17, delay: -5 },
  { left: 85, size: 12, dur: 19, delay: -9 },
  { left: 95, size: 8, dur: 21, delay: -3 },
] as const;

const ADMIN_FAIRY_DROPS = [
  { left: 6, drop: 24, delay: 0.2 },
  { left: 17, drop: 36, delay: 1.0 },
  { left: 29, drop: 22, delay: 0.5 },
  { left: 41, drop: 38, delay: 1.6 },
  { left: 53, drop: 26, delay: 0.4 },
  { left: 66, drop: 36, delay: 1.3 },
  { left: 78, drop: 24, delay: 0.8 },
  { left: 90, drop: 34, delay: 1.8 },
] as const;

type DisplayTableItem =
  | { kind: 'section'; key: string; title: string; subtitle: string; tone: 'member' | 'guest' | 'direct' | 'arcade' }
  | { kind: 'inviter-header'; key: string; memberName: string; memberPhone: string; guestEntries: number; guestSeats: number }
  | { kind: 'record'; rec: AdminUnifiedRecord; isGroupedChild: boolean };

function buildDisplayItems(
  records: AdminUnifiedRecord[],
  arrangement: ListArrangement,
  campus: 'jb' | 'sg'
): DisplayTableItem[] {
  if (arrangement === 'flat') {
    return records.map((rec) => ({ kind: 'record', rec, isGroupedChild: false }));
  }

  const churchMembers = records.filter((r) => r.personType === 'church_member');
  const invitedGuests = records.filter((r) => r.personType === 'invited_guest');
  const directGuests = records.filter((r) => r.personType === 'direct_guest');
  const arcadeGuests = records.filter((r) => r.personType === 'arcade_guest');

  const guestsByInviterKey = new Map<string, AdminUnifiedRecord[]>();
  for (const g of invitedGuests) {
    const k = getMemberGroupKey(g);
    const list = guestsByInviterKey.get(k) ?? [];
    list.push(g);
    guestsByInviterKey.set(k, list);
  }

  const items: DisplayTableItem[] = [];
  const consumedInviterKeys = new Set<string>();

  if (churchMembers.length > 0 || invitedGuests.length > 0) {
    const cmSeats = churchMembers.reduce((s, r) => s + r.memberCount, 0);
    const igSeats = invitedGuests.reduce((s, r) => s + r.memberCount, 0);
    items.push({
      kind: 'section',
      key: `${campus}-sec-members-and-invited`,
      title: '⛪ Church Members & the People They Are Bringing (/reserve)',
      subtitle: `${churchMembers.length} church member entries (${cmSeats} seats) · ${invitedGuests.length} invited guests (${igSeats} seats)`,
      tone: 'member',
    });

    for (const cm of churchMembers) {
      items.push({ kind: 'record', rec: cm, isGroupedChild: false });
      const key = getMemberGroupKey(cm);
      if (key && !consumedInviterKeys.has(key)) {
        consumedInviterKeys.add(key);
        const attachedGuests = guestsByInviterKey.get(key) ?? [];
        for (const g of attachedGuests) {
          items.push({ kind: 'record', rec: g, isGroupedChild: true });
        }
      }
    }

    for (const [key, list] of guestsByInviterKey.entries()) {
      if (consumedInviterKeys.has(key)) continue;
      consumedInviterKeys.add(key);
      const first = list[0];
      const seats = list.reduce((s, r) => s + r.memberCount, 0);
      items.push({
        kind: 'inviter-header',
        key: `${campus}-inviter-${key}`,
        memberName: first.memberName,
        memberPhone: first.memberPhone,
        guestEntries: list.length,
        guestSeats: seats,
      });
      for (const g of list) {
        items.push({ kind: 'record', rec: g, isGroupedChild: true });
      }
    }
  }

  if (directGuests.length > 0) {
    const directNoInviter = directGuests.filter((r) => !hasDirectRegisterInviter(r));
    const directWithInviter = directGuests.filter((r) => hasDirectRegisterInviter(r));

    if (directNoInviter.length > 0) {
      const noInvSeats = directNoInviter.reduce((s, r) => s + r.memberCount, 0);
      items.push({
        kind: 'section',
        key: `${campus}-sec-direct-no-inviter`,
        title:
          campus === 'sg'
            ? '🎯 Singapore Direct Guests — No Invited By (/sgregister)'
            : '🎯 Direct Guests — No Invited By (/register)',
        subtitle:
          campus === 'sg'
            ? `${directNoInviter.length} registrations (${noInvSeats} seats)`
            : `${directNoInviter.length} registrations (${noInvSeats} seats) — follow-up team calls these`,
        tone: 'direct',
      });
      for (const dg of directNoInviter) {
        items.push({ kind: 'record', rec: dg, isGroupedChild: false });
      }
    }

    if (directWithInviter.length > 0) {
      const withInvSeats = directWithInviter.reduce((s, r) => s + r.memberCount, 0);
      items.push({
        kind: 'section',
        key: `${campus}-sec-direct-invited`,
        title:
          campus === 'sg'
            ? '🤝 Invited by - /sgregister'
            : '🤝 Invited by - /register',
        subtitle: `${directWithInviter.length} registrations (${withInvSeats} seats) — already have an inviter, follow-up team ignores this list`,
        tone: 'guest',
      });
      for (const dg of directWithInviter) {
        items.push({ kind: 'record', rec: dg, isGroupedChild: false });
      }
    }
  }

  if (arcadeGuests.length > 0) {
    items.push({
      kind: 'section',
      key: `${campus}-sec-arcade-guests`,
      title:
        campus === 'sg'
          ? '🕹️ Singapore Arcade Game Guests (/sggame)'
          : '🕹️ Street Arcade Game Guests (/)',
      subtitle: `${arcadeGuests.length} guests from QR Street Arcade (church members who played are merged above)`,
      tone: 'arcade',
    });
    for (const ag of arcadeGuests) {
      items.push({ kind: 'record', rec: ag, isGroupedChild: false });
    }
  }

  return items;
}

function getMemberGroupKey(rec: AdminUnifiedRecord): string {
  if (rec.personType === 'church_member') {
    return (
      rec.soulNormalizedPhone ||
      rec.memberNormalizedPhone ||
      rec.soulName.trim().toLowerCase()
    );
  }
  return rec.memberNormalizedPhone || rec.memberName.trim().toLowerCase();
}

function getRoleBadgeMeta(
  personType: AdminPersonType,
  campus?: 'jb' | 'sg'
): { label: string; className: string } {
  switch (personType) {
    case 'church_member':
      return { label: '⛪ Church Member', className: 'admin-role-badge admin-role-badge--member' };
    case 'invited_guest':
      return { label: '✨ Invited Guest', className: 'admin-role-badge admin-role-badge--invited' };
    case 'direct_guest':
      return {
        label: campus === 'sg' ? '🎟️ New Guest (/sgregister)' : '🎟️ New Guest (/register)',
        className: 'admin-role-badge admin-role-badge--direct',
      };
    case 'arcade_guest':
      return { label: '🕹️ Arcade Guest', className: 'admin-role-badge admin-role-badge--arcade' };
  }
}

function formatShortTime(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-MY', {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatRelativeActive(iso: string): string {
  if (!iso) return 'Not active yet';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatFollowupActionLabel(type: FollowupActionType, detail: string): string {
  switch (type) {
    case 'card_wa_click':
      return `🎟️ Clicked Card + WA${detail ? ` (${detail})` : ''}`;
    case 'wa_text_click':
      return `💬 Clicked WA Text${detail ? ` (${detail})` : ''}`;
    case 'send_reminder_click':
      return '🔔 Sent Reminder';
    case 'send_wishes_click':
      return '🎄 Sent Christmas Wishes';
    case 'outcome_changed': {
      const map: Record<string, string> = {
        will_come: '✅ Marked Will Be Coming',
        sent_no_reply: '📲 Marked Messaged / No Reply',
        needs_transport: '🚐 Marked Needs Transport',
        no_whatsapp: '📵 Marked No WhatsApp',
        not_reachable: '📴 Marked Not Reachable',
        declined: '❌ Marked Can’t Make It',
        pending: '⏳ Reset to Pending',
      };
      return map[detail] || `Updated status → ${detail}`;
    }
    case 'note_saved':
      return `📝 Note: “${detail}”`;
    case 'transport_updated':
      return `🚐 Transport: ${detail}`;
    case 'seats_updated':
      return `🎟️ Seats: ${detail}`;
    case 'assigned':
      return `👤 ${detail || 'Updated assignment'}`;
    default:
      return detail || 'Updated record';
  }
}

export function AdminConsolePage({
  currentUser,
  settings,
  onSettingsUpdated,
  onOpenPresent,
  onOpenRegister,
  onOpenTeamConsole,
  onLoggedOut,
}: AdminConsolePageProps) {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Crown Target & Zones Settings State
  const [targetInput, setTargetInput] = useState<number>(
    settings.crownTargetSouls ?? 500
  );
  const [countArcadeInput, setCountArcadeInput] = useState<boolean>(
    settings.crownCountArcadeLeads !== false
  );
  const [zonesText, setZonesText] = useState<string>(() =>
    (settings.churchZones && settings.churchZones.length > 0
      ? settings.churchZones
      : [...DEFAULT_CHURCH_ZONES]
    ).join('\n')
  );
  const [showZonesEditor, setShowZonesEditor] = useState(false);
  const [savingCrown, setSavingCrown] = useState(false);
  const [crownSaveMsg, setCrownSaveMsg] = useState('');

  // Workspace tab & Filters
  const [activeTab, setActiveTab] = useState<AdminTab>('registrations');
  const [campusFilter, setCampusFilter] = useState<CampusFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [arrangement, setArrangement] = useState<ListArrangement>('grouped');
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter>('all');
  const [followUpStage, setFollowUpStage] = useState<FollowUpMessageStage>('invite');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL'); // 'ALL' | 'UNASSIGNED' | String(memberId)
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [showActivityFeed, setShowActivityFeed] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Row mutation, role switch, notes, transport tag & password-protected delete modal state
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [editingNoteUid, setEditingNoteUid] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [editingTransportUid, setEditingTransportUid] = useState<string | null>(null);
  const [transportPickupDraft, setTransportPickupDraft] = useState<string>('');
  const [editingInviterUid, setEditingInviterUid] = useState<string | null>(null);
  const [inviterDraft, setInviterDraft] = useState<string>('');
  const [actionToast, setActionToast] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUnifiedRecord | null>(null);
  const [deletePassword, setDeletePassword] = useState<string>('');
  const [deleteError, setDeleteError] = useState<string>('');
  const [deleteBusy, setDeleteBusy] = useState<boolean>(false);
  const deleteInputRef = useRef<HTMLInputElement | null>(null);

  // Pre-launch Reset Visits & Arcade Counts modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState('');
  const resetInputRef = useRef<HTMLInputElement | null>(null);

  // Private Past JB Member Autofill Directory (hidden by default to keep /admin tidy)
  const isAdminUser = currentUser?.role === 'admin';
  const isSgAdmin = currentUser?.role === 'sg_admin';
  const isFollowupUser = currentUser?.role === 'followup';
  const canSeeSingapore = isAdminUser || isSgAdmin;
  const isTransportCoordinator =
    isFollowupUser &&
    ['roshan', 'jesse', 'ak'].includes((currentUser?.name || '').trim().toLowerCase());
  const [roshanTab, setRoshanTab] = useState<'transport' | 'followup'>('followup');
  const effectiveTab: AdminTab = isSgAdmin
    ? 'registrations'
    : isTransportCoordinator
      ? roshanTab === 'transport'
        ? 'transport'
        : 'registrations'
      : isFollowupUser
        ? 'registrations'
        : activeTab;
  const effectiveCampusFilter: CampusFilter = isSgAdmin
    ? 'sg'
    : !canSeeSingapore
      ? 'jb'
      : campusFilter;
  const [showAutofillPanel, setShowAutofillPanel] = useState(false);
  const [showDeletedBackups, setShowDeletedBackups] = useState(false);
  const [dirStatus, setDirStatus] = useState<MemberDirectoryStatus | null>(null);
  const [showDirImport, setShowDirImport] = useState(false);
  const [dirCsvDraft, setDirCsvDraft] = useState('');
  const [dirXlsxBase64, setDirXlsxBase64] = useState('');
  const [dirFileName, setDirFileName] = useState('');
  const [dirBusy, setDirBusy] = useState(false);
  const [dirFeedback, setDirFeedback] = useState('');
  const [confirmClearDir, setConfirmClearDir] = useState(false);

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const res = await fetchAdminOverview();
      setData(res);
      setTargetInput(res.crownStatus.targetSouls);
      setCountArcadeInput(res.crownStatus.countArcadeLeads);
      if (res.crownStatus.churchZones.length > 0) {
        setZonesText(res.crownStatus.churchZones.join('\n'));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load unified admin registrations.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!isAdminUser) return;
    fetchMemberDirectoryStatus()
      .then((res) => setDirStatus(res.status))
      .catch(() => {});
  }, [isAdminUser]);

  const handleDirCsvFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        setDirXlsxBase64(btoa(binary));
        setDirCsvDraft('');
        setDirFileName(file.name);
        setDirFeedback(
          `Loaded Excel file "${file.name}" (${Math.round(file.size / 1024)} KB). Missing +60 prefixes will be added automatically — click "Import JB Contacts" to save.`
        );
      } else {
        const text = await file.text();
        setDirCsvDraft(text);
        setDirXlsxBase64('');
        setDirFileName(file.name);
        setDirFeedback(
          `Loaded CSV "${file.name}" (${text.split(/\r?\n/).filter(Boolean).length} lines). Click "Import JB Contacts" to save.`
        );
      }
    } catch {
      setDirFeedback('Could not read that file. Please select a .xlsx or .csv file.');
    }
  };

  const handleImportMemberDirectory = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if ((!dirCsvDraft.trim() && !dirXlsxBase64) || dirBusy) return;
    setDirBusy(true);
    setDirFeedback('');
    setConfirmClearDir(false);
    try {
      const payload = dirXlsxBase64 ? { xlsxBase64: dirXlsxBase64 } : { csvText: dirCsvDraft };
      const { result, status } = await importMemberDirectoryCsv(payload, 'JOHOR_BAHRU');
      setDirStatus(status);
      setDirCsvDraft('');
      setDirXlsxBase64('');
      setDirFileName('');
      setShowDirImport(false);
      setDirFeedback(
        `Saved ${result.importedContacts} unique Johor Bahru contacts for /reserve autofill (` +
          `${result.locationFilteredOut} other-branch rows skipped, ${result.duplicatesRemoved} duplicates removed, missing +60 added automatically).`
      );
    } catch (err) {
      setDirFeedback(err instanceof Error ? err.message : 'Failed to import past member file.');
    } finally {
      setDirBusy(false);
    }
  };

  const handleClearMemberDirectory = async () => {
    if (!confirmClearDir) {
      setConfirmClearDir(true);
      return;
    }
    setDirBusy(true);
    setDirFeedback('');
    try {
      const { status } = await clearMemberDirectory();
      setDirStatus(status);
      setConfirmClearDir(false);
      setDirFeedback('Past member autofill directory has been permanently wiped from the database.');
    } catch (err) {
      setDirFeedback(err instanceof Error ? err.message : 'Failed to clear directory.');
    } finally {
      setDirBusy(false);
    }
  };

  const handleSaveCrownTarget = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingCrown(true);
    setCrownSaveMsg('');
    try {
      const parsedZones = zonesText
        .split(/\r?\n/)
        .map((z) => z.trim())
        .filter(Boolean);
      const res = await patchCrownSettings({
        crownTargetSouls: Math.max(1, Math.round(Number(targetInput) || 500)),
        crownCountArcadeLeads: countArcadeInput,
        churchZones: parsedZones.length > 0 ? parsedZones : [...DEFAULT_CHURCH_ZONES],
      });
      onSettingsUpdated(res.settings);
      setCrownSaveMsg(
        `Saved! Final Full Crown is now set to ${res.crownStatus.targetSouls.toLocaleString()} souls (${res.crownStatus.fillPercentage}% full).`
      );
      await loadOverview();
    } catch (err) {
      setCrownSaveMsg(
        err instanceof Error ? err.message : 'Failed to update Crown target.'
      );
    } finally {
      setSavingCrown(false);
    }
  };

  const handleToggleAttended = async (rec: AdminUnifiedRecord) => {
    setBusyUid(rec.uid);
    const nextAttended = !rec.attended;
    try {
      if (rec.source === 'register') {
        await patchSoulRegistration(rec.recordId, { attended: nextAttended });
      } else {
        await patchTeamLead(rec.recordId, {
          attended: nextAttended,
          followUpStatus: nextAttended ? 'confirmed' : undefined,
        });
      }
      await loadOverview();
    } catch {
      // Ignore transient error
    } finally {
      setBusyUid(null);
    }
  };

  const handleTrackWhatsappClick = async (
    rec: AdminUnifiedRecord,
    actionType: 'card_wa_click' | 'wa_text_click' | 'send_reminder_click' | 'send_wishes_click',
    detail?: string
  ) => {
    try {
      await recordFollowupAction({
        source: rec.source,
        recordId: rec.recordId,
        actionType,
        detail: detail || followUpStage,
      });
      await loadOverview();
    } catch {
      // Ignore transient network hiccup so WhatsApp still opens smoothly
    }
  };

  const handleSaveNoteText = async (rec: AdminUnifiedRecord, nextText: string) => {
    setBusyUid(rec.uid);
    setError('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, { notes: nextText });
      setEditingNoteUid(null);
      await loadOverview();
      setActionToast(`📝 Saved follow-up note for ${rec.soulName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note right now.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveNote = async (rec: AdminUnifiedRecord) => {
    await handleSaveNoteText(rec, noteDraft);
  };

  const handleUpdateOutcome = async (
    rec: AdminUnifiedRecord,
    nextOutcome: GuestFollowupOutcome
  ) => {
    setBusyUid(rec.uid);
    setError('');
    setActionToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        followupOutcome: nextOutcome,
      });
      await loadOverview();
      const labelMap: Record<GuestFollowupOutcome, string> = {
        pending: 'Pending',
        sent_no_reply: 'Messaged / No Reply',
        will_come: '✅ Will Be Coming',
        needs_transport: '🚐 Needs Transport',
        no_whatsapp: '📵 No WhatsApp',
        not_reachable: '📴 Not Reachable',
        declined: '❌ Can’t Make It',
      };
      setActionToast(`Updated ${rec.soulName} → ${labelMap[nextOutcome]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update follow-up status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleUpdateSeats = async (rec: AdminUnifiedRecord, nextSeats: number) => {
    const clamped = Math.min(50, Math.max(1, Math.round(nextSeats)));
    if (clamped === rec.memberCount) return;
    setBusyUid(rec.uid);
    setError('');
    setActionToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        seats: clamped,
      });
      await loadOverview();
      setActionToast(
        `🎟️ Updated ${rec.soulName} to ${clamped} ${clamped === 1 ? 'seat' : 'seats'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update seat count.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveInviter = async (rec: AdminUnifiedRecord, nextInviter: string) => {
    setBusyUid(rec.uid);
    setError('');
    setActionToast('');
    try {
      const cleaned = nextInviter.trim();
      await patchFollowupRecord(rec.source, rec.recordId, {
        invitedBy: cleaned,
      });
      await loadOverview();
      setEditingInviterUid(null);
      setInviterDraft('');
      setActionToast(
        cleaned
          ? `🤝 Saved Invited by "${cleaned}" for ${rec.soulName} (moved to Invited by - /register).`
          : `Cleared Invited by for ${rec.soulName} (moved to No Invited By).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Invited by name.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleAssignSingle = async (rec: AdminUnifiedRecord, assigneeId: number | null) => {
    setBusyUid(rec.uid);
    setError('');
    setActionToast('');
    try {
      const res = await assignFollowupRecords(
        [{ source: rec.source, recordId: rec.recordId }],
        assigneeId
      );
      await loadOverview();
      setActionToast(
        res.assigneeName
          ? `👤 Assigned ${rec.soulName} to ${res.assigneeName}.`
          : `Unassigned ${rec.soulName}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign guest.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleBulkAssign = async (assigneeId: number | null) => {
    if (selectedUids.length === 0 || assignBusy) return;
    const allRecs = data?.records ?? [];
    const targets = selectedUids
      .map((uid) => allRecs.find((r) => r.uid === uid))
      .filter((r): r is AdminUnifiedRecord => Boolean(r))
      .map((r) => ({ source: r.source, recordId: r.recordId }));
    if (targets.length === 0) return;

    setAssignBusy(true);
    setError('');
    setActionToast('');
    try {
      const res = await assignFollowupRecords(targets, assigneeId);
      setSelectedUids([]);
      await loadOverview();
      setActionToast(
        res.assigneeName
          ? `👥 Assigned ${res.updatedCount} selected ${res.updatedCount === 1 ? 'guest' : 'guests'} to ${res.assigneeName}.`
          : `Cleared assignment on ${res.updatedCount} selected ${res.updatedCount === 1 ? 'guest' : 'guests'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to bulk assign selected guests.');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleAutoSplitUnassigned = async () => {
    if (assignBusy) return;
    const unassignedCount = data?.followupMonitor?.unassignedJbGuestsCount ?? 0;
    if (unassignedCount === 0) {
      setActionToast('All JB guests are already assigned!');
      return;
    }
    const ok = window.confirm(
      `Split ${unassignedCount} unassigned Johor Bahru ${unassignedCount === 1 ? 'guest' : 'guests'} evenly across your active Follow-Up Team (Roshan, Paulina, Jesse)?`
    );
    if (!ok) return;

    setAssignBusy(true);
    setError('');
    setActionToast('');
    try {
      const res = await autoSplitUnassignedFollowup(true);
      await loadOverview();
      const summary = res.breakdown
        .filter((b) => b.added > 0)
        .map((b) => `${b.name} +${b.added}`)
        .join(' · ');
      setActionToast(
        res.assignedCount > 0
          ? `⚖️ Auto-split ${res.assignedCount} unassigned guests (${summary}).`
          : 'No unassigned JB guests found to split.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to auto-split unassigned guests.');
    } finally {
      setAssignBusy(false);
    }
  };

  const toggleSelectUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSaveTransport = async (
    rec: AdminUnifiedRecord,
    nextNeedsTransport: boolean,
    nextPickupArea: string
  ) => {
    setBusyUid(rec.uid);
    setActionToast('');
    setError('');
    const trimmedPickup = nextNeedsTransport ? nextPickupArea.trim() : '';
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        needsTransport: nextNeedsTransport,
        pickupArea: trimmedPickup,
      });
      setEditingTransportUid(null);
      await loadOverview();
      setActionToast(
        nextNeedsTransport
          ? `🚐 Tagged ${rec.soulName} as Needs Transport${trimmedPickup ? ` (${trimmedPickup})` : ''}.`
          : `Removed transport tag from ${rec.soulName}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update transport tag right now.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleSwitchPersonType = async (rec: AdminUnifiedRecord, nextType: SoulPersonType) => {
    setBusyUid(rec.uid);
    setActionToast('');
    setError('');
    try {
      if (rec.source === 'arcade') {
        const markAsMember = nextType === 'church_member';
        await patchTeamLead(rec.recordId, { isChurchMember: markAsMember });
        await loadOverview();
        setActionToast(
          markAsMember
            ? `⛪ Marked "${rec.soulName}" (Arcade) as Church Member.`
            : `🕹️ Switched "${rec.soulName}" back to Arcade Guest.`
        );
      } else {
        await patchSoulRegistration(rec.recordId, { personType: nextType });
        await loadOverview();
        setActionToast(
          nextType === 'church_member'
            ? `⛪ Moved "${rec.soulName}" to Church Members.`
            : `🎟️ Moved "${rec.soulName}" to New Guests.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update person type.');
    } finally {
      setBusyUid(null);
    }
  };

  const openDeleteModal = (rec: AdminUnifiedRecord) => {
    setDeleteTarget(rec);
    setDeletePassword('');
    setDeleteError('');
    window.setTimeout(() => deleteInputRef.current?.focus(), 40);
  };

  const closeDeleteModal = () => {
    if (deleteBusy) return;
    setDeleteTarget(null);
    setDeletePassword('');
    setDeleteError('');
  };

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteBusy) {
        setDeleteTarget(null);
        setDeletePassword('');
        setDeleteError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, deleteBusy]);

  const handleConfirmDelete = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!deleteTarget || deleteBusy) return;
    const code = deletePassword.trim();
    if (!code) {
      setDeleteError('Please enter your admin password / PIN.');
      deleteInputRef.current?.focus();
      return;
    }

    setDeleteBusy(true);
    setDeleteError('');
    try {
      if (deleteTarget.source === 'register') {
        await deleteSoulRegistration(deleteTarget.recordId, code);
      } else {
        await deleteTeamLead(deleteTarget.recordId, code);
      }
      const deletedName = deleteTarget.soulName;
      setDeleteTarget(null);
      setDeletePassword('');
      await loadOverview();
      setActionToast(`Deleted "${deletedName}" from live list (saved in Deleted Records Backup).`);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Incorrect admin password / PIN. Entry was not deleted.'
      );
      deleteInputRef.current?.select();
    } finally {
      setDeleteBusy(false);
    }
  };

  const openResetModal = () => {
    setShowResetModal(true);
    setResetPassword('');
    setResetError('');
    window.setTimeout(() => resetInputRef.current?.focus(), 40);
  };

  const closeResetModal = () => {
    if (resetBusy) return;
    setShowResetModal(false);
    setResetPassword('');
    setResetError('');
  };

  useEffect(() => {
    if (!showResetModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !resetBusy) {
        setShowResetModal(false);
        setResetPassword('');
        setResetError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showResetModal, resetBusy]);

  const handleConfirmResetMetrics = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (resetBusy) return;
    const code = resetPassword.trim();
    if (!code) {
      setResetError('Please enter your admin password / PIN.');
      resetInputRef.current?.focus();
      return;
    }

    setResetBusy(true);
    setResetError('');
    try {
      const res = await resetVisitsAndArcadeCounts(code);
      setShowResetModal(false);
      setResetPassword('');
      await loadOverview();
      setResetFeedback(
        `Reset complete! Cleared ${res.clearedVisits} page visits, ${res.clearedGameRuns} arcade game plays, and ${res.clearedAnalyticsEvents} analytics events. All registrations were preserved.`
      );
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Incorrect admin password / PIN. Nothing was reset.'
      );
      resetInputRef.current?.select();
    } finally {
      setResetBusy(false);
    }
  };

  const availableZones = useMemo(() => {
    const set = new Set<string>();
    for (const r of data?.records ?? []) {
      if (r.churchZone) set.add(r.churchZone);
    }
    return Array.from(set).sort();
  }, [data?.records]);

  /** Map from Church Member key → how many invited friends & seats they are bringing + their names. */
  const { memberGuestTotals, memberInvitedGuestsMap } = useMemo(() => {
    const totals = new Map<string, { guestEntries: number; guestSeats: number }>();
    const listMap = new Map<string, Array<{ name: string; seats: number; code: string }>>();
    for (const r of data?.records ?? []) {
      if (r.personType !== 'invited_guest') continue;
      const key = getMemberGroupKey(r);
      if (!key) continue;
      const cur = totals.get(key) ?? { guestEntries: 0, guestSeats: 0 };
      cur.guestEntries += 1;
      cur.guestSeats += r.memberCount;
      totals.set(key, cur);

      const list = listMap.get(key) ?? [];
      list.push({ name: r.soulName, seats: r.memberCount, code: r.code });
      listMap.set(key, list);
    }
    return { memberGuestTotals: totals, memberInvitedGuestsMap: listMap };
  }, [data?.records]);

  const campusRecords = useMemo(() => {
    const records = data?.records ?? [];
    if (effectiveCampusFilter === 'sg') return records.filter((r) => isSingaporeRecord(r));
    if (effectiveCampusFilter === 'jb') return records.filter((r) => !isSingaporeRecord(r));
    return records;
  }, [data?.records, effectiveCampusFilter]);

  const campusCounts = useMemo(() => {
    const records = data?.records ?? [];
    let sgRecs = 0;
    let sgPax = 0;
    let jbRecs = 0;
    let jbPax = 0;
    // Follow-Up Stage Expected Coming Headcount for Johor Bahru
    // Includes: ALL Church Members + /reserve Invited Guests (unless declined)
    //           + ALL /register (including Invited by) & Arcade guests ONLY once marked Will Be Coming
    let jbExpectedComing = 0;
    let jbMembersComing = 0;
    let jbInvitedComing = 0;
    let jbStreetConfirmed = 0;
    let jbPendingSeats = 0;
    let jbDeclinedSeats = 0;
    let jbDeclinedCount = 0;

    for (const r of records) {
      if (isSingaporeRecord(r)) {
        sgRecs += 1;
        sgPax += r.memberCount;
      } else {
        jbRecs += 1;
        jbPax += r.memberCount;
        const isDeclined = r.followupOutcome === 'declined' || r.rsvpStatus === 'declined';
        const isConfirmed = r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed';

        if (isDeclined) {
          jbDeclinedSeats += r.memberCount;
          jbDeclinedCount += 1;
        } else if (r.personType === 'church_member') {
          jbMembersComing += r.memberCount;
          jbExpectedComing += r.memberCount;
        } else if (r.personType === 'invited_guest') {
          jbInvitedComing += r.memberCount;
          jbExpectedComing += r.memberCount;
        } else if (isConfirmed) {
          jbStreetConfirmed += r.memberCount;
          jbExpectedComing += r.memberCount;
        } else {
          jbPendingSeats += r.memberCount;
        }
      }
    }
    return {
      allRecs: records.length,
      allPax: sgPax + jbPax,
      jbRecs,
      jbPax,
      sgRecs,
      sgPax,
      jbExpectedComing,
      jbMembersComing,
      jbInvitedComing,
      jbStreetConfirmed,
      jbPendingSeats,
      jbDeclinedSeats,
      jbDeclinedCount,
    };
  }, [data?.records]);

  const roleCounts = useMemo(() => {
    let churchMembers = 0;
    let churchMemberPax = 0;
    let invited = 0;
    let invitedPax = 0;
    let direct = 0;
    let directPax = 0;
    let directNoInviter = 0;
    let directNoInviterPax = 0;
    let directInvited = 0;
    let directInvitedPax = 0;
    let arcade = 0;
    let arcadePax = 0;
    let transport = 0;
    let transportPax = 0;
    let unassignedNewcomers = 0;
    let unassignedNewcomersPax = 0;
    let allPax = 0;

    for (const r of campusRecords) {
      allPax += r.memberCount;
      if (r.personType === 'church_member') {
        churchMembers += 1;
        churchMemberPax += r.memberCount;
      } else if (r.personType === 'invited_guest') {
        invited += 1;
        invitedPax += r.memberCount;
      } else if (r.personType === 'direct_guest') {
        direct += 1;
        directPax += r.memberCount;
        if (hasDirectRegisterInviter(r)) {
          directInvited += 1;
          directInvitedPax += r.memberCount;
        } else {
          directNoInviter += 1;
          directNoInviterPax += r.memberCount;
        }
      } else {
        arcade += 1;
        arcadePax += r.memberCount;
      }
      if (r.needsTransport) {
        transport += 1;
        transportPax += r.memberCount;
      }
      const isMemberTagged = parseGuestCategories(r.guestCategory).includes('church_member_tag');
      if (r.personType !== 'church_member' && !isMemberTagged && !r.assignedToMemberId) {
        unassignedNewcomers += 1;
        unassignedNewcomersPax += r.memberCount;
      }
    }

    return {
      all: campusRecords.length,
      allPax,
      churchMembers,
      churchMemberPax,
      invited,
      invitedPax,
      direct,
      directPax,
      directNoInviter,
      directNoInviterPax,
      directInvited,
      directInvitedPax,
      newGuests: invited + direct + arcade,
      newGuestsPax: invitedPax + directPax + arcadePax,
      unassignedNewcomers,
      unassignedNewcomersPax,
      arcade,
      transport,
      transportPax,
    };
  }, [campusRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return campusRecords.filter((r) => {
      if (roleFilter === 'church_member' && r.personType !== 'church_member') return false;
      if (roleFilter === 'invited_guest' && r.personType !== 'invited_guest') return false;
      if (roleFilter === 'direct_guest' && r.personType !== 'direct_guest') return false;
      if (
        roleFilter === 'direct_no_inviter' &&
        (r.personType !== 'direct_guest' || hasDirectRegisterInviter(r))
      ) {
        return false;
      }
      if (roleFilter === 'direct_invited' && !hasDirectRegisterInviter(r)) return false;
      if (roleFilter === 'arcade_guest' && r.personType !== 'arcade_guest') return false;
      if (roleFilter === 'new_guests' && r.personType === 'church_member') return false;
      if (
        roleFilter === 'unassigned_newcomers' &&
        (r.personType === 'church_member' ||
          parseGuestCategories(r.guestCategory).includes('church_member_tag') ||
          Boolean(r.assignedToMemberId))
      ) {
        return false;
      }
      if (roleFilter === 'needs_transport' && !r.needsTransport) return false;

      if (attendanceFilter === 'attended' && !r.attended) return false;
      if (attendanceFilter === 'pending' && r.attended) return false;
      if (
        attendanceFilter === 'rsvp_confirmed' &&
        r.rsvpStatus !== 'confirmed' &&
        r.followupOutcome !== 'will_come'
      ) {
        return false;
      }
      if (
        attendanceFilter === 'rsvp_declined' &&
        r.rsvpStatus !== 'declined' &&
        r.followupOutcome !== 'declined'
      ) {
        return false;
      }
      if (attendanceFilter === 'no_whatsapp' && r.followupOutcome !== 'no_whatsapp') {
        return false;
      }
      if (attendanceFilter === 'not_reachable' && r.followupOutcome !== 'not_reachable') {
        return false;
      }
      if (
        attendanceFilter === 'rsvp_unconfirmed' &&
        (r.rsvpStatus === 'confirmed' ||
          r.followupOutcome === 'will_come' ||
          r.rsvpStatus === 'declined' ||
          r.followupOutcome === 'declined')
      ) {
        return false;
      }
      if (zoneFilter !== 'ALL' && r.churchZone !== zoneFilter) return false;

      if (isAdminUser && assigneeFilter !== 'ALL') {
        if (assigneeFilter === 'UNASSIGNED') {
          if (r.assignedToMemberId) return false;
        } else if (String(r.assignedToMemberId ?? '') !== assigneeFilter) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          r.soulName,
          r.soulPhone,
          r.soulNormalizedPhone,
          r.memberName,
          r.memberPhone,
          r.churchZone,
          r.address,
          r.code,
          r.notes,
          r.assignedToName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [campusRecords, roleFilter, attendanceFilter, zoneFilter, assigneeFilter, isAdminUser, searchQuery]);

  const jbPanelRef = useRef<HTMLElement | null>(null);
  const sgPanelRef = useRef<HTMLElement | null>(null);

  const jbFilteredRecords = useMemo(
    () => filteredRecords.filter((r) => !isSingaporeRecord(r)),
    [filteredRecords]
  );
  const sgFilteredRecords = useMemo(
    () => filteredRecords.filter((r) => isSingaporeRecord(r)),
    [filteredRecords]
  );

  const jbDisplayItems = useMemo<DisplayTableItem[]>(
    () => buildDisplayItems(jbFilteredRecords, arrangement, 'jb'),
    [jbFilteredRecords, arrangement]
  );
  const sgDisplayItems = useMemo<DisplayTableItem[]>(
    () => buildDisplayItems(sgFilteredRecords, arrangement, 'sg'),
    [sgFilteredRecords, arrangement]
  );

  const jbFilteredSeats = useMemo(
    () => jbFilteredRecords.reduce((s, r) => s + r.memberCount, 0),
    [jbFilteredRecords]
  );

  const vcfExportMeta = useMemo(() => {
    const countUniquePhones = (list: ReadonlyArray<AdminUnifiedRecord>) => {
      const seen = new Set<string>();
      for (const r of list) {
        const digits = (r.soulNormalizedPhone || r.soulPhone || '').replace(/\D/g, '');
        if (digits.length >= 7) seen.add(digits);
      }
      return seen.size;
    };

    const buildUrl = (opts: {
      campus: 'all' | 'jb' | 'sg';
      role: RoleFilter;
      attendance?: AttendanceFilter;
      zone?: string;
      assignee?: string;
      q?: string;
    }) => {
      const params = new URLSearchParams();
      if (opts.campus !== 'all') params.set('campus', opts.campus);
      if (opts.role !== 'all') params.set('role', opts.role);
      if (opts.attendance && opts.attendance !== 'all') params.set('attendance', opts.attendance);
      if (opts.zone && opts.zone !== 'ALL') params.set('zone', opts.zone);
      if (opts.assignee && opts.assignee !== 'ALL') params.set('assignee', opts.assignee);
      if (opts.q && opts.q.trim()) params.set('q', opts.q.trim());
      const qs = params.toString();
      return qs ? `/api/team/admin-export.vcf?${qs}` : '/api/team/admin-export.vcf';
    };

    const allCampus = isSgAdmin ? 'sg' : effectiveCampusFilter;
    const isFiltered =
      roleFilter !== 'all' ||
      attendanceFilter !== 'all' ||
      zoneFilter !== 'ALL' ||
      (isAdminUser && assigneeFilter !== 'ALL') ||
      searchQuery.trim().length > 0;

    return {
      isFiltered,
      allCount: countUniquePhones(campusRecords),
      guestsOnlyCount: countUniquePhones(
        campusRecords.filter((r) => r.personType !== 'church_member')
      ),
      filteredCount: countUniquePhones(filteredRecords),
      allUrl: buildUrl({ campus: allCampus, role: 'all' }),
      guestsOnlyUrl: buildUrl({ campus: allCampus, role: 'new_guests' }),
      filteredUrl: buildUrl({
        campus: allCampus,
        role: roleFilter,
        attendance: attendanceFilter,
        zone: zoneFilter,
        assignee: isAdminUser ? assigneeFilter : 'ALL',
        q: searchQuery,
      }),
    };
  }, [
    campusRecords,
    filteredRecords,
    isSgAdmin,
    isAdminUser,
    effectiveCampusFilter,
    roleFilter,
    attendanceFilter,
    zoneFilter,
    assigneeFilter,
    searchQuery,
  ]);

  const [vcfExportBusy, setVcfExportBusy] = useState(false);

  const handleVcfExport = async (url: string, fallbackFilename: string) => {
    if (vcfExportBusy) return;
    setVcfExportBusy(true);
    setError('');
    setActionToast('');
    try {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Could not generate the iPhone contacts file right now.');
      }
      const vcfText = await res.text();
      const countHeader = Number(res.headers.get('X-Exported-Contacts') || '0');
      const cardMatches = vcfText.match(/BEGIN:VCARD/g);
      const count = countHeader > 0 ? countHeader : cardMatches ? cardMatches.length : 0;
      if (count === 0) {
        setActionToast('No contacts with valid phone numbers matched this filter.');
        return;
      }

      const disp = res.headers.get('Content-Disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/i);
      const filename = nameMatch?.[1] || fallbackFilename;
      const blob = new Blob([vcfText], { type: 'text/vcard;charset=utf-8' });

      // On iPhone/iPad Safari, opening a .vcf via native Share Sheet lets you tap "Contacts" -> "Add All X Contacts"
      // directly (bypassing Safari's Quick Look bug which only previews the first contact!).
      const isTouchApple =
        typeof navigator !== 'undefined' &&
        /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      if (isTouchApple && typeof navigator.share === 'function' && typeof File !== 'undefined') {
        try {
          const vcfFile = new File([blob], filename, { type: 'text/vcard' });
          const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
          if (!nav.canShare || nav.canShare({ files: [vcfFile] })) {
            await navigator.share({
              files: [vcfFile],
              title: `CCC Christmas 2026 (${count} Contacts)`,
            });
            setActionToast(
              `📇 Shared all ${count} contacts (.vcf)! In the iPhone sheet, tap "Contacts" → "Add All ${count} Contacts".`
            );
            return;
          }
        } catch (shareErr) {
          if (shareErr instanceof DOMException && shareErr.name === 'AbortError') {
            return;
          }
        }
      }

      // Desktop / fallback download
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);

      setActionToast(
        `📇 Downloaded ${count} contacts in ${filename}! To import ALL ${count} onto iPhone: open icloud.com/contacts → Import vCard (or email/AirDrop to iPhone → Share → Contacts → "Add All ${count} Contacts").`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export contacts right now.');
    } finally {
      setVcfExportBusy(false);
    }
  };
  const sgFilteredSeats = useMemo(
    () => sgFilteredRecords.reduce((s, r) => s + r.memberCount, 0),
    [sgFilteredRecords]
  );

  const focusCampusPanel = (campus: 'jb' | 'sg') => {
    setActiveTab('registrations');
    setRoleFilter('all');
    setAttendanceFilter('all');
    setCampusFilter('all');
    window.setTimeout(() => {
      const target = campus === 'jb' ? jbPanelRef.current : sgPanelRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const stats = data?.stats;
  const crownStatus = data?.crownStatus;
  const pageVisits = data?.pageVisits;
  const deletedBackups = data?.deletedBackups ?? [];
  const maxPageVisits = useMemo(() => {
    const pages = pageVisits?.pages ?? [];
    return Math.max(1, ...pages.map((p) => p.totalVisits));
  }, [pageVisits?.pages]);

  const buildGuestInviteUrl = (rec: AdminUnifiedRecord): string => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://christmas.thisiscccbilingual.com';
    return `${origin}/invite/${encodeURIComponent(rec.code)}`;
  };

  const buildReserveUrl = (): string => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://christmas.thisiscccbilingual.com';
    return `${origin}/reserve`;
  };

  const buildGuestFollowUpWhatsapp = (rec: AdminUnifiedRecord) => {
    const campus: 'jb' | 'sg' = isSingaporeRecord(rec) ? 'sg' : 'jb';
    const inviteUrl = buildGuestInviteUrl(rec);
    const reserveUrl = buildReserveUrl();

    if (rec.personType === 'church_member') {
      const invitedGuests = memberInvitedGuestsMap.get(getMemberGroupKey(rec)) ?? [];
      const message = buildChurchMemberReminderMessage({
        stage: followUpStage,
        memberName: rec.soulName,
        familySeats: rec.memberCount,
        invitedGuests,
        reserveUrl,
      });
      const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, campus);
      const waUrl = digits
        ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
        : rec.soulWhatsappUrl;
      return { message, waUrl, inviteUrl: reserveUrl, campus, invitedGuests };
    }

    const stageToUse: FollowUpMessageStage =
      followUpStage === 'transport' && campus === 'sg' ? 'invite' : followUpStage;
    const message = buildBilingualFollowUpMessage({
      stage: stageToUse,
      guestName: rec.soulName,
      seats: rec.memberCount,
      inviteUrl,
      campus,
      pickupArea: rec.pickupArea || rec.address || '',
    });
    const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, campus);
    const waUrl = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
      : rec.soulWhatsappUrl;
    return { message, waUrl, inviteUrl, campus, invitedGuests: [] };
  };

  const shareOrCopyCardAndOpenWhatsApp = async (args: {
    blob: Blob | null;
    fileName: string;
    message: string;
    waUrl: string;
    title: string;
    recipientLabel: string;
    onSuccess?: () => void;
  }) => {
    const isTouch =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

    if (
      args.blob &&
      isTouch &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      const file = new File([args.blob], args.fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            text: args.message,
            title: args.title,
          });
          args.onSuccess?.();
          setActionToast(`🎟️ Shared bilingual card + message for ${args.recipientLabel}!`);
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
    }

    let copiedToClipboard = false;
    if (
      args.blob &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': args.blob })]);
        copiedToClipboard = true;
      } catch {
        copiedToClipboard = false;
      }
    }

    if (args.blob && !copiedToClipboard) {
      const dlUrl = URL.createObjectURL(args.blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = args.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
    }

    window.open(args.waUrl, '_blank', 'noopener,noreferrer');
    args.onSuccess?.();
    setActionToast(
      copiedToClipboard
        ? `🎟️ Bilingual card for ${args.recipientLabel} copied! Press Ctrl+V in WhatsApp & hit Send!`
        : `🎟️ Bilingual card downloaded & WhatsApp opened for ${args.recipientLabel} — attach the image & hit Send!`
    );
  };

  /**
   * Merged Option 1 + Option 2 action:
   * - For Church Members: renders EN + தமிழ் Member Reminder Card (including their invited guests' names)
   *   + opens WhatsApp with the reminder & /reserve link to add more guests!
   * - For Guests: renders EN + தமிழ் Invitation Card with the guest's name
   *   + opens WhatsApp with their personal /invite/<code> "Yes, I'm Coming!" link!
   */
  const handleSendCardAndWhatsApp = async (rec: AdminUnifiedRecord) => {
    setBusyUid(rec.uid);
    try {
      const { message, waUrl, campus, invitedGuests } = buildGuestFollowUpWhatsapp(rec);
      const blob = await renderBilingualInviteCardBlob({
        guestName: rec.soulName,
        seats: rec.memberCount,
        campus,
        invitedByName:
          rec.personType === 'invited_guest' && rec.memberName ? rec.memberName : undefined,
        memberInvitedGuests:
          rec.personType === 'church_member' && invitedGuests.length > 0
            ? invitedGuests
            : undefined,
      });

      const safeSlug =
        rec.soulName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'guest';

      await shareOrCopyCardAndOpenWhatsApp({
        blob,
        fileName: `christmas-invite-${safeSlug}.png`,
        message,
        waUrl,
        title: `Christmas Invitation for ${rec.soulName}`,
        recipientLabel: rec.soulName,
        onSuccess: () => void handleTrackWhatsappClick(rec, 'card_wa_click', followUpStage),
      });
    } finally {
      setBusyUid(null);
    }
  };

  /**
   * Sends the guest's personalized EN + தமிழ் invitation card PNG + RSVP link + /reserve link
   * directly to the inviting Church Member so they can forward it to their guest & add more guests!
   */
  const handleSendGuestCardToMember = async (rec: AdminUnifiedRecord) => {
    setBusyUid(rec.uid);
    try {
      const campus: 'jb' | 'sg' = isSingaporeRecord(rec) ? 'sg' : 'jb';
      const guestInviteUrl = buildGuestInviteUrl(rec);
      const reserveUrl = buildReserveUrl();
      const message = buildForwardGuestCardToMemberMessage({
        memberName: rec.memberName,
        guestName: rec.soulName,
        guestSeats: rec.memberCount,
        guestInviteUrl,
        reserveUrl,
      });
      const memberDigits = normalizeDialDigits(rec.memberPhone, rec.memberNormalizedPhone, campus);
      const waUrl = memberDigits
        ? `https://wa.me/${memberDigits}?text=${encodeURIComponent(message)}`
        : rec.memberWhatsappUrl;

      const blob = await renderBilingualInviteCardBlob({
        guestName: rec.soulName,
        seats: rec.memberCount,
        campus,
        invitedByName: rec.memberName || undefined,
      });

      const safeSlug =
        rec.soulName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'guest';

      await shareOrCopyCardAndOpenWhatsApp({
        blob,
        fileName: `christmas-invite-${safeSlug}.png`,
        message,
        waUrl,
        title: `${rec.soulName}'s Christmas Invitation (for ${rec.memberName})`,
        recipientLabel: `${rec.memberName} (for guest ${rec.soulName})`,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const renderCampusTable = (
    items: DisplayTableItem[],
    campus: 'jb' | 'sg',
    emptyTitle: string,
    emptyHint: string
  ) => {
    if (loading) {
      return (
        <div className="admin-empty-state" role="status">
          Loading {campus === 'sg' ? 'Singapore' : 'Johor Bahru'} registrations…
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <div className="admin-empty-state" role="status">
          <strong>{emptyTitle}</strong>
          <span>{emptyHint}</span>
        </div>
      );
    }

    const captionId = `admin-unified-table-caption-${campus}`;

    return (
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="admin-table-wrapper"
      >
        <table className="admin-unified-table">
          <caption id={captionId} className="visually-hidden">
            {campus === 'sg' ? 'Singapore' : 'Johor Bahru'} registrations with attendance check-in,
            transport tags, WhatsApp, and management actions
          </caption>
          <thead>
            <tr>
              <th scope="col">Role &amp; Attendee</th>
              <th scope="col">Seats / Pax</th>
              <th scope="col">{isFollowupUser ? 'Group / Source' : 'Invited By / Assignee'}</th>
              <th scope="col">{isFollowupUser ? 'Follow-Up Status' : 'Will Come & Check-In'}</th>
              <th scope="col">Actions &amp; Notes</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              if (item.kind === 'section') {
                return (
                  <tr key={item.key} className={`admin-group-banner admin-group-banner--${item.tone}`}>
                    <td colSpan={5}>
                      <div className="admin-group-banner__inner">
                        <strong>{item.title}</strong>
                        <span>{item.subtitle}</span>
                      </div>
                    </td>
                  </tr>
                );
              }

              if (item.kind === 'inviter-header') {
                return (
                  <tr key={item.key} className="admin-inviter-banner">
                    <td colSpan={5}>
                      <div className="admin-inviter-banner__inner">
                        <span>
                          ⛪ Guests brought by <strong>{item.memberName}</strong>
                          {item.memberPhone ? ` (${item.memberPhone})` : ''}
                        </span>
                        <span className="admin-bringing-chip">
                          Bringing {item.guestEntries} {item.guestEntries === 1 ? 'guest' : 'guests'} (
                          {item.guestSeats} {item.guestSeats === 1 ? 'seat' : 'seats'})
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              }

              const { rec, isGroupedChild } = item;
              const isBusy = busyUid === rec.uid;
              const isEditingNote = editingNoteUid === rec.uid;
              const isEditingTransport = editingTransportUid === rec.uid;
              const roleMeta = getRoleBadgeMeta(rec.personType, campus);
              const bringingSummary =
                rec.personType === 'church_member'
                  ? memberGuestTotals.get(getMemberGroupKey(rec))
                  : undefined;
              const isChurchMember = rec.personType === 'church_member';
              const isWillCome =
                rec.followupOutcome === 'will_come' || rec.rsvpStatus === 'confirmed';
              const isSelected = selectedUids.includes(rec.uid);
              const showBulkCheckbox = isAdminUser && campus === 'jb';
              const rowClasses = [
                rec.attended ? 'admin-row--attended' : '',
                isChurchMember ? 'admin-row--member' : '',
                isGroupedChild ? 'admin-row--grouped-child' : '',
                isSelected ? 'admin-row--selected' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <tr key={rec.uid} className={rowClasses || undefined}>
                  <th scope="row" className="admin-cell-soul">
                    <div
                      className={`admin-soul-identity${
                        isGroupedChild ? ' admin-soul-identity--child' : ''
                      }`}
                    >
                      <div className="admin-soul-identity__head">
                        {showBulkCheckbox && (
                          <input
                            type="checkbox"
                            className="adm-row-checkbox"
                            checked={isSelected}
                            aria-label={`Select ${rec.soulName} for bulk assignment`}
                            onChange={() => toggleSelectUid(rec.uid)}
                          />
                        )}
                        {isGroupedChild && (
                          <span className="admin-child-arrow" aria-hidden="true">
                            ↳
                          </span>
                        )}
                        <span className={roleMeta.className}>{roleMeta.label}</span>
                        {hasDirectRegisterInviter(rec) && (
                          <span className="adm-skip-fu-badge" title="Follow-up team should skip — already invited by someone">
                            🤝 Invited by - /register
                          </span>
                        )}
                        {parseGuestCategories(rec.guestCategory).map((val) => {
                          const meta = GUEST_AGE_CATEGORIES.find((c) => c.value === val);
                          if (!meta) return null;
                          return (
                            <span
                              key={val}
                              className={`come-badge come-badge--cat come-tag--${val}`}
                            >
                              {meta.emoji} {meta.shortLabel}
                            </span>
                          );
                        })}
                        <strong className="admin-soul-name">{rec.soulName}</strong>
                      </div>
                      <div className="admin-soul-meta">
                        <span>📱 {formatPhoneWithPrefix(rec.soulPhone, rec.soulNormalizedPhone, campus)}</span>
                        <span>
                          🕒{' '}
                          {new Date(rec.createdAt).toLocaleString('en-MY', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {rec.arcadeMerged && rec.gamePlayed && (
                        <div className="adm-merged-arcade-badge">
                          🕹️ Also played {GAME_LABELS_MAP[rec.gamePlayed] || rec.gamePlayed} ·{' '}
                          {rec.score} pts (Merged)
                        </div>
                      )}
                      {rec.needsTransport && (
                        <div className="admin-transport-badge">
                          🚐 Needs Transport
                          {rec.pickupArea ? ` · ${rec.pickupArea}` : ''}
                          {rec.transportPickupTime ? ` · ⏰ ${rec.transportPickupTime}` : ''}
                          {rec.transportDriver ? ` · 🚗 ${rec.transportDriver}` : ''}
                          {rec.transportStatus && rec.transportStatus !== 'pending'
                            ? ` [${rec.transportStatus.replace('_', ' ')}]`
                            : ''}
                        </div>
                      )}
                      {rec.address && rec.address !== rec.pickupArea && (
                        <div className="admin-soul-address">📍 {rec.address}</div>
                      )}
                      {rec.notes &&
                        rec.notes !== MEMBER_SELF_NOTE &&
                        rec.notes !== MEMBER_SOUL_NOTE &&
                        !isEditingNote && (
                          <div className="admin-soul-note">
                            📝 {rec.notes}
                            {rec.notesUpdatedBy && (
                              <span className="adm-note-meta">
                                {' '}
                                — {rec.notesUpdatedBy}
                                {rec.notesUpdatedAt ? ` · ${formatShortTime(rec.notesUpdatedAt)}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      {((rec.cardWaClicks ?? 0) > 0 || (rec.waTextClicks ?? 0) > 0) && (
                        <div className="adm-click-track-row">
                          {(rec.cardWaClicks ?? 0) > 0 && (
                            <span className="adm-click-chip adm-click-chip--card">
                              🎟️ Card+WA ×{rec.cardWaClicks}
                              {rec.cardWaLastBy ? ` · ${rec.cardWaLastBy}` : ''}
                              {rec.cardWaLastAt ? ` ${formatShortTime(rec.cardWaLastAt)}` : ''}
                            </span>
                          )}
                          {(rec.waTextClicks ?? 0) > 0 && (
                            <span className="adm-click-chip adm-click-chip--wa">
                              💬 WA ×{rec.waTextClicks}
                              {rec.waTextLastBy ? ` · ${rec.waTextLastBy}` : ''}
                              {rec.waTextLastAt ? ` ${formatShortTime(rec.waTextLastAt)}` : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </th>

                  <td className="admin-cell-count">
                    {!isSgAdmin ? (
                      <div
                        className={`fu-seat-stepper${
                          isChurchMember ? ' fu-seat-stepper--member' : ''
                        }`}
                        role="group"
                        aria-label={`Seats for ${rec.soulName}`}
                      >
                        <button
                          type="button"
                          className="fu-seat-stepper__btn"
                          aria-label={`Decrease seats for ${rec.soulName}`}
                          disabled={isBusy || rec.memberCount <= 1}
                          onClick={() =>
                            void handleUpdateSeats(rec, Math.max(1, rec.memberCount - 1))
                          }
                        >
                          −
                        </button>
                        <span className="fu-seat-stepper__val">
                          {rec.memberCount}{' '}
                          {isChurchMember
                            ? rec.memberCount === 1
                              ? 'Seat'
                              : 'Seats'
                            : rec.memberCount === 1
                              ? 'Guest'
                              : 'Guests'}
                        </span>
                        <button
                          type="button"
                          className="fu-seat-stepper__btn fu-seat-stepper__btn--plus"
                          aria-label={`Add seat for ${rec.soulName}`}
                          disabled={isBusy || rec.memberCount >= 50}
                          onClick={() =>
                            void handleUpdateSeats(rec, Math.min(50, rec.memberCount + 1))
                          }
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`admin-pax-pill ${
                          isChurchMember ? 'admin-pax-pill--member' : 'admin-pax-pill--guest'
                        }`}
                      >
                        {rec.memberCount}{' '}
                        {isChurchMember
                          ? rec.memberCount === 1
                            ? 'Seat'
                            : 'Seats'
                          : rec.memberCount === 1
                            ? 'Guest'
                            : 'Guests'}
                      </span>
                    )}
                  </td>

                  <td className="admin-cell-member">
                    <div className="admin-member-info">
                      {isChurchMember ? (
                        rec.source === 'arcade' ? (
                          <>
                            <strong>Church Member (Arcade)</strong>
                            <span className="admin-zone-tag">
                              {campus === 'sg' ? 'Played on /sggame' : 'Played on Street Arcade'}
                            </span>
                            {rec.gamePlayed && (
                              <span className="admin-game-tag">
                                {GAME_LABELS_MAP[rec.gamePlayed] || rec.gamePlayed} · {rec.score} pts
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <strong>Church Member &amp; Family</strong>
                            <span className="admin-zone-tag">Registered on /reserve</span>
                            {bringingSummary && bringingSummary.guestEntries > 0 ? (
                              <span className="admin-bringing-chip">
                                ✨ Bringing {bringingSummary.guestEntries}{' '}
                                {bringingSummary.guestEntries === 1 ? 'guest' : 'guests'} (
                                {bringingSummary.guestSeats}{' '}
                                {bringingSummary.guestSeats === 1 ? 'seat' : 'seats'})
                              </span>
                            ) : (
                              <span className="muted-text" style={{ fontSize: '0.76rem' }}>
                                Family seats only
                              </span>
                            )}
                          </>
                        )
                      ) : rec.personType === 'invited_guest' ? (
                        <>
                          <span className="admin-invited-by-label">Invited by Church Member</span>
                          <strong>⛪ {rec.memberName}</strong>
                          {rec.memberPhone && <span>📱 {rec.memberPhone}</span>}
                        </>
                      ) : rec.personType === 'direct_guest' ? (
                        <>
                          <strong>Direct QR Sign-Up</strong>
                          <span className="admin-zone-tag">
                            {campus === 'sg' ? '/sgregister Invitation' : '/register Invitation Card'}
                          </span>
                          {hasDirectRegisterInviter(rec) ? (
                            <span className="adm-direct-inviter-chip">
                              🤝 Invited by: <strong>{rec.memberName}</strong>
                            </span>
                          ) : (
                            <span className="adm-no-inviter-tag">No Invited By yet</span>
                          )}
                          {(isAdminUser || isSgAdmin) &&
                            rec.source === 'register' &&
                            (editingInviterUid === rec.uid ? (
                              <div className="adm-inviter-editor">
                                <input
                                  type="text"
                                  className="form-input adm-inviter-input"
                                  placeholder="e.g. Ratna Sis"
                                  value={inviterDraft}
                                  onChange={(e) => setInviterDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !isBusy) {
                                      e.preventDefault();
                                      void handleSaveInviter(rec, inviterDraft);
                                    }
                                    if (e.key === 'Escape') {
                                      setEditingInviterUid(null);
                                      setInviterDraft('');
                                    }
                                  }}
                                />
                                <div className="adm-inviter-editor__btns">
                                  <button
                                    type="button"
                                    className="btn btn--primary btn--sm"
                                    disabled={isBusy}
                                    onClick={() => void handleSaveInviter(rec, inviterDraft)}
                                  >
                                    Save
                                  </button>
                                  {hasDirectRegisterInviter(rec) && (
                                    <button
                                      type="button"
                                      className="btn btn--ghost btn--sm"
                                      disabled={isBusy}
                                      onClick={() => void handleSaveInviter(rec, '')}
                                    >
                                      Clear
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn--ghost btn--sm"
                                    onClick={() => {
                                      setEditingInviterUid(null);
                                      setInviterDraft('');
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="adm-inviter-add-btn"
                                disabled={isBusy}
                                onClick={() => {
                                  setEditingInviterUid(rec.uid);
                                  setInviterDraft(
                                    hasDirectRegisterInviter(rec) ? rec.memberName : ''
                                  );
                                }}
                              >
                                {hasDirectRegisterInviter(rec)
                                  ? '✏️ Edit Invited By'
                                  : '+ Add Invited By'}
                              </button>
                            ))}
                        </>
                      ) : (
                        <>
                          <strong>{rec.memberName}</strong>
                          <span className="admin-zone-tag">
                            {campus === 'sg' ? 'Singapore Arcade (/sggame)' : 'Arcade Outreach'}
                          </span>
                          {rec.gamePlayed && (
                            <span className="admin-game-tag">
                              {GAME_LABELS_MAP[rec.gamePlayed] || rec.gamePlayed} · {rec.score} pts
                            </span>
                          )}
                        </>
                      )}

                      {isAdminUser && campus === 'jb' && (data?.followupTeam?.length ?? 0) > 0 && (
                        <div className="adm-assign-select-wrap">
                          <label htmlFor={`assign-${rec.uid}`} className="adm-assign-label">
                            Follow-Up:
                          </label>
                          <select
                            id={`assign-${rec.uid}`}
                            className={`adm-assign-select${rec.assignedToMemberId ? ' is-assigned' : ''}`}
                            disabled={isBusy}
                            value={rec.assignedToMemberId ? String(rec.assignedToMemberId) : ''}
                            onChange={(e) =>
                              void handleAssignSingle(
                                rec,
                                e.target.value ? Number(e.target.value) : null
                              )
                            }
                          >
                            <option value="">Unassigned</option>
                            {(data?.followupTeam ?? []).map((member) => (
                              <option key={member.id} value={String(member.id)}>
                                👤 {member.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="admin-cell-attendance">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={isWillCome}
                      className={`btn btn--sm adm-willcome-btn ${
                        isWillCome ? 'adm-willcome-btn--yes' : 'adm-willcome-btn--no'
                      }`}
                      onClick={() =>
                        void handleUpdateOutcome(
                          rec,
                          isWillCome ? 'sent_no_reply' : 'will_come'
                        )
                      }
                    >
                      <CheckCircleIcon size={15} />
                      <span>{isWillCome ? 'Will Be Coming ✓' : 'Mark Will Come'}</span>
                    </button>

                    <select
                      aria-label={`Follow-up status for ${rec.soulName}`}
                      className="adm-outcome-select"
                      disabled={isBusy}
                      value={rec.followupOutcome || (isWillCome ? 'will_come' : 'pending')}
                      onChange={(e) =>
                        void handleUpdateOutcome(rec, e.target.value as GuestFollowupOutcome)
                      }
                    >
                      <option value="pending">⏳ Pending Follow-Up</option>
                      <option value="sent_no_reply">📲 Messaged / No Reply</option>
                      <option value="will_come">✅ Will Be Coming</option>
                      <option value="needs_transport">🚐 Needs Transport</option>
                      <option value="no_whatsapp">📵 No WhatsApp</option>
                      <option value="not_reachable">📴 Not Reachable</option>
                      <option value="declined">❌ Can’t Make It</option>
                    </select>

                    {!isFollowupUser && (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-pressed={rec.attended}
                        aria-label={`Mark ${rec.soulName} as ${
                          rec.attended ? 'not attended' : 'attended on Christmas'
                        }`}
                        className={`btn btn--sm admin-attend-btn ${
                          rec.attended
                            ? 'admin-attend-btn--checked'
                            : 'admin-attend-btn--unchecked'
                        }`}
                        onClick={() => void handleToggleAttended(rec)}
                      >
                        <CheckCircleIcon size={15} />
                        <span>{rec.attended ? 'Checked In ✓' : 'Door Check-In'}</span>
                      </button>
                    )}
                    {rec.attended && rec.attendedAt && (
                      <span className="admin-attended-time">
                        Checked in{' '}
                        {new Date(rec.attendedAt).toLocaleTimeString('en-MY', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                    {rec.rsvpStatus === 'confirmed' && (
                      <span className="admin-rsvp-badge admin-rsvp-badge--confirmed">
                        🎉 Confirmed Coming
                      </span>
                    )}
                    {rec.rsvpStatus === 'declined' && (
                      <span className="admin-rsvp-badge admin-rsvp-badge--declined">
                        ❌ Can’t Make It
                      </span>
                    )}
                  </td>

                  <td className="admin-cell-actions">
                    <div className="admin-action-stack">
                      {rec.followupOutcome === 'no_whatsapp' ? (
                        (() => {
                          const callDigits = normalizeDialDigits(
                            rec.soulPhone,
                            rec.soulNormalizedPhone,
                            campus
                          );
                          return callDigits ? (
                            <a
                              href={`tel:+${callDigits}`}
                              className="btn btn--sm fu-action-btn--call"
                              aria-label={`Direct call ${rec.soulName}`}
                            >
                              <span>📞 Direct Call</span>
                            </a>
                          ) : (
                            <span className="btn btn--sm" aria-disabled="true">
                              No phone
                            </span>
                          );
                        })()
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="btn btn--sm admin-card-wa-btn"
                            title={
                              isChurchMember
                                ? 'Copies/shares Church Member Reminder card (listing their invited guests) + opens WhatsApp with /reserve link'
                                : 'Copies/shares personalized invitation card PNG AND opens WhatsApp with the Yes, I’m Coming! RSVP link'
                            }
                            onClick={() => void handleSendCardAndWhatsApp(rec)}
                          >
                            <span>{isChurchMember ? '🎟️ Reminder + WA' : '🎟️ Card + WA'}</span>
                          </button>

                          <a
                            href={buildGuestFollowUpWhatsapp(rec).waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--whatsapp btn--sm"
                            aria-label={`WhatsApp ${rec.soulName}`}
                            onClick={() =>
                              void handleTrackWhatsappClick(rec, 'wa_text_click', followUpStage)
                            }
                          >
                            <WhatsAppIcon size={15} />
                            <span>
                              {rec.whatsappSent
                                ? 'WA Again'
                                : isChurchMember
                                  ? 'WA Member'
                                  : 'WA Text'}
                            </span>
                          </a>

                          {(rec.rsvpStatus === 'confirmed' || rec.followupOutcome === 'will_come') &&
                            buildTomorrowReminderWaUrl(rec) && (
                              <button
                                type="button"
                                className={`btn btn--sm fu-mini-btn--remind ${
                                  rec.reminderSent ? 'is-sent' : 'is-flashing'
                                }`}
                                title={
                                  rec.reminderSent
                                    ? 'Reminder sent — click to resend'
                                    : 'Share SEE YOU TOMORROW! poster + reminder on WhatsApp'
                                }
                                onClick={() => {
                                  void handleTrackWhatsappClick(
                                    rec,
                                    'send_reminder_click',
                                    'reminder_tmr'
                                  );
                                  void shareTomorrowReminderWithImage(rec);
                                }}
                              >
                                <span>
                                  {rec.reminderSent ? '✅ Reminder Sent' : '🔔 Send Reminder'}
                                </span>
                              </button>
                            )}

                          {rec.attended && buildChristmasWishesWaUrl(rec) && (
                            <a
                              href={buildChristmasWishesWaUrl(rec)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`btn btn--sm fu-mini-btn--wishes ${
                                rec.wishesSent ? 'is-sent' : 'is-flashing'
                              }`}
                              title={
                                rec.wishesSent
                                  ? 'Christmas Wishes sent — click to resend'
                                  : 'Send Christmas Wishes & thank-you message on WhatsApp'
                              }
                              onClick={() =>
                                void handleTrackWhatsappClick(
                                  rec,
                                  'send_wishes_click',
                                  'christmas_wishes'
                                )
                              }
                            >
                              <span>{rec.wishesSent ? '✅ Wishes Sent' : '🎄 Send Wishes'}</span>
                            </a>
                          )}
                        </>
                      )}

                      {!isChurchMember && (
                        <a
                          href={buildGuestInviteUrl(rec)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--ghost btn--sm"
                          title="Preview this guest's personal bilingual invitation & RSVP link"
                        >
                          <span>🔗 Invite</span>
                        </a>
                      )}

                      {rec.memberWhatsappUrl && !isChurchMember && (
                        <button
                          type="button"
                          disabled={isBusy}
                          className="btn btn--subtle btn--sm"
                          title={`Send ${rec.soulName}'s personalized EN + தமிழ் card & /reserve link to ${rec.memberName} on WhatsApp`}
                          onClick={() => void handleSendGuestCardToMember(rec)}
                        >
                          <WhatsAppIcon size={14} />
                          <span>📤 Card to Member</span>
                        </button>
                      )}

                      {!isSgAdmin && !isFollowupUser && (
                        <button
                          type="button"
                          disabled={isBusy}
                          className={`btn btn--sm ${
                            isChurchMember ? 'btn--ghost' : 'admin-promote-btn'
                          }`}
                          title={
                            isChurchMember
                              ? rec.source === 'arcade'
                                ? 'Switch back to Arcade Guest'
                                : 'Switch back to New Guest'
                              : rec.source === 'arcade'
                                ? 'Mark this arcade player as a Church Member'
                                : 'Move this person to Church Members'
                          }
                          onClick={() =>
                            void handleSwitchPersonType(
                              rec,
                              isChurchMember ? 'direct_guest' : 'church_member'
                            )
                          }
                        >
                          <span>
                            {isChurchMember
                              ? rec.source === 'arcade'
                                ? '🕹️ Switch to Arcade'
                                : '🎟️ Switch to Guest'
                              : '⛪ Make Church Member'}
                          </span>
                        </button>
                      )}

                      {!isSgAdmin && (
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-expanded={isEditingTransport}
                          className={`btn btn--sm ${
                            rec.needsTransport ? 'admin-transport-btn--active' : 'btn--ghost'
                          }`}
                          title={
                            rec.needsTransport
                              ? 'Edit pickup area or remove transport tag'
                              : 'Tag this entry as needing transport'
                          }
                          onClick={() => {
                            if (isEditingTransport) {
                              setEditingTransportUid(null);
                            } else {
                              setEditingNoteUid(null);
                              setEditingTransportUid(rec.uid);
                              setTransportPickupDraft(rec.pickupArea || rec.address || '');
                            }
                          }}
                        >
                          <span>{rec.needsTransport ? '🚐 Transport' : '🚐 + Transport'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => {
                          if (isEditingNote) {
                            setEditingNoteUid(null);
                          } else {
                            setEditingTransportUid(null);
                            setEditingNoteUid(rec.uid);
                            setNoteDraft(rec.notes || '');
                          }
                        }}
                      >
                        <span>{rec.notes ? 'Edit Note' : '+ Note'}</span>
                      </button>

                      {isAdminUser && (
                        <button
                          type="button"
                          disabled={isBusy}
                          className="btn btn--sm admin-delete-btn"
                          aria-label={`Delete ${rec.soulName} (password protected)`}
                          onClick={() => openDeleteModal(rec)}
                        >
                          <LockIcon size={13} />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>

                    {isEditingTransport && (
                      <div className="admin-transport-editor">
                        <label
                          htmlFor={`transport-input-${rec.uid}`}
                          className="admin-transport-editor__label"
                        >
                          🚐 Transport pickup area for {rec.soulName}
                        </label>
                        <input
                          id={`transport-input-${rec.uid}`}
                          type="text"
                          className="form-input"
                          placeholder="Pickup area / address (optional, e.g. Tampoi, Skudai)"
                          value={transportPickupDraft}
                          onChange={(e) => setTransportPickupDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveTransport(rec, true, transportPickupDraft);
                            } else if (e.key === 'Escape') {
                              setEditingTransportUid(null);
                            }
                          }}
                        />
                        <div className="admin-note-editor__btns">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            disabled={isBusy}
                            onClick={() =>
                              void handleSaveTransport(rec, true, transportPickupDraft)
                            }
                          >
                            {rec.needsTransport ? 'Update Transport' : 'Add Transport Tag'}
                          </button>
                          {rec.needsTransport && (
                            <button
                              type="button"
                              className="btn btn--sm admin-delete-btn"
                              disabled={isBusy}
                              onClick={() => void handleSaveTransport(rec, false, '')}
                            >
                              Remove Tag
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setEditingTransportUid(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {isEditingNote && (
                      <div className="admin-note-editor">
                        <label htmlFor={`note-input-${rec.uid}`} className="visually-hidden">
                          Pastoral or attendance note for {rec.soulName}
                        </label>
                        <input
                          id={`note-input-${rec.uid}`}
                          type="text"
                          className="form-input"
                          placeholder="Add carpool, seating, or follow-up note…"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                        />
                        <div className="admin-note-editor__btns">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            disabled={isBusy}
                            onClick={() => void handleSaveNote(rec)}
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setEditingNoteUid(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="adm-evang-page">
      {/* Ambient Festive Snow & Champagne Fairy Lights Canopy (Evangelism Theme) */}
      <div className="evang-atmosphere" aria-hidden="true">
        <div className="evang-fairy-canopy">
          {ADMIN_FAIRY_DROPS.map((drop, i) => (
            <span
              key={i}
              className="evang-fairy-strand"
              style={{
                left: `${drop.left}%`,
                height: `${drop.drop}px`,
              }}
            >
              <i style={{ animationDelay: `${drop.delay}s` }} />
            </span>
          ))}
        </div>
        {ADMIN_SNOW.map((s, i) => (
          <span
            key={i}
            className="evang-snow"
            style={{
              left: `${s.left}%`,
              fontSize: `${s.size}px`,
              animationDuration: `${s.dur}s`,
              animationDelay: `${s.delay}s`,
            }}
          >
            ✦
          </span>
        ))}
      </div>

      <div className="admin-console-stage adm-v2 adm-evang-shell">
        {/* Royal Emerald & 24k Gold Hero Header (Evangelism Aesthetic) */}
        <header className="evang-hero adm-evang-hero">
          <div className="adm-evang-hero__top">
            <div className="evang-hero__brand">
              <span className="evang-hero__logo-ring" aria-hidden="true">
                <img src="/favicon.svg" alt="" className="evang-hero__logo" />
              </span>
              <div>
                <span className="evang-hero__church">
                  {isTransportCoordinator
                    ? 'CCCJB BILINGUAL · TRANSPORT COORDINATOR & FOLLOW-UP'
                    : isFollowupUser
                      ? 'CCCJB BILINGUAL · FOLLOW-UP TEAM WORKSPACE'
                      : isSgAdmin
                        ? '🇸🇬 CCC SG BILINGUAL · SINGAPORE CHRISTMAS 2026'
                        : 'CCC JB & SG BILINGUAL · CHRISTMAS 2026'}
                </span>
                {currentUser && (
                  <div className="adm-evang-hero__user">
                    Signed in as {currentUser.name}
                    {isTransportCoordinator
                      ? ' (Transport Coordinator & Follow-Up)'
                      : isFollowupUser
                        ? ' (Follow-Up Team)'
                        : isSgAdmin
                          ? currentUser.name === 'Singapore Admin'
                            ? ' · SG Only'
                            : ' (Singapore Admin)'
                          : ` (${currentUser.role})`}
                  </div>
                )}
              </div>
            </div>

            <div className="adm-topbar__actions">
              {!isSgAdmin && !isFollowupUser && (
                <button
                  type="button"
                  className="adm-hero-btn adm-hero-btn--gold"
                  onClick={onOpenPresent}
                >
                  <CrownIcon size={14} />
                  <span>TV Screen</span>
                </button>
              )}
              {!isSgAdmin && !isFollowupUser && (
                <button
                  type="button"
                  className="adm-hero-btn"
                  onClick={onOpenTeamConsole}
                >
                  <span>Arcade Stats</span>
                </button>
              )}
              {!isFollowupUser && (
                <a href="/api/team/admin-export.csv" className="adm-hero-btn">
                  <DownloadIcon size={14} />
                  <span>{isSgAdmin ? 'SG CSV' : 'CSV'}</span>
                </a>
              )}
              <button
                type="button"
                disabled={vcfExportBusy}
                onClick={() =>
                  void handleVcfExport(
                    vcfExportMeta.filteredUrl,
                    'ccc-christmas-2026-contacts.vcf'
                  )
                }
                className="adm-hero-btn adm-hero-btn--vcf"
                title="Export iPhone Contacts (.vcf) — tagged as Name - G (Direct/Arcade Guest), Name - I (Invited Guest), Name - B (Church Member)"
              >
                <DownloadIcon size={14} />
                <span>
                  {vcfExportBusy
                    ? 'Exporting…'
                    : isFollowupUser
                      ? `My iPhone VCF (${vcfExportMeta.filteredCount})`
                      : isSgAdmin
                        ? `SG iPhone VCF (${vcfExportMeta.filteredCount})`
                        : `iPhone VCF (${vcfExportMeta.filteredCount})`}
                </span>
              </button>
              <button
                type="button"
                className="adm-hero-btn"
                onClick={() => void loadOverview()}
                aria-label="Refresh admin data"
              >
                <RefreshIcon size={14} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                className="adm-hero-btn"
                onClick={() => {
                  void logoutTeam().then(onLoggedOut);
                }}
              >
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          <div className="adm-evang-hero__headline">
            <span className="evang-hero__script">
              {isFollowupUser
                ? `Welcome, ${currentUser?.name || 'Team'} · King of Glory 2026`
                : isSgAdmin
                  ? 'King of Glory 2026 · Singapore'
                  : 'King of Glory 2026'}
            </span>
            <h1 className="evang-hero__title">
              {isTransportCoordinator
                ? 'Transport & Follow-Up Hub'
                : isFollowupUser
                  ? 'My Follow-Up List'
                  : isSgAdmin
                    ? 'Singapore Admin Console'
                    : 'Christmas Command Center'}
            </h1>
          </div>

          {/* Quick Page Links in Glass Pills (Admins only) */}
          {!isFollowupUser && (
          <div className="adm-evang-quicklinks" aria-label="Quick campaign page links">
            <span className="adm-evang-quicklinks__label">Quick Pages:</span>
            {!isSgAdmin && (
              <>
                <a href="/come" target="_blank" rel="noopener noreferrer">✅ /come</a>
                <a href="/reserve" target="_blank" rel="noopener noreferrer">/reserve</a>
                <a href="/register" target="_blank" rel="noopener noreferrer">/register</a>
                <a href="/evangelism" target="_blank" rel="noopener noreferrer">/evangelism</a>
                <a href="/presentmember" target="_blank" rel="noopener noreferrer">📺 /presentmember</a>
                <a href="/poster" target="_blank" rel="noopener noreferrer">/poster</a>
              </>
            )}
            {canSeeSingapore && (
              <>
                <a href="/sgregister" target="_blank" rel="noopener noreferrer">🇸🇬 /sgregister</a>
                <a href="/sggame" target="_blank" rel="noopener noreferrer">🇸🇬 /sggame</a>
                <a href="/sgregister/poster" target="_blank" rel="noopener noreferrer">🇸🇬 RSVP Poster</a>
                <a href="/sggame/poster" target="_blank" rel="noopener noreferrer">🇸🇬 Game Poster</a>
              </>
            )}
            {!isSgAdmin && (
              <a href="/homechurchselesajaya" target="_blank" rel="noopener noreferrer">/homechurchselesajaya</a>
            )}
          </div>
          )}

          {/* Follow-Up Worker Personal Progress Cards + Visual Progress Bars */}
          {isFollowupUser ? (() => {
            const myRecords =
              isFollowupUser && currentUser?.id
                ? (data?.records ?? []).filter((r) => r.assignedToMemberId === currentUser.id)
                : (data?.records ?? []);
            const myTotal = myRecords.length;
            const myTotalSeats = myRecords.reduce((s, r) => s + r.memberCount, 0);
            const myContacted = myRecords.filter(
              (r) => (r.cardWaClicks ?? 0) > 0 || (r.waTextClicks ?? 0) > 0 || r.whatsappSent
            ).length;
            const myComingList = myRecords.filter(
              (r) => r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed'
            );
            const myComingSeats = myComingList.reduce((s, r) => s + r.memberCount, 0);
            const myRemindersSent = myComingList.filter((r) => Boolean(r.reminderSent)).length;
            const myAttendedList = myRecords.filter((r) => Boolean(r.attended));
            const myWishesSent = myAttendedList.filter((r) => Boolean(r.wishesSent)).length;
            const myTransportList = myRecords.filter((r) => r.needsTransport);
            const myTransportArranged = myTransportList.filter(
              (r) => r.transportStatus && r.transportStatus !== 'pending'
            ).length;

            const contactedPct = myTotal > 0 ? Math.round((myContacted / myTotal) * 100) : 0;
            const comingPct = myTotal > 0 ? Math.round((myComingList.length / myTotal) * 100) : 0;
            const remindersPct =
              myComingList.length > 0
                ? Math.round((myRemindersSent / myComingList.length) * 100)
                : 0;
            const wishesPct =
              myAttendedList.length > 0
                ? Math.round((myWishesSent / myAttendedList.length) * 100)
                : 0;
            const transportPct =
              myTransportList.length > 0
                ? Math.round((myTransportArranged / myTransportList.length) * 100)
                : 0;

            return (
              <div className="adm-fu-hero-wrap">
                <div className="adm-fu-hero-summary-pills" aria-label="Your follow-up counts">
                  <span>
                    👥 <b>{myTotal}</b> Assigned ({myTotalSeats} seats)
                  </span>
                  <span>
                    📲 <b>{myContacted}</b> Sent
                  </span>
                  <span className="is-green">
                    ✅ <b>{myComingList.length}</b> Coming ({myComingSeats} seats)
                  </span>
                  <span className="is-amber">
                    🔔 <b>{myRemindersSent}/{myComingList.length}</b> Reminders
                  </span>
                  <span className="is-rose">
                    🎄 <b>{myWishesSent}/{myAttendedList.length}</b> Wishes
                  </span>
                  {myTransportList.length > 0 && (
                    <span className="is-amber">
                      🚐 <b>{myTransportList.length}</b> Transport
                    </span>
                  )}
                </div>

                <div className="adm-fu-hero-bars" aria-label="Follow-up completion progress bars">
                  <div className="adm-fu-hero-bar-item">
                    <div className="adm-fu-hero-bar-head">
                      <span>📲 Contacted</span>
                      <strong>
                        {myContacted}/{myTotal} ({contactedPct}%)
                      </strong>
                    </div>
                    <div className="adm-fu-hero-bar-track">
                      <div
                        className="adm-fu-hero-bar-fill adm-fu-hero-bar-fill--gold"
                        style={{ width: `${contactedPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="adm-fu-hero-bar-item">
                    <div className="adm-fu-hero-bar-head">
                      <span>✅ Will Be Coming</span>
                      <strong>
                        {myComingList.length}/{myTotal} ({comingPct}%)
                      </strong>
                    </div>
                    <div className="adm-fu-hero-bar-track">
                      <div
                        className="adm-fu-hero-bar-fill adm-fu-hero-bar-fill--green"
                        style={{ width: `${comingPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="adm-fu-hero-bar-item">
                    <div className="adm-fu-hero-bar-head">
                      <span>🔔 Send Reminder</span>
                      <strong>
                        {myRemindersSent}/{myComingList.length} ({remindersPct}%)
                      </strong>
                    </div>
                    <div className="adm-fu-hero-bar-track">
                      <div
                        className="adm-fu-hero-bar-fill adm-fu-hero-bar-fill--gold"
                        style={{ width: `${remindersPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="adm-fu-hero-bar-item">
                    <div className="adm-fu-hero-bar-head">
                      <span>🎄 Christmas Wishes</span>
                      <strong>
                        {myWishesSent}/{myAttendedList.length} ({wishesPct}%)
                      </strong>
                    </div>
                    <div className="adm-fu-hero-bar-track">
                      <div
                        className="adm-fu-hero-bar-fill adm-fu-hero-bar-fill--rose"
                        style={{ width: `${wishesPct}%` }}
                      />
                    </div>
                  </div>

                  {isTransportCoordinator && (
                    <div className="adm-fu-hero-bar-item">
                      <div className="adm-fu-hero-bar-head">
                        <span>🚐 Transport Arranged</span>
                        <strong>
                          {myTransportArranged}/{myTransportList.length} ({transportPct}%)
                        </strong>
                      </div>
                      <div className="adm-fu-hero-bar-track">
                        <div
                          className="adm-fu-hero-bar-fill adm-fu-hero-bar-fill--blue"
                          style={{ width: `${transportPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })() : (
          /* Split Top Reserved Seat Counters: Johor Bahru vs Singapore (Singapore strictly Admin / SG Admin only!) */
          <div
            className={`adm-campus-kpis${isSgAdmin || !canSeeSingapore ? ' adm-campus-kpis--single' : ''}`}
            aria-label={
              isSgAdmin
                ? 'Singapore reserved seats summary'
                : canSeeSingapore
                  ? 'Reserved seats split by Johor Bahru and Singapore'
                  : 'Johor Bahru reserved seats summary'
            }
          >
            {!isSgAdmin && (
              <button
                type="button"
                className="adm-campus-kpi adm-campus-kpi--jb"
                onClick={() => focusCampusPanel('jb')}
              >
                <div className="adm-campus-kpi__head">
                  <span className="adm-campus-kpi__eyebrow">🇲🇾 JOHOR BAHRU · 24 DEC</span>
                  <span className="adm-campus-kpi__venue">Menara Zurich · Lvl 8</span>
                </div>
                <div className="adm-campus-kpi__metric">
                  <strong>{campusCounts.jbExpectedComing.toLocaleString()}</strong>
                  <span>Expected Coming (JB)</span>
                </div>
                <div className="adm-campus-kpi__chips">
                  <span>⛪ {campusCounts.jbMembersComing.toLocaleString()} Members</span>
                  <span>✨ {campusCounts.jbInvitedComing.toLocaleString()} Invited</span>
                  <span className="adm-campus-kpi__chip--green">
                    ✅ {campusCounts.jbStreetConfirmed.toLocaleString()} Confirmed Guests
                  </span>
                  <span className="adm-campus-kpi__chip--amber">
                    ⏳ {campusCounts.jbPendingSeats.toLocaleString()} Pending
                  </span>
                  {campusCounts.jbDeclinedSeats > 0 && (
                    <span className="adm-campus-kpi__chip--red">
                      ❌ {campusCounts.jbDeclinedSeats.toLocaleString()} Not Coming
                    </span>
                  )}
                  <span className="adm-campus-kpi__chip--muted">
                    Total Reserved: {(stats?.jbHeadcount ?? campusCounts.jbPax).toLocaleString()}
                  </span>
                </div>
              </button>
            )}

            {canSeeSingapore && (
            <button
              type="button"
              className="adm-campus-kpi adm-campus-kpi--sg"
              onClick={() => focusCampusPanel('sg')}
            >
              <div className="adm-campus-kpi__head">
                <span className="adm-campus-kpi__eyebrow">🇸🇬 SINGAPORE · 19 DEC</span>
                <span className="adm-campus-kpi__venue">Yuanju Wellness · 6 PM</span>
              </div>
              <div className="adm-campus-kpi__metric">
                <strong>{(stats?.sgHeadcount ?? campusCounts.sgPax).toLocaleString()}</strong>
                <span>Reserved Seats</span>
              </div>
              <div className="adm-campus-kpi__chips">
                <span>🎟️ {(stats?.sgDirectGuestHeadcount ?? 0).toLocaleString()} /sgregister</span>
                <span>🕹️ {(stats?.sgArcadeHeadcount ?? 0).toLocaleString()} /sggame</span>
                <span>✅ {(stats?.sgAttendedHeadcount ?? 0).toLocaleString()} Checked In</span>
                {!isSgAdmin && (stats?.sgTransportCount ?? 0) > 0 && (
                  <span className="adm-campus-kpi__chip--amber">
                    🚐 {stats?.sgTransportCount} Transport
                  </span>
                )}
              </div>
            </button>
            )}
          </div>
          )}

          {/* Compact Combined Summary Ribbon */}
          {!isSgAdmin && !isFollowupUser && (
            <div className="adm-hero-summary-ribbon">
              <span className="evang-hero-chip evang-hero-chip--guests">
                🎯 JB Expected Coming: <strong>{campusCounts.jbExpectedComing.toLocaleString()}</strong> /{' '}
                {(stats?.jbHeadcount ?? campusCounts.jbPax).toLocaleString()} seats (
                {campusCounts.jbPax > 0
                  ? Math.round((campusCounts.jbExpectedComing / campusCounts.jbPax) * 100)
                  : 0}
                %)
              </span>
              <span className="evang-hero-chip evang-hero-chip--gold">
                👑 Total Combined: <strong>{(stats?.totalCombinedHeadcount ?? 0).toLocaleString()}</strong> seats
              </span>
              {(stats?.jbTransportCount ?? 0) > 0 && (
                <button
                  type="button"
                  className="evang-hero-chip adm-hero-chip-btn"
                  onClick={() => setActiveTab('transport')}
                >
                  🚐 Transport: <strong>{stats?.jbTransportCount}</strong> seats
                </button>
              )}
              <span className="evang-hero-chip">
                ✅ Checked In: <strong>{(stats?.attendedHeadcount ?? 0).toLocaleString()}</strong>
              </span>
              <button
                type="button"
                className="evang-hero-chip adm-hero-chip-btn"
                onClick={() => setActiveTab('visits')}
              >
                📊 Page Visits: <strong>{(pageVisits?.totalVisits ?? 0).toLocaleString()}</strong> ({(pageVisits?.visitsToday ?? 0).toLocaleString()} today)
              </button>
              {(stats?.mergedArcadeLeadsCount ?? 0) > 0 && (
                <span className="evang-hero-chip adm-hero-chip--merged">
                  🕹️ {stats?.mergedArcadeLeadsCount}{' '}
                  {stats?.mergedArcadeLeadsCount === 1 ? 'arcade play' : 'arcade plays'} merged (no duplicates)
                </span>
              )}
            </div>
          )}
        </header>

      {/* Transport Coordinator 2-Tab Navigation (Follow-Up primary, Transport second) */}
      {isTransportCoordinator && (
        <nav className="adm-tabs adm-evang-tabs" aria-label="Follow-up and transport workspace tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={roshanTab === 'followup'}
            className={`adm-tab${roshanTab === 'followup' ? ' is-active' : ''}`}
            onClick={() => setRoshanTab('followup')}
          >
            <span>📋 Follow-Up List</span>
            <span className="adm-tab__count">
              {isFollowupUser && currentUser?.id
                ? (data?.records ?? []).filter((r) => r.assignedToMemberId === currentUser.id).length
                : (data?.records ?? []).length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={roshanTab === 'transport'}
            className={`adm-tab${roshanTab === 'transport' ? ' is-active' : ''}`}
            onClick={() => setRoshanTab('transport')}
          >
            <span>🚐 Transport Board</span>
            <span className="adm-tab__count">
              {(data?.records ?? []).filter((r) => r.campus === 'jb' && r.needsTransport).length}
            </span>
          </button>
        </nav>
      )}

      {/* Floating Glass & 24k Gold Workspace Navigation (full campaign staff only) */}
      {!isSgAdmin && !isFollowupUser && (
      <nav className="adm-tabs adm-evang-tabs" aria-label="Admin workspace sections" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'registrations'}
          className={`adm-tab${activeTab === 'registrations' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('registrations')}
        >
          <span>📋 Registrations</span>
          <span className="adm-tab__count">{stats?.totalUnifiedRecords ?? 0}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transport'}
          className={`adm-tab${activeTab === 'transport' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('transport')}
        >
          <span>🚐 Transport</span>
          <span className="adm-tab__count">
            {(data?.records ?? []).filter((r) => r.campus === 'jb' && r.needsTransport).length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'evangelism'}
          className={`adm-tab${activeTab === 'evangelism' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('evangelism')}
        >
          <span>🔥 Evangelism</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'homechurch'}
          className={`adm-tab${activeTab === 'homechurch' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('homechurch')}
        >
          <span>🏠 Home Church</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'visits'}
          className={`adm-tab${activeTab === 'visits' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('visits')}
        >
          <span>📊 Page Visits</span>
          <span className="adm-tab__count">{(pageVisits?.totalVisits ?? 0).toLocaleString()}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          className={`adm-tab${activeTab === 'settings' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <span>⚙️ Settings &amp; Backups</span>
          {deletedBackups.length > 0 && (
            <span className="adm-tab__count">{deletedBackups.length}</span>
          )}
        </button>
      </nav>
      )}

      {/* TAB: Transport Arrangement Board (Roshan & Admin) */}
      {effectiveTab === 'transport' && (
        <AdminTransportBoard
          records={data?.records ?? []}
          actorName={currentUser?.name || 'Roshan'}
          onUpdated={loadOverview}
          onExportContacts={() =>
            void handleVcfExport(vcfExportMeta.allUrl, 'my-assigned-contacts.vcf')
          }
          exportContactsCount={vcfExportMeta.allCount}
          exportBusy={vcfExportBusy}
        />
      )}

      {/* TAB: Page Visits & Analytics */}
      {effectiveTab === 'visits' && (
      <section className="card-panel admin-visits-panel" aria-labelledby="admin-visits-heading">
        <div className="admin-visits-panel__head">
          <div>
            <h2 id="admin-visits-heading" className="section-title">
              📊 Page Visits by Page
            </h2>
            <p className="muted-text">
              Live visit counts recorded across JB and Singapore campaign pages.
            </p>
          </div>
          <div className="admin-visits-panel__summary">
            <button
              type="button"
              className="btn btn--subtle btn--sm"
              onClick={onOpenTeamConsole}
            >
              <span>Open /team Arcade Analytics</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onOpenRegister}
            >
              <SparkleIcon size={14} />
              <span>Open /register</span>
            </button>
            {isAdminUser && (
              <button
                type="button"
                className="btn btn--sm admin-delete-btn"
                onClick={openResetModal}
              >
                <LockIcon size={13} />
                <span>Reset Visits &amp; Arcade Counts</span>
              </button>
            )}
          </div>
        </div>

        {resetFeedback && (
          <div className="admin-save-feedback" role="status" aria-live="polite">
            {resetFeedback}
          </div>
        )}

        <div className="admin-visits-table-wrap">
          <table className="admin-visits-table" aria-label="Page visits recorded per route">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col" className="admin-visits-table__num">Visits</th>
                <th scope="col" className="admin-visits-table__num">Unique</th>
                <th scope="col" className="admin-visits-table__num">Today</th>
                <th scope="col" className="admin-visits-table__bar-col">Traffic Share</th>
                <th scope="col">Last Visited</th>
              </tr>
            </thead>
            <tbody>
              {(pageVisits?.pages ?? []).map((row) => {
                const barPct =
                  row.totalVisits > 0 ? Math.max(4, Math.round((row.totalVisits / maxPageVisits) * 100)) : 0;
                return (
                  <tr key={row.pagePath}>
                    <td>
                      <div className="admin-visits-page-cell">
                        <code className="admin-visits-route">{row.pagePath}</code>
                        <span className="admin-visits-label">{row.label}</span>
                        {row.category === 'staff' && (
                          <span className="admin-visits-staff-tag">Staff</span>
                        )}
                      </div>
                    </td>
                    <td className="admin-visits-table__num">
                      <strong className="admin-visits-count">{row.totalVisits.toLocaleString()}</strong>
                    </td>
                    <td className="admin-visits-table__num">{row.uniqueVisitors.toLocaleString()}</td>
                    <td className="admin-visits-table__num">{row.visitsToday.toLocaleString()}</td>
                    <td className="admin-visits-table__bar-col">
                      <div className="admin-visits-bar" aria-hidden="true">
                        <div
                          className={`admin-visits-bar__fill${row.category === 'staff' ? ' admin-visits-bar__fill--staff' : ''}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="admin-visits-time">
                      {row.lastVisitedAt ? new Date(row.lastVisitedAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {/* TAB: Settings — Crown Target & Private Autofill Directory */}
      {effectiveTab === 'settings' && (
      <section className="card-panel admin-crown-config" aria-labelledby="crown-config-heading">
        <div className="admin-crown-config__grid">
          <div className="admin-crown-config__main">
            <h2 id="crown-config-heading" className="section-title">
              👑 King of Glory Final Full Crown Number (/present Settings)
            </h2>
            <p className="muted-text">
              Set the target soul count required for the Christmas Tree-themed Crown on{' '}
              <code>/present</code> to reach <strong>100% Full Crown</strong> from bottom to top.
            </p>

            <form onSubmit={handleSaveCrownTarget} className="admin-crown-form">
              <div className="admin-crown-form__row">
                <div className="form-field">
                  <label htmlFor="admin-crown-target-input" className="form-label">
                    Final Full Crown Target (Souls)
                  </label>
                  <div className="admin-crown-target-controls">
                    <input
                      id="admin-crown-target-input"
                      name="crownTargetSouls"
                      type="number"
                      min={1}
                      max={100000}
                      required
                      className="form-input admin-crown-target-input"
                      value={targetInput}
                      onChange={(e) =>
                        setTargetInput(Math.max(1, parseInt(e.target.value, 10) || 1))
                      }
                    />
                    <div className="admin-crown-presets" role="group" aria-label="Crown target presets">
                      {[100, 250, 500, 1000, 1500].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`btn btn--sm ${
                            targetInput === preset ? 'btn--primary' : 'btn--ghost'
                          }`}
                          onClick={() => setTargetInput(preset)}
                        >
                          {preset.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="admin-checkbox-row" htmlFor="admin-count-arcade">
                  <input
                    id="admin-count-arcade"
                    name="crownCountArcadeLeads"
                    type="checkbox"
                    checked={countArcadeInput}
                    onChange={(e) => setCountArcadeInput(e.target.checked)}
                  />
                  <span>
                    Include Street Arcade Game registrations alongside <code>/register</code> souls
                    in the Crown progress bar
                  </span>
                </label>
              </div>

              <div className="admin-zones-toggle-row">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-expanded={showZonesEditor}
                  onClick={() => setShowZonesEditor((v) => !v)}
                >
                  {showZonesEditor
                    ? 'Hide Home Church Zone Option List Editor'
                    : 'Customize Home Church Zone Option List (/register)'}
                </button>
              </div>

              {showZonesEditor && (
                <div className="form-field">
                  <label htmlFor="admin-zones-textarea" className="form-label">
                    Home Church Zones (One zone per line — displayed in /register dropdown)
                  </label>
                  <textarea
                    id="admin-zones-textarea"
                    name="churchZones"
                    rows={5}
                    className="form-input form-textarea"
                    value={zonesText}
                    onChange={(e) => setZonesText(e.target.value)}
                  />
                </div>
              )}

              <div className="admin-crown-form__actions">
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={savingCrown}
                >
                  <CrownIcon size={16} />
                  <span>{savingCrown ? 'Saving Crown Target…' : 'Save Final Full Crown Number'}</span>
                </button>
                {crownSaveMsg && (
                  <span className="admin-save-feedback" role="status" aria-live="polite">
                    {crownSaveMsg}
                  </span>
                )}
              </div>
            </form>
          </div>

          <div className="admin-crown-config__preview">
            <ChristmasCrownArt
              fillPercentage={crownStatus?.fillPercentage ?? 0}
              currentSouls={crownStatus?.totalProgressSouls ?? 0}
              targetSouls={targetInput}
              compact
            />
          </div>
        </div>
      </section>
      )}

      {/* Settings: Private Past JB Member Autofill Directory (/reserve) */}
      {effectiveTab === 'settings' && isAdminUser && showAutofillPanel && (
        <section className="card-panel admin-autofill-panel" aria-labelledby="admin-autofill-heading">
          <div className="admin-autofill-panel__head">
            <div>
              <h2 id="admin-autofill-heading" className="section-title">
                ⚡ /reserve Revival Conference Autofill Directory (Johor Bahru Only)
              </h2>
              <p className="muted-text">
                Privately stores only cleaned JB <strong>Name + Phone + Past Tickets/Seats</strong> in your server
                database so returning REVIVAL CONFERENCE attendees get instant name &amp; family seat autofill on{' '}
                <code>/reserve</code>. Emails, amounts, and other branches are discarded automatically; phone numbers
                are never exposed publicly.
              </p>
            </div>
            <div className="admin-autofill-panel__controls">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                aria-expanded={showDirImport}
                onClick={() => {
                  setShowDirImport((v) => !v);
                  setConfirmClearDir(false);
                }}
              >
                {showDirImport ? 'Hide CSV Uploader' : 'Import / Update JB CSV'}
              </button>
              {(dirStatus?.totalContacts ?? 0) > 0 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={dirBusy}
                  onClick={() => void handleClearMemberDirectory()}
                >
                  {confirmClearDir ? 'Click again to confirm wipe' : 'Purge Directory'}
                </button>
              )}
            </div>
          </div>

          <div className="admin-autofill-panel__meta">
            <span>
              Status:{' '}
              <strong>
                {dirStatus && dirStatus.totalContacts > 0
                  ? `${dirStatus.totalContacts} unique Johor Bahru contacts active`
                  : 'No past member directory loaded yet'}
              </strong>
            </span>
            {dirStatus?.lastImportedAt && (
              <span className="muted-text">
                Last updated: {new Date(dirStatus.lastImportedAt).toLocaleString()}
              </span>
            )}
          </div>

          {dirFeedback && (
            <div className="admin-save-feedback" role="status" aria-live="polite">
              {dirFeedback}
            </div>
          )}

          {showDirImport && (
            <form onSubmit={handleImportMemberDirectory} className="admin-crown-form">
              <div className="form-field">
                <label htmlFor="admin-dir-file" className="form-label">
                  Upload Excel (.xlsx) or CSV (.csv) — missing +60 prefixes &amp; duplicates are cleaned automatically
                </label>
                <input
                  id="admin-dir-file"
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="form-input"
                  onChange={(e) => void handleDirCsvFileSelected(e.target.files?.[0])}
                />
                {dirFileName && (
                  <span className="field-hint">Selected: {dirFileName}</span>
                )}
              </div>
              <div className="form-field">
                <label htmlFor="admin-dir-csv" className="form-label">
                  Or paste CSV rows directly (Name,Phone,Seats or full REVIVAL CONFERENCE export)
                </label>
                <textarea
                  id="admin-dir-csv"
                  rows={5}
                  className="form-input form-textarea"
                  placeholder="Name,Phone,Seats&#10;Andrew Kannan,+6585140508,2"
                  value={dirCsvDraft}
                  onChange={(e) => {
                    setDirCsvDraft(e.target.value);
                    if (dirXlsxBase64) setDirXlsxBase64('');
                  }}
                />
              </div>
              <div className="admin-crown-form__actions">
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={dirBusy || (!dirCsvDraft.trim() && !dirXlsxBase64)}
                >
                  {dirBusy ? 'Importing & Cleaning…' : 'Import JB Contacts'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* TAB: Registrations — Clean Mobile Workspace for Follow-Up Team, Full Console for Admin/SG Admin */}
      {effectiveTab === 'registrations' && isFollowupUser && (
        <FollowupWorkerList
          records={
            currentUser?.id
              ? (data?.records ?? []).filter((r) => r.assignedToMemberId === currentUser.id)
              : (data?.records ?? [])
          }
          loading={loading}
          followUpStage={followUpStage}
          onChangeFollowUpStage={setFollowUpStage}
          busyUid={busyUid}
          actionToast={actionToast}
          error={error}
          myContactsCount={vcfExportMeta.allCount}
          vcfExportBusy={vcfExportBusy}
          onExportMyContacts={() =>
            void handleVcfExport(vcfExportMeta.allUrl, 'my-assigned-contacts.vcf')
          }
          onSendCardAndWhatsApp={handleSendCardAndWhatsApp}
          onBuildWaUrl={(rec) => buildGuestFollowUpWhatsapp(rec).waUrl}
          onTrackWaTextClick={(rec) =>
            handleTrackWhatsappClick(rec, 'wa_text_click', followUpStage)
          }
          onTrackReminderClick={(rec) =>
            handleTrackWhatsappClick(rec, 'send_reminder_click', 'reminder_tmr')
          }
          onTrackWishesClick={(rec) =>
            handleTrackWhatsappClick(rec, 'send_wishes_click', 'christmas_wishes')
          }
          onUpdateOutcome={handleUpdateOutcome}
          onUpdateSeats={handleUpdateSeats}
          onSaveNote={handleSaveNoteText}
          onSaveTransport={handleSaveTransport}
        />
      )}

      {effectiveTab === 'registrations' && !isFollowupUser && (
      <div className="adm-reg-workspace">
        {/* Admin-Only Follow-Up Team Monitor & Auto-Split Deck */}
        {isAdminUser && data?.followupMonitor && (
          <section className="card-panel adm-fu-monitor" aria-labelledby="adm-fu-monitor-heading">
            <div className="adm-fu-monitor__head">
              <div>
                <h2 id="adm-fu-monitor-heading" className="section-title">
                  👥 Follow-Up Team Monitor
                  <span className="adm-count-chip">
                    {data.followupMonitor.unassignedJbGuestsCount} unassigned JB{' '}
                    {data.followupMonitor.unassignedJbGuestsCount === 1 ? 'guest' : 'guests'}
                  </span>
                </h2>
                <p className="adm-fu-monitor__sub">
                  Follow-Up &amp; Headcount Stage: track every Card + WA click, WhatsApp click, note, Coming / Not Coming update from all {data.followupMonitor.workers.length} team members in real time.
                </p>
              </div>
              <div className="adm-fu-monitor__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={assignBusy || data.followupMonitor.unassignedJbGuestsCount === 0}
                  onClick={() => void handleAutoSplitUnassigned()}
                >
                  <span>
                    ⚖️ Auto-Split Unassigned ({data.followupMonitor.unassignedJbGuestsCount})
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowActivityFeed((v) => !v)}
                >
                  <span>
                    📋 {showActivityFeed ? 'Hide' : 'Live'} Activity ({data.followupMonitor.recentActions.length})
                  </span>
                </button>
              </div>
            </div>

            {/* JB Headcount & Follow-Up Progress Breakdown */}
            {(() => {
              const totalJb = campusCounts.jbPax || 1;
              const comingPct = Math.round((campusCounts.jbExpectedComing / totalJb) * 100);
              const pendingPct = Math.round((campusCounts.jbPendingSeats / totalJb) * 100);
              const declinedPct = Math.round((campusCounts.jbDeclinedSeats / totalJb) * 100);
              return (
                <div className="adm-stage-meter" aria-label="Johor Bahru coming headcount progress">
                  <div className="adm-stage-meter__head">
                    <span>
                      🇲🇾 <b>JB Coming Headcount</b> — Members + /reserve Invited + Confirmed Guests
                    </span>
                    <strong className="adm-stage-meter__val">
                      {campusCounts.jbExpectedComing} / {campusCounts.jbPax} seats ({comingPct}%)
                    </strong>
                  </div>
                  <div className="adm-stage-meter__bar">
                    <div
                      className="adm-stage-seg adm-stage-seg--coming"
                      style={{ width: `${comingPct}%` }}
                      title={`Coming: ${campusCounts.jbExpectedComing} seats`}
                    />
                    <div
                      className="adm-stage-seg adm-stage-seg--pending"
                      style={{ width: `${pendingPct}%` }}
                      title={`Pending Follow-Up: ${campusCounts.jbPendingSeats} seats`}
                    />
                    <div
                      className="adm-stage-seg adm-stage-seg--declined"
                      style={{ width: `${declinedPct}%` }}
                      title={`Not Coming: ${campusCounts.jbDeclinedSeats} seats`}
                    />
                  </div>
                  <div className="adm-stage-meter__legend">
                    <span><i className="sw-dot sw-dot--coming" /> Coming: <b>{campusCounts.jbExpectedComing}</b> ({campusCounts.jbMembersComing} members · {campusCounts.jbInvitedComing} invited · {campusCounts.jbStreetConfirmed} confirmed)</span>
                    <span><i className="sw-dot sw-dot--pending" /> Pending: <b>{campusCounts.jbPendingSeats}</b></span>
                    <span><i className="sw-dot sw-dot--declined" /> Not Coming: <b>{campusCounts.jbDeclinedSeats}</b></span>
                  </div>
                </div>
              );
            })()}

            {/* Overall Follow-Up Team Progress Bar */}
            {(() => {
              const totalAssigned = data.followupMonitor.workers.reduce(
                (s, w) => s + w.assignedCount,
                0
              );
              const totalContacted = data.followupMonitor.workers.reduce(
                (s, w) => s + w.contactedCount,
                0
              );
              const totalComing = data.followupMonitor.workers.reduce(
                (s, w) => s + w.willComeCount,
                0
              );
              const totalComingSeats = data.followupMonitor.workers.reduce(
                (s, w) => s + w.willComeSeats,
                0
              );
              const totalRemSent = data.followupMonitor.workers.reduce(
                (s, w) => s + (w.reminderSentCount ?? 0),
                0
              );
              const totalWishesTarget = data.followupMonitor.workers.reduce(
                (s, w) => s + (w.wishesTargetCount ?? 0),
                0
              );
              const totalWishesSent = data.followupMonitor.workers.reduce(
                (s, w) => s + (w.wishesSentCount ?? 0),
                0
              );
              const overallContactPct =
                totalAssigned > 0 ? Math.round((totalContacted / totalAssigned) * 100) : 0;
              const overallComingPct =
                totalAssigned > 0 ? Math.round((totalComing / totalAssigned) * 100) : 0;
              const overallRemPct =
                totalComing > 0 ? Math.round((totalRemSent / totalComing) * 100) : 0;
              const overallWishesPct =
                totalWishesTarget > 0 ? Math.round((totalWishesSent / totalWishesTarget) * 100) : 0;
              return (
                <div className="adm-fu-overall-progress">
                  <div className="adm-fu-overall-item">
                    <div className="adm-fu-progress-row">
                      <span>
                        📊 Overall Team Contacted: <b>{totalContacted}/{totalAssigned}</b>
                      </span>
                      <strong>{overallContactPct}%</strong>
                    </div>
                    <div className="adm-fu-bar-track">
                      <div
                        className="adm-fu-bar-fill"
                        style={{ width: `${overallContactPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="adm-fu-overall-item">
                    <div className="adm-fu-progress-row">
                      <span>
                        ✅ Team Confirmed Coming: <b>{totalComing}/{totalAssigned}</b> ({totalComingSeats} seats)
                      </span>
                      <strong>{overallComingPct}%</strong>
                    </div>
                    <div className="adm-fu-bar-track">
                      <div
                        className="adm-fu-bar-fill adm-fu-bar-fill--gold"
                        style={{ width: `${overallComingPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="adm-fu-overall-item">
                    <div className="adm-fu-progress-row">
                      <span>
                        🔔 Team Reminders Sent: <b>{totalRemSent}/{totalComing}</b>
                      </span>
                      <strong>{overallRemPct}%</strong>
                    </div>
                    <div className="adm-fu-bar-track">
                      <div
                        className="adm-fu-bar-fill adm-fu-bar-fill--gold"
                        style={{ width: `${overallRemPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="adm-fu-overall-item">
                    <div className="adm-fu-progress-row">
                      <span>
                        🎄 Team Christmas Wishes: <b>{totalWishesSent}/{totalWishesTarget}</b>
                      </span>
                      <strong>{overallWishesPct}%</strong>
                    </div>
                    <div className="adm-fu-bar-track">
                      <div
                        className="adm-fu-bar-fill adm-fu-bar-fill--rose"
                        style={{ width: `${overallWishesPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="adm-fu-worker-grid">
              {data.followupMonitor.workers.map((worker) => {
                const isActiveFilter = assigneeFilter === String(worker.memberId);
                const pct =
                  worker.assignedCount > 0
                    ? Math.min(100, Math.round((worker.contactedCount / worker.assignedCount) * 100))
                    : 0;
                const comingPct =
                  worker.assignedCount > 0
                    ? Math.min(100, Math.round((worker.willComeCount / worker.assignedCount) * 100))
                    : 0;
                const declinedPct =
                  worker.assignedCount > 0
                    ? Math.min(
                        100 - comingPct,
                        Math.round((worker.declinedCount / worker.assignedCount) * 100)
                      )
                    : 0;
                const lastSeenIso =
                  worker.lastActionAt && worker.lastActionAt > worker.lastLoginAt
                    ? worker.lastActionAt
                    : worker.lastLoginAt;
                return (
                  <button
                    key={worker.memberId}
                    type="button"
                    className={`adm-fu-worker-card${isActiveFilter ? ' is-selected' : ''}`}
                    onClick={() =>
                      setAssigneeFilter(isActiveFilter ? 'ALL' : String(worker.memberId))
                    }
                  >
                    <div className="adm-fu-worker-card__top">
                      <strong>👤 {worker.name}</strong>
                      <span
                        className={`adm-fu-active-pill${lastSeenIso ? ' is-online' : ''}`}
                      >
                        {formatRelativeActive(lastSeenIso)}
                      </span>
                    </div>

                    <div className="adm-fu-progress-row">
                      <span>
                        Contacted: <b>{worker.contactedCount}/{worker.assignedCount}</b> ({pct}%)
                      </span>
                      <span>{worker.assignedSeats} seats</span>
                    </div>
                    <div className="adm-fu-bar-track" aria-hidden="true">
                      <div className="adm-fu-bar-fill" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="adm-fu-progress-row adm-fu-progress-row--coming">
                      <span>
                        Coming: <b>{worker.willComeCount}/{worker.assignedCount}</b> ({comingPct}%)
                        {worker.declinedCount > 0 && (
                          <span className="adm-fu-declined-inline">
                            {' '}· ❌ {worker.declinedCount}
                          </span>
                        )}
                      </span>
                      <span className="adm-fu-coming-seats">{worker.willComeSeats} seats</span>
                    </div>
                    <div className="adm-fu-bar-track adm-fu-bar-track--split" aria-hidden="true">
                      <div
                        className="adm-fu-bar-fill adm-fu-bar-fill--coming"
                        style={{ width: `${comingPct}%` }}
                      />
                      {declinedPct > 0 && (
                        <div
                          className="adm-fu-bar-fill adm-fu-bar-fill--declined"
                          style={{ width: `${declinedPct}%` }}
                        />
                      )}
                    </div>

                    <div className="adm-fu-worker-stats">
                      <span>🎟️ Card+WA: <b>{worker.cardWaClickedRecords}</b></span>
                      <span>💬 WA: <b>{worker.waTextClickedRecords}</b></span>
                      <span className="is-green">✅ Coming: <b>{worker.willComeCount}</b></span>
                      <span className="is-amber">
                        🔔 Rem: <b>{worker.reminderSentCount ?? 0}/{worker.willComeCount}</b>
                      </span>
                      <span className="is-rose">
                        🎄 Wishes: <b>{worker.wishesSentCount ?? 0}/{worker.wishesTargetCount ?? 0}</b>
                      </span>
                      <span>📝 Notes: <b>{worker.notesCount}</b></span>
                      {(() => {
                        let noWa = 0;
                        let unreach = 0;
                        for (const r of data?.records ?? []) {
                          if (r.assignedToMemberId !== worker.memberId) continue;
                          if (r.followupOutcome === 'no_whatsapp') noWa += 1;
                          if (r.followupOutcome === 'not_reachable') unreach += 1;
                        }
                        return (
                          <>
                            {noWa > 0 && (
                              <span className="is-warn">📵 No WA: <b>{noWa}</b></span>
                            )}
                            {unreach > 0 && (
                              <span className="is-warn">📴 Unreach: <b>{unreach}</b></span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </button>
                );
              })}
            </div>

            {showActivityFeed && (
              <div className="adm-fu-feed" role="region" aria-label="Recent Follow-Up Team Activity">
                <div className="adm-fu-feed__title">Live Follow-Up Activity Feed (Latest 50)</div>
                {data.followupMonitor.recentActions.length === 0 ? (
                  <p className="adm-fu-feed__empty">
                    No follow-up actions logged yet. As soon as Roshan, Paulina, or Jesse click Card + WA, add a note, or mark Will Be Coming, it appears here with exact timestamps.
                  </p>
                ) : (
                  <ul className="adm-fu-feed__list">
                    {data.followupMonitor.recentActions.map((act) => (
                      <li key={act.id} className="adm-fu-feed__item">
                        <span className="adm-fu-feed__time">
                          {new Date(act.createdAt).toLocaleString('en-MY', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                        <strong className="adm-fu-feed__actor">{act.actorName}</strong>
                        <span className="adm-fu-feed__desc">
                          {formatFollowupActionLabel(act.actionType, act.detail)} —{' '}
                          <b>{act.guestName}</b>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}

        {/* Shared Filters & Search Parchment Deck */}
        <section className="card-panel adm-filter-deck" aria-labelledby="admin-directory-heading">
          <div className="adm-reg-head">
            <div className="adm-reg-head__left">
              <h2 id="admin-directory-heading" className="section-title">
                {isFollowupUser
                  ? 'Assigned Guests to Follow Up'
                  : isSgAdmin
                    ? 'Singapore Registered List'
                    : 'Registered List'}
                <span className="adm-count-chip">
                  {filteredRecords.length} {filteredRecords.length === 1 ? 'entry' : 'entries'} ·{' '}
                  {filteredRecords.reduce((s, r) => s + r.memberCount, 0).toLocaleString()} seats
                </span>
              </h2>
              {/* Campus Panel Switcher: Both Panels / JB Only / SG Only (Admin only) */}
              {isAdminUser && (
                <div className="adm-campus-pills" role="group" aria-label="Show campus panels">
                  <button
                    type="button"
                    className={`adm-campus-pill${campusFilter === 'all' ? ' is-active' : ''}`}
                    onClick={() => setCampusFilter('all')}
                  >
                    Both Panels ({campusCounts.allPax})
                  </button>
                  <button
                    type="button"
                    className={`adm-campus-pill${campusFilter === 'jb' ? ' is-active' : ''}`}
                    onClick={() => setCampusFilter('jb')}
                  >
                    🇲🇾 Johor Bahru ({campusCounts.jbPax})
                  </button>
                  <button
                    type="button"
                    className={`adm-campus-pill${campusFilter === 'sg' ? ' is-active' : ''}`}
                    onClick={() => setCampusFilter('sg')}
                  >
                    🇸🇬 Singapore ({campusCounts.sgPax})
                  </button>
                </div>
              )}
            </div>

            <div className="adm-seg-switch" role="group" aria-label="List arrangement mode">
              <button
                type="button"
                className={`adm-seg-btn${arrangement === 'grouped' ? ' is-active' : ''}`}
                onClick={() => setArrangement('grouped')}
              >
                Grouped
              </button>
              <button
                type="button"
                className={`adm-seg-btn${arrangement === 'flat' ? ' is-active' : ''}`}
                onClick={() => setArrangement('flat')}
              >
                Newest First
              </button>
            </div>
          </div>

          {/* Clean Single-Toolbar Filter Bar */}
          <search className="adm-toolbar" aria-label="Filter registrations and guests">
            <div className="adm-role-pills" role="group" aria-label="Filter by attendee role">
              <button
                type="button"
                className={`adm-pill${roleFilter === 'all' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('all')}
              >
                <span>All</span>
                <b>{roleCounts.allPax}</b>
              </button>
              {!isSgAdmin && (
                <button
                  type="button"
                  className={`adm-pill adm-pill--member${roleFilter === 'church_member' ? ' is-active' : ''}`}
                  onClick={() => setRoleFilter('church_member')}
                >
                  <span>⛪ Members</span>
                  <b>{roleCounts.churchMemberPax}</b>
                </button>
              )}
              {!isSgAdmin && (
                <button
                  type="button"
                  className={`adm-pill adm-pill--invited${roleFilter === 'invited_guest' ? ' is-active' : ''}`}
                  onClick={() => setRoleFilter('invited_guest')}
                >
                  <span>✨ Invited</span>
                  <b>{roleCounts.invitedPax}</b>
                </button>
              )}
              <button
                type="button"
                className={`adm-pill adm-pill--direct${roleFilter === 'unassigned_newcomers' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('unassigned_newcomers')}
              >
                <span>🌱 Unassigned New Comers</span>
                <b>{roleCounts.unassignedNewcomers}</b>
              </button>
              <button
                type="button"
                className={`adm-pill adm-pill--direct${roleFilter === 'direct_no_inviter' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('direct_no_inviter')}
              >
                <span>🎯 No Invited By (/register)</span>
                <b>{roleCounts.directNoInviterPax}</b>
              </button>
              <button
                type="button"
                className={`adm-pill adm-pill--invited-reg${roleFilter === 'direct_invited' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('direct_invited')}
              >
                <span>🤝 Invited by - /register</span>
                <b>{roleCounts.directInvitedPax}</b>
              </button>
              <button
                type="button"
                className={`adm-pill adm-pill--direct${roleFilter === 'direct_guest' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('direct_guest')}
              >
                <span>{isSgAdmin ? '🎟️ /sgregister' : '🎟️ Direct RSVP'}</span>
                <b>{roleCounts.directPax}</b>
              </button>
              {!isSgAdmin && (
                <button
                  type="button"
                  className={`adm-pill${roleFilter === 'new_guests' ? ' is-active' : ''}`}
                  onClick={() => setRoleFilter('new_guests')}
                >
                  <span>All Guests</span>
                  <b>{roleCounts.newGuestsPax}</b>
                </button>
              )}
              {!isSgAdmin && (
                <button
                  type="button"
                  className={`adm-pill adm-pill--transport${roleFilter === 'needs_transport' ? ' is-active' : ''}`}
                  onClick={() => setRoleFilter('needs_transport')}
                >
                  <span>🚐 Transport</span>
                  <b>{roleCounts.transportPax}</b>
                </button>
              )}
              <button
                type="button"
                className={`adm-pill adm-pill--arcade${roleFilter === 'arcade_guest' ? ' is-active' : ''}`}
                onClick={() => setRoleFilter('arcade_guest')}
              >
                <span>{isSgAdmin ? '🕹️ /sggame' : '🕹️ Arcade'}</span>
                <b>{roleCounts.arcade}</b>
              </button>
              {!isSgAdmin && (
                <>
                  <button
                    type="button"
                    className={`adm-pill adm-pill--issue${attendanceFilter === 'no_whatsapp' ? ' is-active' : ''}`}
                    onClick={() =>
                      setAttendanceFilter(attendanceFilter === 'no_whatsapp' ? 'all' : 'no_whatsapp')
                    }
                  >
                    <span>📵 No WhatsApp</span>
                    <b>
                      {campusRecords.filter((r) => r.followupOutcome === 'no_whatsapp').length}
                    </b>
                  </button>
                  <button
                    type="button"
                    className={`adm-pill adm-pill--issue${attendanceFilter === 'not_reachable' ? ' is-active' : ''}`}
                    onClick={() =>
                      setAttendanceFilter(
                        attendanceFilter === 'not_reachable' ? 'all' : 'not_reachable'
                      )
                    }
                  >
                    <span>📴 Not Reachable</span>
                    <b>
                      {campusRecords.filter((r) => r.followupOutcome === 'not_reachable').length}
                    </b>
                  </button>
                </>
              )}
            </div>

            {/* Admin Assignee Filter Pills & Bulk Assign Bar */}
            {isAdminUser && (data?.followupTeam?.length ?? 0) > 0 && (
              <div className="adm-assignee-filter-row" role="group" aria-label="Filter by assigned follow-up person">
                <span className="adm-assignee-filter-row__label">👤 Assigned to:</span>
                <button
                  type="button"
                  className={`adm-pill${assigneeFilter === 'ALL' ? ' is-active' : ''}`}
                  onClick={() => setAssigneeFilter('ALL')}
                >
                  <span>All</span>
                </button>
                <button
                  type="button"
                  className={`adm-pill${assigneeFilter === 'UNASSIGNED' ? ' is-active' : ''}`}
                  onClick={() => setAssigneeFilter('UNASSIGNED')}
                >
                  <span>Unassigned</span>
                  <b>
                    {campusRecords.filter((r) => !r.assignedToMemberId).length}
                  </b>
                </button>
                {(data?.followupTeam ?? []).map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className={`adm-pill${assigneeFilter === String(member.id) ? ' is-active' : ''}`}
                    onClick={() => setAssigneeFilter(String(member.id))}
                  >
                    <span>{member.name}</span>
                    <b>
                      {campusRecords.filter((r) => r.assignedToMemberId === member.id).length}
                    </b>
                  </button>
                ))}
              </div>
            )}

            {isAdminUser && selectedUids.length > 0 && (
              <div className="adm-bulk-assign-bar" role="region" aria-label="Bulk assign selected guests">
                <strong>{selectedUids.length} selected</strong>
                <span>→ Assign to:</span>
                {(data?.followupTeam ?? []).map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className="btn btn--sm btn--primary"
                    disabled={assignBusy}
                    onClick={() => void handleBulkAssign(member.id)}
                  >
                    👤 {member.name}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  disabled={assignBusy}
                  onClick={() => void handleBulkAssign(null)}
                >
                  Unassign
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--ghost"
                  onClick={() => setSelectedUids([])}
                >
                  Clear
                </button>
              </div>
            )}

            <div className="adm-search-row">
              <div className="adm-search-field">
                <label htmlFor="admin-search-input" className="visually-hidden">
                  Search by name, phone, church member, zone, or code
                </label>
                <input
                  id="admin-search-input"
                  type="search"
                  placeholder={
                    isSgAdmin
                      ? 'Search Singapore guest name, phone, or notes…'
                      : 'Search name, phone, inviter, or notes…'
                  }
                  className="form-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <select
                id="admin-attendance-filter"
                aria-label="Filter by Christmas Attendance"
                className="form-input form-select adm-select"
                value={attendanceFilter}
                onChange={(e) => setAttendanceFilter(e.target.value as AttendanceFilter)}
              >
                <option value="all">All Attendance &amp; RSVP</option>
                <option value="rsvp_confirmed">✅ Will Be Coming (Confirmed)</option>
                <option value="rsvp_declined">❌ Not Coming (Declined)</option>
                <option value="no_whatsapp">📵 No WhatsApp</option>
                <option value="not_reachable">📴 Not Reachable</option>
                <option value="rsvp_unconfirmed">⏳ Pending Response</option>
                <option value="attended">🎟️ Checked In at Door</option>
                <option value="pending">🚪 Not Checked In</option>
              </select>

              {!isSgAdmin && (
                <select
                  id="admin-zone-filter"
                  aria-label="Filter by Zone or Source"
                  className="form-input form-select adm-select"
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                >
                  <option value="ALL">All Sources</option>
                  {availableZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </search>

          {/* Bilingual Follow-Up Stage Selector (applies to 🎟️ Card + WA & WA Text buttons) */}
          <div className="adm-followup-bar" role="group" aria-label="WhatsApp follow-up message template">
            <span className="adm-followup-bar__label">
              📲 Bilingual Follow-Up (EN + தமிழ்):
            </span>
            <div className="adm-followup-bar__pills">
              <button
                type="button"
                className={`adm-followup-pill${followUpStage === 'invite' ? ' is-active' : ''}`}
                onClick={() => setFollowUpStage('invite')}
              >
                🎟️ Invite + RSVP Link
              </button>
              <button
                type="button"
                className={`adm-followup-pill${followUpStage === 'confirm' ? ' is-active' : ''}`}
                onClick={() => setFollowUpStage('confirm')}
              >
                ✅ Seat Confirm
              </button>
              <button
                type="button"
                className={`adm-followup-pill${followUpStage === 'event_day' ? ' is-active' : ''}`}
                onClick={() => setFollowUpStage('event_day')}
              >
                🎄 Event Day + Map
              </button>
              {!isSgAdmin && (
                <button
                  type="button"
                  className={`adm-followup-pill${followUpStage === 'transport' ? ' is-active' : ''}`}
                  onClick={() => setFollowUpStage('transport')}
                >
                  🚐 Transport Pickup
                </button>
              )}
            </div>
            <span className="adm-followup-bar__hint">
              Tap <strong>🎟️ Card + WA</strong> on any row to attach their clean invitation card PNG with their bilingual WhatsApp message &amp; “Yes, I’m Coming!” link.
            </span>
          </div>

          {/* 1-Tap iPhone Contacts (.vcf) Export Bar */}
          <div className="adm-vcf-bar" role="group" aria-label="Export iPhone Contacts vCard">
            <span className="adm-vcf-bar__label">📇 iPhone Contacts (.vcf):</span>
            <div className="adm-followup-bar__pills">
              <button
                type="button"
                disabled={vcfExportBusy}
                onClick={() =>
                  void handleVcfExport(vcfExportMeta.allUrl, 'ccc-christmas-2026-contacts.vcf')
                }
                className="adm-vcf-pill adm-vcf-pill--primary"
              >
                <span>
                  {isFollowupUser
                    ? `Download My Assigned Contacts (${vcfExportMeta.allCount})`
                    : isSgAdmin
                      ? `Export All SG (${vcfExportMeta.allCount})`
                      : `Export All (${vcfExportMeta.allCount})`}
                </span>
              </button>
              {!isSgAdmin && !isFollowupUser && (
                <button
                  type="button"
                  disabled={vcfExportBusy}
                  onClick={() =>
                    void handleVcfExport(
                      vcfExportMeta.guestsOnlyUrl,
                      'ccc-christmas-2026-guests-only.vcf'
                    )
                  }
                  className="adm-vcf-pill"
                >
                  <span>Guests Only - G &amp; - I ({vcfExportMeta.guestsOnlyCount})</span>
                </button>
              )}
              {vcfExportMeta.isFiltered && (
                <button
                  type="button"
                  disabled={vcfExportBusy}
                  onClick={() =>
                    void handleVcfExport(
                      vcfExportMeta.filteredUrl,
                      'ccc-christmas-2026-filtered.vcf'
                    )
                  }
                  className="adm-vcf-pill"
                >
                  <span>Current Filter ({vcfExportMeta.filteredCount})</span>
                </button>
              )}
            </div>
            <span className="adm-followup-bar__hint">
              Tags: <strong>Name - G</strong> (Direct &amp; Arcade) · <strong>Name - I</strong> (Invited) · <strong>Name - B</strong> (Member).{' '}
              <strong>iPhone tip:</strong> Tap <em>Share → Contacts → Add All</em> (or upload to <strong>icloud.com/contacts</strong>) — tapping the file preview alone only shows contact #1!
            </span>
          </div>

          {actionToast && (
            <div className="admin-save-feedback" role="status" aria-live="polite">
              {actionToast}
            </div>
          )}

          {error && (
            <div className="alert-error" role="alert">
              {error}
            </div>
          )}
        </section>

        {/* Split Results: Panel 1 (Johor Bahru) & Panel 2 (Singapore) */}
        <div className="adm-split-panels">
          {(effectiveCampusFilter === 'all' || effectiveCampusFilter === 'jb') && (
            <section
              ref={jbPanelRef}
              className="card-panel admin-directory-panel adm-campus-panel adm-campus-panel--jb"
              aria-labelledby="adm-jb-panel-heading"
            >
              <div className="adm-campus-panel__head">
                <div>
                  <span className="adm-campus-panel__eyebrow adm-campus-panel__eyebrow--jb">
                    🇲🇾 JOHOR BAHRU · THU 24 DEC · MENARA ZURICH
                  </span>
                  <h2 id="adm-jb-panel-heading" className="adm-campus-panel__title">
                    Johor Bahru Registrations
                  </h2>
                </div>
                <div className="adm-campus-panel__badges">
                  <span className="adm-campus-panel__seat-pill adm-campus-panel__seat-pill--jb">
                    <strong>{jbFilteredSeats.toLocaleString()}</strong>{' '}
                    {jbFilteredSeats === 1 ? 'Seat' : 'Seats'}
                  </span>
                  <span className="adm-campus-panel__entry-pill">
                    {jbFilteredRecords.length}{' '}
                    {jbFilteredRecords.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
              </div>

              {renderCampusTable(
                jbDisplayItems,
                'jb',
                'No matching Johor Bahru registrations.',
                'Share /reserve with church members or /register with guests, or clear your active filters.'
              )}
            </section>
          )}

          {canSeeSingapore && (effectiveCampusFilter === 'all' || effectiveCampusFilter === 'sg') && (
            <section
              ref={sgPanelRef}
              className="card-panel admin-directory-panel adm-campus-panel adm-campus-panel--sg"
              aria-labelledby="adm-sg-panel-heading"
            >
              <div className="adm-campus-panel__head">
                <div>
                  <span className="adm-campus-panel__eyebrow adm-campus-panel__eyebrow--sg">
                    🇸🇬 SINGAPORE · SAT 19 DEC · YUANJU WELLNESS
                  </span>
                  <h2 id="adm-sg-panel-heading" className="adm-campus-panel__title">
                    Singapore Registrations
                  </h2>
                </div>
                <div className="adm-campus-panel__badges">
                  <span className="adm-campus-panel__seat-pill adm-campus-panel__seat-pill--sg">
                    <strong>{sgFilteredSeats.toLocaleString()}</strong>{' '}
                    {sgFilteredSeats === 1 ? 'Seat' : 'Seats'}
                  </span>
                  <span className="adm-campus-panel__entry-pill">
                    {sgFilteredRecords.length}{' '}
                    {sgFilteredRecords.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
              </div>

              {renderCampusTable(
                sgDisplayItems,
                'sg',
                'No matching Singapore registrations.',
                'Share /sgregister or /sggame with Singapore guests, or clear your active filters.'
              )}
            </section>
          )}
        </div>
      </div>
      )}

      {/* TAB: Settings — Deleted Records Backup Log + Autofill Directory Toggle */}
      {effectiveTab === 'settings' && (
      <section className="card-panel admin-backup-panel" aria-labelledby="admin-backup-heading">
        <div className="admin-backup-panel__head">
          <div>
            <h2 id="admin-backup-heading" className="section-title">
              🗂️ Deleted Records Backup ({deletedBackups.length})
            </h2>
            <p className="muted-text">
              Every deleted registration or guest is automatically archived here in your database as a backup.
            </p>
          </div>
          <div className="admin-autofill-panel__controls">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-expanded={showDeletedBackups}
              onClick={() => setShowDeletedBackups((v) => !v)}
            >
              {showDeletedBackups
                ? 'Hide Deleted Backups'
                : `View Deleted Backups (${deletedBackups.length})`}
            </button>
            {isAdminUser && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-expanded={showAutofillPanel}
                onClick={() => setShowAutofillPanel((v) => !v)}
              >
                {showAutofillPanel ? 'Hide Autofill Directory' : '⚡ Autofill Directory'}
              </button>
            )}
          </div>
        </div>

        {showDeletedBackups && (
          deletedBackups.length === 0 ? (
            <div className="admin-empty-state" role="status">
              <strong>No deleted records yet.</strong>
              <span>When any entry is deleted, its full backup copy will appear here automatically.</span>
            </div>
          ) : (
            <div className="admin-visits-table-wrap">
              <table className="admin-visits-table" aria-label="Archived deleted records backup">
                <thead>
                  <tr>
                    <th scope="col">Role &amp; Name</th>
                    <th scope="col">Phone</th>
                    <th scope="col" className="admin-visits-table__num">Seats</th>
                    <th scope="col">Invited By / Zone</th>
                    <th scope="col">Deleted By &amp; Time</th>
                  </tr>
                </thead>
                <tbody>
                  {deletedBackups.map((bk) => {
                    const roleMeta = getRoleBadgeMeta(bk.personType);
                    return (
                      <tr key={bk.id}>
                        <td>
                          <div className="admin-visits-page-cell">
                            <span className={roleMeta.className}>{roleMeta.label}</span>
                            <strong>{bk.soulName}</strong>
                          </div>
                        </td>
                        <td>{bk.soulPhone || '—'}</td>
                        <td className="admin-visits-table__num">
                          <strong>{bk.memberCount}</strong>
                        </td>
                        <td>
                          {bk.memberName || '—'}
                          {bk.churchZone ? ` · ${bk.churchZone}` : ''}
                        </td>
                        <td className="admin-visits-time">
                          {bk.deletedBy} ·{' '}
                          {bk.deletedAt
                            ? new Date(bk.deletedAt).toLocaleString('en-MY', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>
      )}

      {/* TAB: Christmas @ Home Church (Selesa Jaya) Newcomers */}
      {effectiveTab === 'homechurch' && <AdminHomeChurchPanel isAdminUser={isAdminUser} />}

      {/* TAB: Christmas Evangelism Slots & Volunteers Manager */}
      {effectiveTab === 'evangelism' && <AdminEvangelismPanel isAdminUser={isAdminUser} />}

      {/* Password-Protected Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeleteModal();
          }}
        >
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-delete-modal-title"
          >
            <div className="admin-modal__head">
              <div className="admin-modal__title-wrap">
                <span className="admin-modal__lock" aria-hidden="true">
                  <LockIcon size={18} />
                </span>
                <h2 id="admin-delete-modal-title" className="admin-modal__title">
                  Confirm Permanent Delete
                </h2>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-label="Close delete confirmation"
                disabled={deleteBusy}
                onClick={closeDeleteModal}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <p className="admin-modal__desc">
              This removes the entry from the live registered list and updates the headcount. A full
              backup copy is automatically saved in <strong>Deleted Records Backup</strong>.
            </p>

            <div className="admin-modal__target">
              <div className="admin-modal__target-head">
                <span className={getRoleBadgeMeta(deleteTarget.personType).className}>
                  {getRoleBadgeMeta(deleteTarget.personType).label}
                </span>
                <strong>{deleteTarget.soulName}</strong>
              </div>
              <span className="muted-text">
                {deleteTarget.memberCount} {deleteTarget.memberCount === 1 ? 'seat' : 'seats'} ·{' '}
                {deleteTarget.soulPhone || 'No phone'}
              </span>
            </div>

            <form onSubmit={handleConfirmDelete} className="admin-modal__form">
              <div className="form-field">
                <label htmlFor="admin-delete-passcode" className="form-label">
                  Admin Password / PIN
                </label>
                <input
                  ref={deleteInputRef}
                  id="admin-delete-passcode"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="form-input"
                  placeholder="Enter your Admin PIN or personal Admin Passcode"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    if (deleteError) setDeleteError('');
                  }}
                />
              </div>

              {deleteError && (
                <div className="alert-error" role="alert">
                  {deleteError}
                </div>
              )}

              <div className="admin-modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={deleteBusy}
                  onClick={closeDeleteModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn admin-delete-confirm-btn"
                  disabled={deleteBusy}
                >
                  <LockIcon size={15} />
                  <span>{deleteBusy ? 'Deleting…' : 'Verify & Delete Permanently'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password-Protected Reset Visits & Arcade Counts Modal */}
      {showResetModal && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeResetModal();
          }}
        >
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reset-modal-title"
          >
            <div className="admin-modal__head">
              <div className="admin-modal__title-wrap">
                <span className="admin-modal__lock" aria-hidden="true">
                  <LockIcon size={18} />
                </span>
                <h2 id="admin-reset-modal-title" className="admin-modal__title">
                  Reset Visits &amp; Arcade Counts
                </h2>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-label="Close reset confirmation"
                disabled={resetBusy}
                onClick={closeResetModal}
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <p className="admin-modal__desc">
              Use this before launching evangelism to clear all testing stats back to{' '}
              <strong>0</strong>:
            </p>

            <div className="admin-modal__target">
              <strong>Will be reset to 0:</strong>
              <span className="muted-text">
                • Page visits (<code>/</code>, <code>/register</code>, <code>/reserve</code>)
                <br />• Arcade game play counts &amp; high-score leaderboards
                <br />• Street arcade click &amp; view analytics
              </span>
              <strong style={{ color: '#15803d', marginTop: '0.35rem' }}>
                Safe &amp; kept untouched:
              </strong>
              <span className="muted-text">
                All Church Member &amp; Guest registrations, attendance check-ins, and settings stay
                intact.
              </span>
            </div>

            <form onSubmit={handleConfirmResetMetrics} className="admin-modal__form">
              <div className="form-field">
                <label htmlFor="admin-reset-passcode" className="form-label">
                  Admin Password / PIN
                </label>
                <input
                  ref={resetInputRef}
                  id="admin-reset-passcode"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="form-input"
                  placeholder="Enter your Admin PIN or personal Admin Passcode"
                  value={resetPassword}
                  onChange={(e) => {
                    setResetPassword(e.target.value);
                    if (resetError) setResetError('');
                  }}
                />
              </div>

              {resetError && (
                <div className="alert-error" role="alert">
                  {resetError}
                </div>
              )}

              <div className="admin-modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={resetBusy}
                  onClick={closeResetModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn admin-delete-confirm-btn"
                  disabled={resetBusy}
                >
                  <LockIcon size={15} />
                  <span>{resetBusy ? 'Resetting…' : 'Verify & Reset to 0'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
