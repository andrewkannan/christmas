import { useMemo, useState } from 'react';
import type {
  AdminUnifiedRecord,
  GuestFollowupOutcome,
  TransportArrangementStatus,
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

const TIME_PRESETS = ['6:00 PM', '6:15 PM', '6:30 PM', '6:45 PM', '7:00 PM'] as const;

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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, TransportDraft>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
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
      if (r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed') return 0; // Coming FIRST!
      if (r.followupOutcome === 'declined' || r.rsvpStatus === 'declined') return 2; // Declined LAST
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
  }, [transportRecords, statusFilter, searchQuery]);

  const getDraft = (rec: AdminUnifiedRecord): TransportDraft => {
    const existing = drafts[rec.uid];
    if (existing) return existing;
    return {
      pickupArea: rec.pickupArea || rec.address || '',
      transportPickupTime: rec.transportPickupTime || '',
      transportDriver: rec.transportDriver || '',
      transportStatus: rec.transportStatus || 'pending',
      notes: rec.notes || '',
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
      let nextStatus = draft.transportStatus;
      if (
        nextStatus === 'pending' &&
        (draft.transportPickupTime.trim() || draft.transportDriver.trim())
      ) {
        nextStatus = 'arranged';
      }
      await patchFollowupRecord(rec.source, rec.recordId, {
        needsTransport: true,
        pickupArea: draft.pickupArea.trim(),
        transportPickupTime: draft.transportPickupTime.trim(),
        transportDriver: draft.transportDriver.trim(),
        transportStatus: nextStatus,
        notes: draft.notes.trim(),
      });
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[rec.uid];
        return copy;
      });
      await onUpdated();
      setToast(
        `🚐 Saved pickup arrangement for ${rec.soulName}${draft.transportPickupTime ? ` (${draft.transportPickupTime})` : ''}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transport arrangement.');
    } finally {
      setBusyUid(null);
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
      await onUpdated();
      setToast(`Removed transport request for ${rec.soulName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove transport tag.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleWillCome = async (rec: AdminUnifiedRecord) => {
    const isWillCome = rec.followupOutcome === 'will_come' || rec.rsvpStatus === 'confirmed';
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
          lines.push(
            `${idx + 1}. *${g.soulName}* (${g.memberCount} pax) — ${g.soulPhone}\n   ⏰ ${time} · 📍 ${area} [${status}]`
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
            All Johor Bahru guests requesting transport are auto-assigned to Roshan. Set pickup location, timing, and driver, then tap WhatsApp to send their exact pickup details.
          </p>
        </div>

        <div className="adm-fu-monitor__actions">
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

      {/* Filter & Search Bar */}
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

        <input
          type="search"
          className="form-input adm-tr-search"
          placeholder="Search guest, pickup area, time, or driver…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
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

      {/* Per-Guest Transport Planner Cards */}
      {filtered.length === 0 ? (
        <div className="admin-empty-state" role="status">
          <strong>No transport pickups in this view.</strong>
          <span>
            Whenever a guest checks “Need Transport” on /register or any team member tags a guest with 🚐 Transport, they automatically appear here.
          </span>
        </div>
      ) : (() => {
        const comingList = filtered.filter(
          (r) => r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed'
        );
        const pendingList = filtered.filter(
          (r) => r.followupOutcome !== 'will_come' && r.rsvpStatus !== 'confirmed'
        );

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
                    const isBusy = busyUid === rec.uid;
                    const currentStatus = rec.transportStatus || 'pending';
                    const statusMeta = STATUS_META[currentStatus];
                    const hasChanges =
                      draft.pickupArea.trim() !== (rec.pickupArea || rec.address || '').trim() ||
                      draft.transportPickupTime.trim() !== (rec.transportPickupTime || '').trim() ||
                      draft.transportDriver.trim() !== (rec.transportDriver || '').trim() ||
                      draft.transportStatus !== currentStatus ||
                      draft.notes.trim() !== (rec.notes || '').trim();
                    const cleanTel = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
                    const displayPhone = formatPhoneWithPrefix(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);

                    return (
                      <article
                        key={rec.uid}
                        className={`adm-tr-card adm-tr-card--${currentStatus} is-coming`}
                      >
                        <div className="adm-tr-card__head">
                          <div>
                            <div className="adm-tr-card__title-row">
                              <strong>{rec.soulName}</strong>
                              <div className="fu-seat-stepper" role="group" aria-label={`Seats for ${rec.soulName}`}>
                                <button
                                  type="button"
                                  className="fu-seat-stepper__btn"
                                  aria-label={`Decrease seats for ${rec.soulName}`}
                                  disabled={isBusy || rec.memberCount <= 1}
                                  onClick={() => void handleUpdateSeats(rec, Math.max(1, rec.memberCount - 1))}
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
                                  onClick={() => void handleUpdateSeats(rec, Math.min(50, rec.memberCount + 1))}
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
                              {rec.memberName &&
                                rec.memberName !== 'Self sign-up (invitation card)' &&
                                rec.memberName !== 'Church Member Self Sign-Up' &&
                                rec.memberName !== 'Singapore Guest Self Sign-Up' && (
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
                              onChange={(e) => setDraftField(rec, 'transportPickupTime', e.target.value)}
                            />
                            <div className="adm-tr-time-chips">
                              {TIME_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  className={`adm-tr-time-chip${
                                    draft.transportPickupTime === preset ? ' is-active' : ''
                                  }`}
                                  onClick={() => setDraftField(rec, 'transportPickupTime', preset)}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="adm-tr-field">
                            <label htmlFor={`tr-driver-${rec.uid}`}>🚗 Driver / Vehicle</label>
                            <input
                              id={`tr-driver-${rec.uid}`}
                              type="text"
                              className="form-input"
                              placeholder="e.g. Bro David · Van 1 / Car"
                              value={draft.transportDriver}
                              onChange={(e) => setDraftField(rec, 'transportDriver', e.target.value)}
                            />
                          </div>

                          <div className="adm-tr-field adm-tr-field--full">
                            <span className="adm-tr-field-label">📊 Pickup Status (1-Tap Save)</span>
                            <div className="adm-tr-status-chips" role="group" aria-label={`Pickup status for ${rec.soulName}`}>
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
                            <label htmlFor={`tr-note-${rec.uid}`}>📝 Transport / Follow-Up Note</label>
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
                            <span>{isBusy ? 'Saving…' : '💾 Save Arrangement'}</span>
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
                    const isBusy = busyUid === rec.uid;
                    const isDeclined =
                      rec.followupOutcome === 'declined' || rec.rsvpStatus === 'declined';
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
                            {rec.memberName &&
                              rec.memberName !== 'Self sign-up (invitation card)' &&
                              rec.memberName !== 'Church Member Self Sign-Up' &&
                              rec.memberName !== 'Singapore Guest Self Sign-Up' && (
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
      })()}
    </section>
  );
}
