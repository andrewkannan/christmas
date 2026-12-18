import { useCallback, useEffect, useState } from 'react';
import {
  GAME_LABELS_MAP,
  type EvangelismAdminResponse,
  type EvangelismSlotAdmin,
} from '../types.ts';
import {
  createEvangelismSlot,
  deleteEvangelismSignup,
  deleteEvangelismSlot,
  fetchEvangelismAdminOverview,
  updateEvangelismSlot,
} from '../lib/api.ts';

interface AdminEvangelismPanelProps {
  isAdminUser: boolean;
}

export function AdminEvangelismPanel({ isAdminUser }: AdminEvangelismPanelProps) {
  const [data, setData] = useState<EvangelismAdminResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({
    dayDate: '',
    dayLabel: '',
    location: '',
    timeLabel: '',
    leaderName: '',
    meetingPoint: '',
    cardsPlanted: 0,
    highlightNote: '',
    isActive: true,
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSlot, setNewSlot] = useState({
    dayDate: '2026-12-14',
    dayLabel: 'Monday · 14 Dec',
    location: '',
    timeLabel: '7:30 PM',
    leaderName: '',
  });
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchEvangelismAdminOverview();
      setData(res);
    } catch {
      // Keep last known
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startEdit = (slot: EvangelismSlotAdmin) => {
    setEditingId(slot.id);
    setEditDraft({
      dayDate: slot.dayDate,
      dayLabel: slot.dayLabel,
      location: slot.location,
      timeLabel: slot.timeLabel,
      leaderName: slot.leaderName,
      meetingPoint: slot.meetingPoint || '',
      cardsPlanted: slot.cardsPlanted || 0,
      highlightNote: slot.highlightNote || '',
      isActive: slot.isActive,
    });
    setFeedback('');
  };

  const handleSaveEdit = async (slotId: number) => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await updateEvangelismSlot(slotId, editDraft);
      setData(res.overview);
      setEditingId(null);
      setFeedback('Slot updated and live on /evangelism!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlot.location.trim() || !newSlot.leaderName.trim()) {
      setFeedback('Please enter both Location and Leader Name.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const res = await createEvangelismSlot({
        ...newSlot,
        isActive: true,
      });
      setData(res.overview);
      setNewSlot((prev) => ({ ...prev, location: '', leaderName: '' }));
      setShowAddForm(false);
      setFeedback('New evangelism slot added!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to add slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSlot = async (slot: EvangelismSlotAdmin) => {
    if (!window.confirm(`Delete "${slot.dayLabel} — ${slot.location}" and its ${slot.volunteerCount} sign-up(s)?`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await deleteEvangelismSlot(slot.id);
      setData(res.overview);
      setFeedback('Slot removed.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to delete slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveVolunteer = async (signupId: number, volunteerName: string) => {
    if (!window.confirm(`Remove ${volunteerName} from this evangelism slot?`)) return;
    setBusy(true);
    try {
      const res = await deleteEvangelismSignup(signupId);
      setData(res.overview);
      setFeedback(`Removed ${volunteerName}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to remove sign-up.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card-panel admin-evang-panel" aria-labelledby="admin-evang-heading">
      <div className="admin-autofill-panel__head">
        <div>
          <h2 id="admin-evang-heading" className="section-title">
            🎄 Christmas Evangelism Slots &amp; Volunteers (/evangelism)
          </h2>
          <p className="muted-text">
            Edit locations, times, and leaders anytime as you finalize the schedule — changes go live immediately on{' '}
            <a href="/evangelism" target="_blank" rel="noreferrer">
              /evangelism
            </a>
            .
          </p>
        </div>
        <div className="admin-autofill-panel__controls">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadData()}>
            Refresh
          </button>
          {isAdminUser && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              {showAddForm ? 'Cancel New Slot' : '+ Add Slot'}
            </button>
          )}
        </div>
      </div>

      {data && (
        <div className="admin-evang-stats">
          <span className="admin-evang-stat-pill admin-evang-stat-pill--transport">
            <strong>🔥 {data.totalCardsPlanted}</strong> Cards Planted
          </span>
          <span className="admin-evang-stat-pill admin-evang-stat-pill--guests">
            <strong>🎟️ {data.totalOutreachGuestSignups}</strong> Guest Sign-Ups ·{' '}
            <strong>{data.totalOutreachGuestSeats}</strong>{' '}
            {data.totalOutreachGuestSeats === 1 ? 'Guest' : 'Guests'} Added
          </span>
          <span className="admin-evang-stat-pill">
            <strong>{data.totalUniqueVolunteers}</strong> Unique Volunteers
          </span>
          <span className="admin-evang-stat-pill">
            <strong>{data.totalSlotSignups}</strong> Total Slot Sign-Ups
          </span>
          <span className="admin-evang-stat-pill admin-evang-stat-pill--transport">
            <strong>{data.totalNeedTransport}</strong> Need Transport
          </span>
          <span className="admin-evang-stat-pill">
            <strong>{data.activeSlotsCount}</strong> Active Slots
          </span>
        </div>
      )}

      {feedback && (
        <div className="admin-save-feedback" role="status" aria-live="polite">
          {feedback}
        </div>
      )}

      {isAdminUser && showAddForm && (
        <form onSubmit={handleCreateSlot} className="admin-evang-add-form">
          <div className="admin-evang-form-grid">
            <label className="form-field">
              <span className="form-label">Date (YYYY-MM-DD)</span>
              <input
                type="date"
                className="form-input"
                value={newSlot.dayDate}
                onChange={(e) => setNewSlot((s) => ({ ...s, dayDate: e.target.value }))}
                required
              />
            </label>
            <label className="form-field">
              <span className="form-label">Day Display Label</span>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Monday · 14 Dec"
                value={newSlot.dayLabel}
                onChange={(e) => setNewSlot((s) => ({ ...s, dayLabel: e.target.value }))}
                required
              />
            </label>
            <label className="form-field">
              <span className="form-label">Location</span>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Tampoi / Austin Heights"
                value={newSlot.location}
                onChange={(e) => setNewSlot((s) => ({ ...s, location: e.target.value }))}
                required
              />
            </label>
            <label className="form-field">
              <span className="form-label">Time</span>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 7:30 PM"
                value={newSlot.timeLabel}
                onChange={(e) => setNewSlot((s) => ({ ...s, timeLabel: e.target.value }))}
                required
              />
            </label>
            <label className="form-field">
              <span className="form-label">Team Leader</span>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. David Prakash"
                value={newSlot.leaderName}
                onChange={(e) => setNewSlot((s) => ({ ...s, leaderName: e.target.value }))}
                required
              />
            </label>
          </div>
          <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>
            Save New Slot
          </button>
        </form>
      )}

      {loading && !data ? (
        <p className="muted-text">Loading evangelism schedule…</p>
      ) : (
        <div className="admin-evang-slots-list">
          {(data?.slots ?? []).map((slot) => {
            const isEditing = editingId === slot.id;
            const sameDaySlots = (data?.slots ?? []).filter((s) => s.dayDate === slot.dayDate);
            const sameDayLocations =
              sameDaySlots.length > 1 ? sameDaySlots.map((s) => s.location).join(' & ') : '';
            return (
              <div
                key={slot.id}
                className={`admin-evang-slot-card${slot.isActive ? '' : ' admin-evang-slot-card--hidden'}`}
              >
                {isEditing ? (
                  <div className="admin-evang-edit-box">
                    <div className="admin-evang-form-grid">
                      <input
                        type="date"
                        className="form-input"
                        value={editDraft.dayDate}
                        onChange={(e) => setEditDraft((d) => ({ ...d, dayDate: e.target.value }))}
                        aria-label="Slot date"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.dayLabel}
                        onChange={(e) => setEditDraft((d) => ({ ...d, dayLabel: e.target.value }))}
                        placeholder="Day label"
                        aria-label="Day label"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.location}
                        onChange={(e) => setEditDraft((d) => ({ ...d, location: e.target.value }))}
                        placeholder="Location"
                        aria-label="Location"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.timeLabel}
                        onChange={(e) => setEditDraft((d) => ({ ...d, timeLabel: e.target.value }))}
                        placeholder="Time"
                        aria-label="Time"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.leaderName}
                        onChange={(e) => setEditDraft((d) => ({ ...d, leaderName: e.target.value }))}
                        placeholder="Leader"
                        aria-label="Team leader"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.meetingPoint}
                        onChange={(e) => setEditDraft((d) => ({ ...d, meetingPoint: e.target.value }))}
                        placeholder="Meeting point (e.g. Kip Mall Parking)"
                        aria-label="Meeting point"
                      />
                      <input
                        type="number"
                        min={0}
                        max={50000}
                        className="form-input"
                        value={editDraft.cardsPlanted}
                        onChange={(e) =>
                          setEditDraft((d) => ({
                            ...d,
                            cardsPlanted: Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0),
                          }))
                        }
                        placeholder="Cards planted"
                        aria-label="Cards planted"
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={editDraft.highlightNote}
                        onChange={(e) => setEditDraft((d) => ({ ...d, highlightNote: e.target.value }))}
                        placeholder="Highlight / testimony (optional)"
                        aria-label="Highlight or testimony"
                      />
                      <label className="admin-evang-active-toggle">
                        <input
                          type="checkbox"
                          checked={editDraft.isActive}
                          onChange={(e) => setEditDraft((d) => ({ ...d, isActive: e.target.checked }))}
                        />
                        <span>Visible on /evangelism</span>
                      </label>
                    </div>
                    <div className="admin-evang-slot-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={busy}
                        onClick={() => void handleSaveEdit(slot.id)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="admin-evang-slot-head">
                      <div>
                        <span className="admin-evang-day-tag">{slot.dayLabel}</span>
                        <strong className="admin-evang-loc">{slot.location}</strong>
                        <span className="admin-evang-meta">
                          {slot.timeLabel} · Led by <strong>{slot.leaderName}</strong>
                          {slot.meetingPoint ? ` · 📌 ${slot.meetingPoint}` : ''}
                        </span>
                        {slot.cardsPlanted > 0 && (
                          <span className="admin-evang-ride-badge admin-evang-ride-badge--need">
                            🔥 {slot.cardsPlanted} cards planted
                          </span>
                        )}
                        {slot.guestSignupsCount > 0 && (
                          <span className="admin-evang-ride-badge admin-evang-ride-badge--guests">
                            🎟️ {slot.guestSignupsCount}{' '}
                            {slot.guestSignupsCount === 1 ? 'sign-up' : 'sign-ups'} ·{' '}
                            {slot.guestSeatsCount}{' '}
                            {slot.guestSeatsCount === 1 ? 'guest' : 'guests'}
                            {sameDayLocations ? ` (${sameDayLocations})` : ''}
                          </span>
                        )}
                        {!slot.isActive && <span className="admin-evang-hidden-badge">Hidden</span>}
                      </div>

                      <div className="admin-evang-slot-actions">
                        <span className="admin-evang-count-badge">
                          {slot.volunteerCount} {slot.volunteerCount === 1 ? 'volunteer' : 'volunteers'}
                        </span>
                        {isAdminUser && (
                          <>
                            <button
                              type="button"
                              className="btn btn--subtle btn--sm"
                              onClick={() => startEdit(slot)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              disabled={busy}
                              onClick={() => void handleDeleteSlot(slot)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {slot.volunteers.length > 0 && (
                      <ul className="admin-evang-vol-list">
                        {slot.volunteers.map((vol) => (
                          <li key={vol.id} className="admin-evang-vol-row">
                            <div className="admin-evang-vol-info">
                              <strong>{vol.volunteerName}</strong>{' '}
                              <span className="muted-text">
                                {vol.phone ? `(${vol.phone})` : '(Team Roster)'}
                              </span>
                              {vol.transportMode === 'need_ride' && (
                                <span className="admin-evang-ride-badge admin-evang-ride-badge--need">
                                  🙋 Needs Ride{vol.pickupArea ? ` · ${vol.pickupArea}` : ''}
                                </span>
                              )}
                              {vol.transportMode === 'can_drive' && (
                                <span className="admin-evang-ride-badge admin-evang-ride-badge--drive">
                                  🚐 Can Drive{vol.pickupArea ? ` · ${vol.pickupArea}` : ''}
                                </span>
                              )}
                              {vol.notes && (
                                <span className="admin-evang-vol-note"> · {vol.notes}</span>
                              )}
                            </div>
                            <div className="admin-evang-vol-actions">
                              {vol.whatsappUrl && (
                                <a
                                  href={vol.whatsappUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn--subtle btn--sm"
                                >
                                  WhatsApp
                                </a>
                              )}
                              {isAdminUser && (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  disabled={busy}
                                  onClick={() => void handleRemoveVolunteer(vol.id, vol.volunteerName)}
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    {slot.guestSignups && slot.guestSignups.length > 0 && (
                      <div className="admin-evang-guests-box">
                        <div className="admin-evang-guests-box__head">
                          <strong>
                            🎟️ Guest Sign-Ups Captured During{' '}
                            {sameDayLocations ? `${sameDayLocations} (${slot.dayLabel})` : 'This Slot'} (
                            {slot.guestSignupsCount}{' '}
                            {slot.guestSignupsCount === 1 ? 'sign-up' : 'sign-ups'} ·{' '}
                            {slot.guestSeatsCount}{' '}
                            {slot.guestSeatsCount === 1 ? 'guest' : 'guests'} added)
                          </strong>
                        </div>
                        <ul className="admin-evang-guest-list">
                          {slot.guestSignups.map((g) => (
                            <li key={g.uid} className="admin-evang-guest-row">
                              <div className="admin-evang-guest-info">
                                <span
                                  className={`admin-evang-src-pill admin-evang-src-pill--${g.source}`}
                                >
                                  {g.source === 'arcade' ? '🕹️ Arcade' : '🎟️ /register'}
                                </span>
                                <strong>{g.name}</strong>
                                {g.phone && <span className="muted-text">({g.phone})</span>}
                                <span className="admin-evang-guest-seats">
                                  {g.seats} {g.seats === 1 ? 'guest' : 'guests'}
                                </span>
                                {g.gamePlayed && (
                                  <span className="muted-text">
                                    · {GAME_LABELS_MAP[g.gamePlayed] || g.gamePlayed} ({g.score} pts)
                                  </span>
                                )}
                                {g.needsTransport && (
                                  <span className="admin-evang-ride-badge admin-evang-ride-badge--need">
                                    🚐 Transport{g.pickupArea ? ` · ${g.pickupArea}` : ''}
                                  </span>
                                )}
                                <span className="admin-evang-guest-time">
                                  🕒{' '}
                                  {new Date(g.createdAt).toLocaleTimeString('en-MY', {
                                    timeZone: 'Asia/Kuala_Lumpur',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              {g.whatsappUrl && (
                                <a
                                  href={g.whatsappUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn--whatsapp btn--sm"
                                >
                                  WhatsApp
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
