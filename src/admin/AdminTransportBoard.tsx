import { useMemo, useState } from 'react';
import {
  MEMBER_SELF_NOTE,
  MEMBER_SOUL_NOTE,
  type AdminUnifiedRecord,
  type GuestFollowupOutcome,
  type TransportArrangementStatus,
} from '../types.ts';
import { patchFollowupRecord, recordFollowupAction } from '../lib/api.ts';
import { formatPhoneWithPrefix, normalizeDialDigits } from '../lib/phoneFormat.ts';
import { CheckCircleIcon, CopyIcon, DownloadIcon, WhatsAppIcon } from '../components/Icons.tsx';

interface AdminTransportBoardProps {
  records: ReadonlyArray<AdminUnifiedRecord>;
  actorName: string;
  onUpdated: () => Promise<void>;
  onExportContacts?: () => void;
  exportContactsCount?: number;
  exportBusy?: boolean;
}

interface TransportDraft {
  pickupArea: string;
  transportPickupTime: string;
  transportDriver: string;
  transportStatus: TransportArrangementStatus;
  notes: string;
}

type StatusFilter = 'all' | TransportArrangementStatus;
type ViewMode = 'table' | 'cards';

const TIME_PRESETS = ['6:00 PM', '6:15 PM', '6:30 PM', '6:45 PM', '7:00 PM'] as const;
const DRIVER_PRESETS = ['Jesse', 'AK', 'Roshan', 'Church Van'] as const;
const UNASSIGNED_DRIVER_KEY = '__unassigned__';
const OTHER_DRIVER_SENTINEL = '__other__';

const STATUS_META: Record<
  TransportArrangementStatus,
  { label: string; short: string; className: string }
> = {
  pending: {
    label: '⏳ Needs Arrangement',
    short: 'Needs Arrangement',
    className: 'adm-tr-status--pending',
  },
  arranged: {
    label: '🚐 Pickup Arranged',
    short: 'Arranged',
    className: 'adm-tr-status--arranged',
  },
  confirmed: {
    label: '✅ Guest Confirmed Pickup',
    short: 'Confirmed',
    className: 'adm-tr-status--confirmed',
  },
  picked_up: {
    label: '🎉 Picked Up / Arrived',
    short: 'Picked Up',
    className: 'adm-tr-status--picked',
  },
};

function isRecComing(r: AdminUnifiedRecord): boolean {
  return r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed';
}

function isRecDeclined(r: AdminUnifiedRecord): boolean {
  return r.followupOutcome === 'declined' || r.rsvpStatus === 'declined';
}

function cleanTransportNote(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === MEMBER_SELF_NOTE || trimmed === MEMBER_SOUL_NOTE) return '';
  return trimmed;
}

function hasNamedInviter(memberName: string): boolean {
  return Boolean(
    memberName &&
      memberName !== 'Self sign-up (invitation card)' &&
      memberName !== 'Church Member Self Sign-Up' &&
      memberName !== 'Singapore Guest Self Sign-Up'
  );
}

function driverBadgeIcon(name: string): string {
  return name.toLowerCase().includes('van') ? '🚐' : '🚗';
}

function hasDraftChanges(rec: AdminUnifiedRecord, draft: TransportDraft): boolean {
  const baseStatus = rec.transportStatus || 'pending';
  return (
    draft.pickupArea.trim() !== (rec.pickupArea || rec.address || '').trim() ||
    draft.transportPickupTime.trim() !== (rec.transportPickupTime || '').trim() ||
    draft.transportDriver.trim() !== (rec.transportDriver || '').trim() ||
    draft.transportStatus !== baseStatus ||
    draft.notes.trim() !== cleanTransportNote(rec.notes)
  );
}

function buildSavePayload(rec: AdminUnifiedRecord, draft: TransportDraft) {
  let nextStatus = draft.transportStatus;
  if (
    nextStatus === 'pending' &&
    (draft.transportPickupTime.trim() || draft.transportDriver.trim())
  ) {
    nextStatus = 'arranged';
  }
  const baseCleanNote = cleanTransportNote(rec.notes);
  const nextNote = draft.notes.trim();
  return {
    needsTransport: true,
    pickupArea: draft.pickupArea.trim(),
    transportPickupTime: draft.transportPickupTime.trim(),
    transportDriver: draft.transportDriver.trim(),
    transportStatus: nextStatus,
    ...(nextNote !== baseCleanNote ? { notes: nextNote } : {}),
  };
}

function buildPickupWhatsappUrl(rec: AdminUnifiedRecord, draft: TransportDraft): string {
  const digits = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
  const cleanName = rec.soulName.trim() || 'Friend';
  const pickupPoint = (draft.pickupArea || rec.pickupArea || rec.address || 'your pickup point').trim();
  const pickupTime = (draft.transportPickupTime || rec.transportPickupTime || 'TBA (we will confirm shortly)').trim();
  const driver = (draft.transportDriver || rec.transportDriver || 'Our Church Transport Team').trim();
  const seats = Math.max(1, rec.memberCount || 1);

  const lines = [
    `Hi ${cleanName}! 🎄🚐`,
    ``,
    `Your *Christmas Eve Celebration* transport has been arranged!`,
    ``,
    `📅 *Thu, 24 Dec 2026* (Service starts 7:30 PM)`,
    `📍 *Pickup Point:* ${pickupPoint}`,
    `⏰ *Pickup Time:* ${pickupTime}`,
    `🚗 *Driver / Vehicle:* ${driver}`,
    `🎟️ *Seats:* ${seats} ${seats === 1 ? 'person' : 'people'}`,
    ``,
    `Please be ready 5 minutes earlier. Reply *OK* to confirm! ❤️`,
    ``,
    `---`,
    `வணக்கம் ${cleanName}! உங்கள் கிறிஸ்துமஸ் கொண்டாட்டப் போக்குவரத்து ஏற்பாடு செய்யப்பட்டுள்ளது:`,
    `📍 *இடம்:* ${pickupPoint}`,
    `⏰ *நேரம்:* ${pickupTime}`,
    `🚗 *ஓட்டுநர்:* ${driver}`,
    `தயவுசெய்து 5 நிமிடம் முன்பாகத் தயாராக இருங்கள்! ❤️`,
  ];

  const msg = encodeURIComponent(lines.join('\n'));
  return digits ? `https://wa.me/${digits}?text=${msg}` : `https://wa.me/?text=${msg}`;
}

export function AdminTransportBoard({
  records,
  actorName,
  onUpdated,
  onExportContacts,
  exportContactsCount,
  exportBusy,
}: AdminTransportBoardProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, TransportDraft>>({});
  const [customDriverUids, setCustomDriverUids] = useState<Record<string, boolean>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const transportRecords = useMemo(() => {
    const list = records.filter((r) => r.campus === 'jb' && Boolean(r.needsTransport));
    const statusOrder: Record<TransportArrangementStatus, number> = {
      pending: 0,
      arranged: 1,
      confirmed: 2,
      picked_up: 3,
    };
    const rsvpTier = (r: AdminUnifiedRecord): number => {
      if (isRecComing(r)) return 0; // Coming FIRST!
      if (isRecDeclined(r)) return 2; // Declined LAST
      return 1;
    };
    return list.sort((a, b) => {
      const ra = rsvpTier(a);
      const rb = rsvpTier(b);
      if (ra !== rb) return ra - rb;
      const sa = statusOrder[a.transportStatus || 'pending'];
      const sb = statusOrder[b.transportStatus || 'pending'];
      if (sa !== sb) return sa - sb;
      const ta = (a.transportPickupTime || 'ZZZ').localeCompare(b.transportPickupTime || 'ZZZ');
      if (ta !== 0) return ta;
      return a.soulName.localeCompare(b.soulName);
    });
  }, [records]);

  const getDraft = (rec: AdminUnifiedRecord): TransportDraft => {
    const existing = drafts[rec.uid];
    if (existing) return existing;
    return {
      pickupArea: rec.pickupArea || rec.address || '',
      transportPickupTime: rec.transportPickupTime || '',
      transportDriver: rec.transportDriver || '',
      transportStatus: rec.transportStatus || 'pending',
      notes: cleanTransportNote(rec.notes),
    };
  };

  const setDraftField = <K extends keyof TransportDraft>(
    rec: AdminUnifiedRecord,
    key: K,
    value: TransportDraft[K]
  ) => {
    const cur = getDraft(rec);
    setDrafts((prev) => ({
      ...prev,
      [rec.uid]: { ...cur, [key]: value },
    }));
  };

  const driverOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const preset of DRIVER_PRESETS) {
      seen.set(preset.toLowerCase(), preset);
    }
    for (const r of transportRecords) {
      const saved = (r.transportDriver || '').trim();
      if (saved && !seen.has(saved.toLowerCase())) {
        seen.set(saved.toLowerCase(), saved);
      }
    }
    return [...seen.values()];
  }, [transportRecords]);

  const driverLoadSummary = useMemo(() => {
    const buckets = new Map<string, { label: string; stops: number; seats: number }>();
    for (const preset of DRIVER_PRESETS) {
      buckets.set(preset.toLowerCase(), { label: preset, stops: 0, seats: 0 });
    }
    let unassignedStops = 0;
    let unassignedSeats = 0;
    for (const r of transportRecords) {
      const d = (r.transportDriver || '').trim();
      if (!d) {
        unassignedStops += 1;
        unassignedSeats += r.memberCount;
      } else {
        const key = d.toLowerCase();
        const cur = buckets.get(key) ?? { label: d, stops: 0, seats: 0 };
        cur.stops += 1;
        cur.seats += r.memberCount;
        buckets.set(key, cur);
      }
    }
    const assigned = [...buckets.entries()]
      .filter(([, v]) => DRIVER_PRESETS.some((p) => p.toLowerCase() === v.label.toLowerCase()) || v.stops > 0)
      .map(([key, v]) => ({ key, ...v }));
    return { assigned, unassignedStops, unassignedSeats };
  }, [transportRecords]);

  const counts = useMemo(() => {
    let totalSeats = 0;
    let pending = 0;
    let pendingSeats = 0;
    let arranged = 0;
    let confirmed = 0;
    let pickedUp = 0;

    for (const r of transportRecords) {
      totalSeats += r.memberCount;
      const st = r.transportStatus || 'pending';
      if (st === 'pending') {
        pending += 1;
        pendingSeats += r.memberCount;
      } else if (st === 'arranged') {
        arranged += 1;
      } else if (st === 'confirmed') {
        confirmed += 1;
      } else {
        pickedUp += 1;
      }
    }

    return {
      totalCount: transportRecords.length,
      totalSeats,
      pending,
      pendingSeats,
      arranged,
      confirmed,
      pickedUp,
    };
  }, [transportRecords]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transportRecords.filter((r) => {
      const st = r.transportStatus || 'pending';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      const dLower = (r.transportDriver || '').trim().toLowerCase();
      if (driverFilter === UNASSIGNED_DRIVER_KEY && dLower !== '') return false;
      if (driverFilter !== 'all' && driverFilter !== UNASSIGNED_DRIVER_KEY && dLower !== driverFilter) {
        return false;
      }
      if (q) {
        const hay = [
          r.soulName,
          r.soulPhone,
          r.pickupArea || '',
          r.address || '',
          r.transportPickupTime || '',
          r.transportDriver || '',
          r.memberName || '',
          r.assignedToName || '',
          r.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transportRecords, statusFilter, driverFilter, searchQuery]);

  const dirtyRows = useMemo(
    () => transportRecords.filter((r) => hasDraftChanges(r, getDraft(r))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transportRecords, drafts]
  );

  const clearDraftsForUids = (uids: string[]) => {
    setDrafts((prev) => {
      const copy = { ...prev };
      for (const uid of uids) delete copy[uid];
      return copy;
    });
    setCustomDriverUids((prev) => {
      const copy = { ...prev };
      for (const uid of uids) delete copy[uid];
      return copy;
    });
  };

  const handleQuickStatusChange = async (
    rec: AdminUnifiedRecord,
    nextStatus: TransportArrangementStatus
  ) => {
    if ((rec.transportStatus || 'pending') === nextStatus) return;
    setDraftField(rec, 'transportStatus', nextStatus);
    setBusyUid(rec.uid);
    setError('');
    setToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        needsTransport: true,
        transportStatus: nextStatus,
      });
      await onUpdated();
      setToast(`✅ ${rec.soulName} → ${STATUS_META[nextStatus].short}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update pickup status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveArrangement = async (rec: AdminUnifiedRecord) => {
    const draft = getDraft(rec);
    setBusyUid(rec.uid);
    setError('');
    setToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, buildSavePayload(rec, draft));
      clearDraftsForUids([rec.uid]);
      await onUpdated();
      setToast(
        `🚐 Saved ${rec.soulName}${draft.transportDriver ? ` (${draft.transportDriver})` : ''}${draft.transportPickupTime ? ` · ${draft.transportPickupTime}` : ''}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transport arrangement.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveAllEdited = async () => {
    if (dirtyRows.length === 0) return;
    setSavingAll(true);
    setError('');
    setToast('');
    const savedUids: string[] = [];
    try {
      for (const rec of dirtyRows) {
        const draft = getDraft(rec);
        await patchFollowupRecord(rec.source, rec.recordId, buildSavePayload(rec, draft));
        savedUids.push(rec.uid);
      }
      clearDraftsForUids(savedUids);
      await onUpdated();
      setToast(
        `💾 Saved ${savedUids.length} ${savedUids.length === 1 ? 'transport row' : 'transport rows'}!`
      );
    } catch (err) {
      clearDraftsForUids(savedUids);
      setError(
        err instanceof Error
          ? `${err.message}${savedUids.length > 0 ? ` (${savedUids.length} saved before error)` : ''}`
          : 'Unable to save all transport edits.'
      );
      if (savedUids.length > 0) await onUpdated();
    } finally {
      setSavingAll(false);
    }
  };

  const handleRemoveTransport = async (rec: AdminUnifiedRecord) => {
    const ok = window.confirm(
      `Remove transport tag from ${rec.soulName}? (Use this only if they are coming on their own.)`
    );
    if (!ok) return;
    setBusyUid(rec.uid);
    setError('');
    setToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        needsTransport: false,
        pickupArea: '',
        transportPickupTime: '',
        transportDriver: '',
        transportStatus: 'pending',
      });
      clearDraftsForUids([rec.uid]);
      await onUpdated();
      setToast(`Removed transport request for ${rec.soulName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove transport tag.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleWillCome = async (rec: AdminUnifiedRecord) => {
    const isWillCome = isRecComing(rec);
    const nextOutcome: GuestFollowupOutcome = isWillCome ? 'needs_transport' : 'will_come';
    setBusyUid(rec.uid);
    setError('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, {
        followupOutcome: nextOutcome,
      });
      await onUpdated();
      setToast(
        nextOutcome === 'will_come'
          ? `✅ Marked ${rec.soulName} as Will Be Coming!`
          : `Updated ${rec.soulName} back to Needs Transport.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update attendance confirmation.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleUpdateSeats = async (rec: AdminUnifiedRecord, nextSeats: number) => {
    const clamped = Math.min(50, Math.max(1, Math.round(nextSeats)));
    if (clamped === rec.memberCount) return;
    setBusyUid(rec.uid);
    setError('');
    setToast('');
    try {
      await patchFollowupRecord(rec.source, rec.recordId, { seats: clamped });
      await onUpdated();
      setToast(`🎟️ Updated ${rec.soulName} to ${clamped} ${clamped === 1 ? 'seat' : 'seats'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update seat count.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleTrackPickupWa = async (rec: AdminUnifiedRecord, draft: TransportDraft) => {
    try {
      await recordFollowupAction({
        source: rec.source,
        recordId: rec.recordId,
        actionType: 'wa_text_click',
        detail: `transport pickup (${draft.transportPickupTime || 'TBA'})`,
      });
      await onUpdated();
    } catch {
      // Allow WhatsApp to open even if tracking fails transiently
    }
  };

  const handleCopyDispatchSheet = async () => {
    if (transportRecords.length === 0) {
      setToast('No transport requests to copy yet.');
      return;
    }

    const byDriver = new Map<string, AdminUnifiedRecord[]>();
    for (const r of transportRecords) {
      const driverKey = (r.transportDriver || '').trim() || '⏳ Unassigned Driver';
      const list = byDriver.get(driverKey) ?? [];
      list.push(r);
      byDriver.set(driverKey, list);
    }

    const lines: string[] = [
      `🚐 *CCCJB CHRISTMAS EVE TRANSPORT DISPATCH*`,
      `📅 Thu, 24 Dec 2026 · Arrive Menara Zurich Lvl 8 by 7:15 PM`,
      `👥 Total: ${counts.totalCount} pickups · ${counts.totalSeats} seats`,
      `Coordinator: ${actorName}`,
      ``,
    ];

    for (const [driver, guests] of byDriver.entries()) {
      const driverSeats = guests.reduce((s, g) => s + g.memberCount, 0);
      lines.push(`🚗 *${driver}* (${guests.length} stops · ${driverSeats} pax)`);
      guests
        .slice()
        .sort((a, b) =>
          (a.transportPickupTime || 'ZZZ').localeCompare(b.transportPickupTime || 'ZZZ')
        )
        .forEach((g, idx) => {
          const time = g.transportPickupTime || 'Time TBA';
          const area = g.pickupArea || g.address || 'Location TBA';
          const status = STATUS_META[g.transportStatus || 'pending'].short;
          const cleanNote = cleanTransportNote(g.notes);
          lines.push(
            `${idx + 1}. *${g.soulName}* (${g.memberCount} pax) — ${g.soulPhone}\n   ⏰ ${time} · 📍 ${area} [${status}]${cleanNote ? `\n   📝 ${cleanNote}` : ''}`
          );
        });
      lines.push('');
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setToast(`📋 Copied full Driver Dispatch Sheet (${counts.totalCount} stops · ${counts.totalSeats} seats) — paste straight into WhatsApp!`);
    } catch {
      setError('Could not copy to clipboard on this browser.');
    }
  };

  /** Shared Jesse / AK / Roshan / Church Van / Custom Driver picker used across Table & Card views */
  const renderDriverPicker = (rec: AdminUnifiedRecord, draft: TransportDraft, compact: boolean) => {
    const curDriver = draft.transportDriver;
    const matchedPreset = driverOptions.find(
      (opt) => opt.toLowerCase() === curDriver.trim().toLowerCase()
    );
    const isCustomMode =
      Boolean(customDriverUids[rec.uid]) ||
      (curDriver.trim() !== '' && !matchedPreset);
    const selectVal = isCustomMode
      ? OTHER_DRIVER_SENTINEL
      : matchedPreset || '';

    return (
      <div className="adm-tr-driver-picker">
        <select
          id={compact ? undefined : `tr-driver-${rec.uid}`}
          aria-label={`Assign pickup driver for ${rec.soulName}`}
          className={`form-input adm-tr-driver-select${
            curDriver.trim() ? ' is-assigned' : ''
          }`}
          disabled={savingAll || busyUid === rec.uid}
          value={selectVal}
          onChange={(e) => {
            const val = e.target.value;
            if (val === OTHER_DRIVER_SENTINEL) {
              setCustomDriverUids((prev) => ({ ...prev, [rec.uid]: true }));
              if (matchedPreset) {
                setDraftField(rec, 'transportDriver', '');
              }
            } else {
              setCustomDriverUids((prev) => {
                const copy = { ...prev };
                delete copy[rec.uid];
                return copy;
              });
              setDraftField(rec, 'transportDriver', val);
            }
          }}
        >
          <option value="">⏳ Assign Driver…</option>
          {driverOptions.map((opt) => (
            <option key={opt} value={opt}>
              {driverBadgeIcon(opt)} {opt}
            </option>
          ))}
          <option value={OTHER_DRIVER_SENTINEL}>✏️ Other driver…</option>
        </select>

        {isCustomMode && (
          <input
            type="text"
            aria-label={`Custom driver name for ${rec.soulName}`}
            className="form-input adm-tr-driver-custom-input"
            placeholder="Type driver name / car…"
            value={curDriver}
            onChange={(e) => setDraftField(rec, 'transportDriver', e.target.value)}
          />
        )}
      </div>
    );
  };

  return (
    <section className="card-panel adm-tr-board" aria-labelledby="adm-tr-board-heading">
      <div className="adm-tr-board__head">
        <div>
          <h2 id="adm-tr-board-heading" className="section-title">
            🚐 Transport Arrangement Board
            <span className="adm-count-chip">
              {counts.totalCount} {counts.totalCount === 1 ? 'pickup' : 'pickups'} ·{' '}
              {counts.totalSeats} {counts.totalSeats === 1 ? 'seat' : 'seats'}
            </span>
          </h2>
          <p className="adm-fu-monitor__sub">
            Editable pickup dispatch board for Roshan, Jesse, AK &amp; Admin — assign drivers (Jesse, AK, Roshan or other drivers), set pickup timing, seats, location &amp; remarks.
          </p>
        </div>

        <div className="adm-fu-monitor__actions">
          {dirtyRows.length > 0 && (
            <button
              type="button"
              className="btn btn--primary btn--sm adm-tr-save-all-btn"
              disabled={savingAll || busyUid !== null}
              onClick={() => void handleSaveAllEdited()}
            >
              <span>
                {savingAll
                  ? 'Saving All…'
                  : `💾 Save All Edited (${dirtyRows.length})`}
              </span>
            </button>
          )}
          {onExportContacts && (
            <button
              type="button"
              className="btn btn--subtle btn--sm"
              disabled={exportBusy}
              onClick={onExportContacts}
            >
              <DownloadIcon size={14} />
              <span>
                {exportBusy
                  ? 'Exporting…'
                  : `Download My Contacts (${exportContactsCount ?? counts.totalCount})`}
              </span>
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => void handleCopyDispatchSheet()}
          >
            <CopyIcon size={14} />
            <span>Copy Driver Dispatch Sheet</span>
          </button>
        </div>
      </div>

      {/* Transport Progress Summary Pills */}
      <div className="adm-tr-kpis">
        <button
          type="button"
          className={`adm-tr-kpi adm-tr-kpi--pending${statusFilter === 'pending' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
        >
          <span>⏳ Needs Arrangement</span>
          <strong>{counts.pending}</strong>
          <small>{counts.pendingSeats} seats waiting</small>
        </button>
        <button
          type="button"
          className={`adm-tr-kpi adm-tr-kpi--arranged${statusFilter === 'arranged' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'arranged' ? 'all' : 'arranged')}
        >
          <span>🚐 Arranged</span>
          <strong>{counts.arranged}</strong>
          <small>driver &amp; time set</small>
        </button>
        <button
          type="button"
          className={`adm-tr-kpi adm-tr-kpi--confirmed${statusFilter === 'confirmed' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'confirmed' ? 'all' : 'confirmed')}
        >
          <span>✅ Guest Confirmed</span>
          <strong>{counts.confirmed}</strong>
          <small>ready for pickup</small>
        </button>
        <button
          type="button"
          className={`adm-tr-kpi adm-tr-kpi--picked${statusFilter === 'picked_up' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'picked_up' ? 'all' : 'picked_up')}
        >
          <span>🎉 Picked Up</span>
          <strong>{counts.pickedUp}</strong>
          <small>on the way / arrived</small>
        </button>
      </div>

      {/* Filter, Driver Filter & View Mode Toolbar */}
      <div className="adm-tr-toolbar">
        <div className="adm-role-pills" role="group" aria-label="Filter transport status">
          <button
            type="button"
            className={`adm-pill${statusFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            <span>All</span>
            <b>{counts.totalCount}</b>
          </button>
          <button
            type="button"
            className={`adm-pill${statusFilter === 'pending' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('pending')}
          >
            <span>⏳ Needs Arrangement</span>
            <b>{counts.pending}</b>
          </button>
          <button
            type="button"
            className={`adm-pill${statusFilter === 'arranged' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('arranged')}
          >
            <span>🚐 Arranged</span>
            <b>{counts.arranged}</b>
          </button>
          <button
            type="button"
            className={`adm-pill${statusFilter === 'confirmed' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('confirmed')}
          >
            <span>✅ Confirmed</span>
            <b>{counts.confirmed}</b>
          </button>
          <button
            type="button"
            className={`adm-pill${statusFilter === 'picked_up' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('picked_up')}
          >
            <span>🎉 Picked Up</span>
            <b>{counts.pickedUp}</b>
          </button>
        </div>

        <div className="adm-tr-toolbar__right">
          <div className="adm-tr-view-toggle" role="group" aria-label="Transport board view mode">
            <button
              type="button"
              className={`adm-tr-view-btn${viewMode === 'table' ? ' is-active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              📋 Table
            </button>
            <button
              type="button"
              className={`adm-tr-view-btn${viewMode === 'cards' ? ' is-active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              🪪 Cards
            </button>
          </div>

          <input
            type="search"
            className="form-input adm-tr-search"
            placeholder="Search guest, location, time, driver, remarks…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Quick Driver Assignment Load Filter Bar */}
      <div className="adm-tr-driver-bar" role="group" aria-label="Filter by assigned pickup driver">
        <span className="adm-tr-driver-bar__label">Pickup By:</span>
        <button
          type="button"
          className={`adm-pill${driverFilter === 'all' ? ' is-active' : ''}`}
          onClick={() => setDriverFilter('all')}
        >
          <span>All Drivers</span>
          <b>{counts.totalSeats} pax</b>
        </button>
        {driverLoadSummary.assigned.map((d) => (
          <button
            key={d.key}
            type="button"
            className={`adm-pill${driverFilter === d.key ? ' is-active' : ''}`}
            onClick={() => setDriverFilter(driverFilter === d.key ? 'all' : d.key)}
          >
            <span>
              {driverBadgeIcon(d.label)} {d.label}
            </span>
            <b>
              {d.stops} ({d.seats}p)
            </b>
          </button>
        ))}
        <button
          type="button"
          className={`adm-pill${driverFilter === UNASSIGNED_DRIVER_KEY ? ' is-active' : ''}`}
          onClick={() =>
            setDriverFilter(
              driverFilter === UNASSIGNED_DRIVER_KEY ? 'all' : UNASSIGNED_DRIVER_KEY
            )
          }
        >
          <span>⏳ Unassigned</span>
          <b>
            {driverLoadSummary.unassignedStops} ({driverLoadSummary.unassignedSeats}p)
          </b>
        </button>
      </div>

      {toast && (
        <div className="admin-save-feedback" role="status" aria-live="polite">
          {toast}
        </div>
      )}
      {error && (
        <div className="alert-error" role="alert">
          {error}
        </div>
      )}

      {/* Main Content: Inline Editable Dispatch Table or Cards View */}
      {filtered.length === 0 ? (
        <div className="admin-empty-state" role="status">
          <strong>No transport pickups in this view.</strong>
          <span>
            Whenever a guest checks “Need Transport” on /register or any team member tags a guest with 🚐 Transport, they automatically appear here.
          </span>
        </div>
      ) : viewMode === 'table' ? (
        <div className="adm-tr-table-shell">
          <div className="adm-tr-table-wrap">
            <table className="adm-tr-table">
              <thead>
                <tr>
                  <th scope="col" className="adm-tr-col-num">
                    #
                  </th>
                  <th scope="col" className="adm-tr-col-guest">
                    Guest &amp; RSVP
                  </th>
                  <th scope="col" className="adm-tr-col-seats">
                    Seats
                  </th>
                  <th scope="col" className="adm-tr-col-area">
                    Location / Pickup Point
                  </th>
                  <th scope="col" className="adm-tr-col-time">
                    Pickup Time
                  </th>
                  <th scope="col" className="adm-tr-col-driver">
                    Pickup By (Driver)
                  </th>
                  <th scope="col" className="adm-tr-col-status">
                    Status
                  </th>
                  <th scope="col" className="adm-tr-col-remarks">
                    Remarks
                  </th>
                  <th scope="col" className="adm-tr-col-actions">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rec, index) => {
                  const draft = getDraft(rec);
                  const isBusy = savingAll || busyUid === rec.uid;
                  const coming = isRecComing(rec);
                  const declined = isRecDeclined(rec);
                  const currentStatus = rec.transportStatus || 'pending';
                  const rowDirty = hasDraftChanges(rec, draft);
                  const cleanTel = normalizeDialDigits(
                    rec.soulPhone,
                    rec.soulNormalizedPhone,
                    rec.campus
                  );
                  const displayPhone = formatPhoneWithPrefix(
                    rec.soulPhone,
                    rec.soulNormalizedPhone,
                    rec.campus
                  );

                  return (
                    <tr
                      key={rec.uid}
                      className={`adm-tr-row ${coming ? 'is-coming' : declined ? 'is-declined' : 'is-pending'}${rowDirty ? ' is-dirty' : ''}`}
                    >
                      <td className="adm-tr-col-num">{index + 1}</td>

                      <td className="adm-tr-col-guest">
                        <div className="adm-tr-guest-cell">
                          <strong className="adm-tr-guest-name">{rec.soulName}</strong>
                          <div className="adm-tr-guest-sub">
                            {cleanTel ? (
                              <a href={`tel:+${cleanTel}`} className="adm-tr-phone-link">
                                📞 {displayPhone}
                              </a>
                            ) : (
                              <span>{displayPhone || 'No phone'}</span>
                            )}
                          </div>
                          <div className="adm-tr-guest-badges">
                            <button
                              type="button"
                              disabled={isBusy}
                              className={`adm-tr-mini-rsvp ${coming ? 'is-coming' : declined ? 'is-declined' : 'is-pending'}`}
                              title={
                                coming
                                  ? 'Marked Will Be Coming — click to switch back'
                                  : 'Click to mark Will Be Coming'
                              }
                              onClick={() => void handleToggleWillCome(rec)}
                            >
                              {coming
                                ? '✅ Coming'
                                : declined
                                  ? '❌ Declined'
                                  : '⏳ Mark Coming'}
                            </button>
                            {hasNamedInviter(rec.memberName) && (
                              <span className="adm-tr-micro-chip">
                                🤝 {rec.memberName}
                              </span>
                            )}
                            {rec.assignedToName && (
                              <span className="adm-tr-micro-chip is-fu">
                                👤 {rec.assignedToName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="adm-tr-col-seats">
                        <div
                          className="fu-seat-stepper adm-tr-table-stepper"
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
                          <span className="fu-seat-stepper__val">{rec.memberCount}</span>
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
                      </td>

                      <td className="adm-tr-col-area">
                        <input
                          type="text"
                          aria-label={`Pickup location for ${rec.soulName}`}
                          className="form-input adm-tr-cell-input"
                          placeholder="Pickup area / address…"
                          value={draft.pickupArea}
                          disabled={isBusy}
                          onChange={(e) => setDraftField(rec, 'pickupArea', e.target.value)}
                        />
                      </td>

                      <td className="adm-tr-col-time">
                        <div className="adm-tr-time-cell">
                          <input
                            type="text"
                            aria-label={`Pickup time for ${rec.soulName}`}
                            className="form-input adm-tr-cell-input adm-tr-time-input"
                            placeholder="e.g. 6:30 PM"
                            value={draft.transportPickupTime}
                            disabled={isBusy}
                            onChange={(e) =>
                              setDraftField(rec, 'transportPickupTime', e.target.value)
                            }
                          />
                          <div className="adm-tr-time-chips">
                            {TIME_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                disabled={isBusy}
                                className={`adm-tr-time-chip${
                                  draft.transportPickupTime === preset ? ' is-active' : ''
                                }`}
                                onClick={() =>
                                  setDraftField(rec, 'transportPickupTime', preset)
                                }
                              >
                                {preset.replace(' PM', '')}
                              </button>
                            ))}
                          </div>
                        </div>
                      </td>

                      <td className="adm-tr-col-driver">
                        {renderDriverPicker(rec, draft, true)}
                      </td>

                      <td className="adm-tr-col-status">
                        <select
                          aria-label={`Pickup status for ${rec.soulName}`}
                          className={`form-input adm-tr-status-select ${STATUS_META[currentStatus].className}`}
                          disabled={isBusy}
                          value={currentStatus}
                          onChange={(e) =>
                            void handleQuickStatusChange(
                              rec,
                              e.target.value as TransportArrangementStatus
                            )
                          }
                        >
                          <option value="pending">⏳ Pending</option>
                          <option value="arranged">🚐 Arranged</option>
                          <option value="confirmed">✅ Confirmed</option>
                          <option value="picked_up">🎉 Picked Up</option>
                        </select>
                      </td>

                      <td className="adm-tr-col-remarks">
                        <textarea
                          rows={2}
                          aria-label={`Remarks for ${rec.soulName}`}
                          className="form-input adm-tr-cell-textarea"
                          placeholder="Remarks / guardhouse / wheelchair…"
                          value={draft.notes}
                          disabled={isBusy}
                          onChange={(e) => setDraftField(rec, 'notes', e.target.value)}
                        />
                      </td>

                      <td className="adm-tr-col-actions">
                        <div className="adm-tr-row-actions">
                          <button
                            type="button"
                            disabled={isBusy}
                            className={`btn btn--sm ${rowDirty ? 'btn--primary adm-tr-save-pulse' : 'btn--subtle'}`}
                            onClick={() => void handleSaveArrangement(rec)}
                          >
                            {busyUid === rec.uid ? 'Saving…' : rowDirty ? '💾 Save' : '✓ Saved'}
                          </button>
                          <a
                            href={buildPickupWhatsappUrl(rec, draft)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--whatsapp btn--sm"
                            title="Open WhatsApp with pickup timing, location & driver"
                            onClick={() => void handleTrackPickupWa(rec, draft)}
                          >
                            <WhatsAppIcon size={13} />
                            <span>WA Pickup</span>
                          </a>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="btn btn--ghost btn--sm adm-tr-remove-btn"
                            title="Remove transport request"
                            onClick={() => void handleRemoveTransport(rec)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>
                    <strong>Showing {filtered.length} {filtered.length === 1 ? 'group' : 'groups'}</strong>
                  </td>
                  <td>
                    <strong>{filtered.reduce((s, r) => s + r.memberCount, 0)} seats</strong>
                  </td>
                  <td colSpan={6} className="adm-tr-tfoot-hint">
                    Coming rows highlighted in green at top. Pick a driver (Jesse, AK, Roshan or Other), tap a pickup time &amp; click <b>💾 Save</b> (or <b>💾 Save All Edited</b> at top).
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        (() => {
          const comingList = filtered.filter((r) => isRecComing(r));
          const pendingList = filtered.filter((r) => !isRecComing(r));

          return (
            <>
              {comingList.length > 0 && (
                <div className="adm-tr-section">
                  <div className="adm-tr-section__head">
                    <h3>✅ Confirmed Coming — Manage Transport ({comingList.length})</h3>
                    <span>{comingList.reduce((s, r) => s + r.memberCount, 0)} seats confirmed</span>
                  </div>
                  <div className="adm-tr-grid">
                    {comingList.map((rec) => {
                      const draft = getDraft(rec);
                      const isBusy = savingAll || busyUid === rec.uid;
                      const currentStatus = rec.transportStatus || 'pending';
                      const statusMeta = STATUS_META[currentStatus];
                      const hasChanges = hasDraftChanges(rec, draft);
                      const cleanTel = normalizeDialDigits(
                        rec.soulPhone,
                        rec.soulNormalizedPhone,
                        rec.campus
                      );
                      const displayPhone = formatPhoneWithPrefix(
                        rec.soulPhone,
                        rec.soulNormalizedPhone,
                        rec.campus
                      );

                      return (
                        <article
                          key={rec.uid}
                          className={`adm-tr-card adm-tr-card--${currentStatus} is-coming`}
                        >
                          <div className="adm-tr-card__head">
                            <div>
                              <div className="adm-tr-card__title-row">
                                <strong>{rec.soulName}</strong>
                                <div
                                  className="fu-seat-stepper"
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
                                    {rec.memberCount} {rec.memberCount === 1 ? 'Seat' : 'Seats'}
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
                                <span className={`adm-tr-status-badge ${statusMeta.className}`}>
                                  {statusMeta.label}
                                </span>
                              </div>
                              <div className="adm-tr-card__meta">
                                {cleanTel ? (
                                  <a href={`tel:+${cleanTel}`} className="adm-tr-phone-link">
                                    📞 {displayPhone}
                                  </a>
                                ) : (
                                  <span>📱 {displayPhone || 'No phone'}</span>
                                )}
                                {hasNamedInviter(rec.memberName) && (
                                  <span className="adm-tr-person-chip adm-tr-person-chip--inviter">
                                    🤝 Invited by: {rec.memberName}
                                  </span>
                                )}
                                {rec.assignedToName && (
                                  <span className="adm-tr-person-chip adm-tr-person-chip--fu">
                                    👤 Follow-Up: {rec.assignedToName}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn--sm adm-willcome-btn adm-tr-willcome adm-willcome-btn--yes"
                              onClick={() => void handleToggleWillCome(rec)}
                            >
                              <CheckCircleIcon size={14} />
                              <span>Will Be Coming ✓</span>
                            </button>
                          </div>

                          <div className="adm-tr-form-grid">
                            <div className="adm-tr-field">
                              <label htmlFor={`tr-area-${rec.uid}`}>📍 Pickup Point / Area</label>
                              <input
                                id={`tr-area-${rec.uid}`}
                                type="text"
                                className="form-input"
                                placeholder="e.g. Tampoi Giant, Skudai Taman U"
                                value={draft.pickupArea}
                                onChange={(e) => setDraftField(rec, 'pickupArea', e.target.value)}
                              />
                            </div>

                            <div className="adm-tr-field">
                              <label htmlFor={`tr-time-${rec.uid}`}>⏰ Pickup Timing</label>
                              <input
                                id={`tr-time-${rec.uid}`}
                                type="text"
                                className="form-input"
                                placeholder="e.g. 6:45 PM"
                                value={draft.transportPickupTime}
                                onChange={(e) =>
                                  setDraftField(rec, 'transportPickupTime', e.target.value)
                                }
                              />
                              <div className="adm-tr-time-chips">
                                {TIME_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    className={`adm-tr-time-chip${
                                      draft.transportPickupTime === preset ? ' is-active' : ''
                                    }`}
                                    onClick={() =>
                                      setDraftField(rec, 'transportPickupTime', preset)
                                    }
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="adm-tr-field">
                              <label htmlFor={`tr-driver-${rec.uid}`}>🚗 Pickup By (Driver)</label>
                              {renderDriverPicker(rec, draft, false)}
                            </div>

                            <div className="adm-tr-field adm-tr-field--full">
                              <span className="adm-tr-field-label">📊 Pickup Status (1-Tap Save)</span>
                              <div
                                className="adm-tr-status-chips"
                                role="group"
                                aria-label={`Pickup status for ${rec.soulName}`}
                              >
                                {(
                                  [
                                    ['pending', '⏳ Needs Arrangement'],
                                    ['arranged', '🚐 Arranged'],
                                    ['confirmed', '✅ Confirmed'],
                                    ['picked_up', '🎉 Picked Up'],
                                  ] as Array<[TransportArrangementStatus, string]>
                                ).map(([val, label]) => {
                                  const active = currentStatus === val;
                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      disabled={isBusy}
                                      aria-pressed={active}
                                      className={`adm-tr-status-chip adm-tr-status-chip--${val}${active ? ' is-active' : ''}`}
                                      onClick={() => void handleQuickStatusChange(rec, val)}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="adm-tr-field adm-tr-field--full">
                              <label htmlFor={`tr-note-${rec.uid}`}>📝 Remarks / Transport Note</label>
                              <input
                                id={`tr-note-${rec.uid}`}
                                type="text"
                                className="form-input"
                                placeholder="e.g. Waiting at guardhouse, needs baby seat, returning after service…"
                                value={draft.notes}
                                onChange={(e) => setDraftField(rec, 'notes', e.target.value)}
                              />
                            </div>
                          </div>

                          <div className="adm-tr-card__actions">
                            <button
                              type="button"
                              disabled={isBusy}
                              className={`btn btn--sm ${hasChanges ? 'btn--primary' : 'btn--subtle'}`}
                              onClick={() => void handleSaveArrangement(rec)}
                            >
                              <span>{busyUid === rec.uid ? 'Saving…' : '💾 Save Arrangement'}</span>
                            </button>

                            <a
                              href={buildPickupWhatsappUrl(rec, draft)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn--whatsapp btn--sm"
                              onClick={() => void handleTrackPickupWa(rec, draft)}
                            >
                              <WhatsAppIcon size={14} />
                              <span>Send Pickup Time (WA)</span>
                            </a>

                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn--ghost btn--sm"
                              onClick={() => void handleRemoveTransport(rec)}
                            >
                              Remove Transport
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {pendingList.length > 0 && (
                <div className="adm-tr-section adm-tr-section--pending">
                  <div className="adm-tr-section__head">
                    <h3>⏳ Pending Update — Not Confirmed Coming Yet ({pendingList.length})</h3>
                    <span>{pendingList.reduce((s, r) => s + r.memberCount, 0)} seats waiting confirmation</span>
                  </div>
                  <div className="adm-tr-pending-list">
                    {pendingList.map((rec) => {
                      const isBusy = savingAll || busyUid === rec.uid;
                      const isDeclined = isRecDeclined(rec);
                      const cleanTel = normalizeDialDigits(
                        rec.soulPhone,
                        rec.soulNormalizedPhone,
                        rec.campus
                      );
                      const displayPhone = formatPhoneWithPrefix(
                        rec.soulPhone,
                        rec.soulNormalizedPhone,
                        rec.campus
                      );
                      const area = (rec.pickupArea || rec.address || '').trim();

                      return (
                        <div key={rec.uid} className="adm-tr-pending-row">
                          <div className="adm-tr-pending-row__main">
                            <div className="adm-tr-pending-row__title">
                              <strong>{rec.soulName}</strong>
                              <span className="adm-tr-pending-seats">
                                {rec.memberCount} {rec.memberCount === 1 ? 'seat' : 'seats'}
                              </span>
                              <span
                                className={`adm-tr-pending-badge${isDeclined ? ' is-declined' : ''}`}
                              >
                                {isDeclined ? '❌ Can’t Make It' : '⏳ Pending Update'}
                              </span>
                            </div>
                            <div className="adm-tr-card__meta">
                              {cleanTel && (
                                <a href={`tel:+${cleanTel}`} className="adm-tr-phone-link">
                                  📞 {displayPhone}
                                </a>
                              )}
                              {area && <span>📍 {area}</span>}
                              {hasNamedInviter(rec.memberName) && (
                                <span className="adm-tr-person-chip adm-tr-person-chip--inviter">
                                  🤝 Invited by: {rec.memberName}
                                </span>
                              )}
                              {rec.assignedToName && (
                                <span className="adm-tr-person-chip adm-tr-person-chip--fu">
                                  👤 Follow-Up: {rec.assignedToName}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="adm-tr-pending-row__actions">
                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn--sm adm-willcome-btn adm-willcome-btn--no"
                              onClick={() => void handleToggleWillCome(rec)}
                            >
                              <CheckCircleIcon size={14} />
                              <span>Mark Will Come</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn--ghost btn--sm"
                              onClick={() => void handleRemoveTransport(rec)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          );
        })()
      )}
    </section>
  );
}
