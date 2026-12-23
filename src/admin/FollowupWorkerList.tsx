import { useMemo, useState } from 'react';
import {
  GUEST_SIGNUP_DEFAULT_INVITER,
  MEMBER_SELF_NOTE,
  MEMBER_SOUL_NOTE,
  type AdminUnifiedRecord,
  type GuestFollowupOutcome,
} from '../types.ts';
import type { FollowUpMessageStage } from '../invite/kingOfGloryInvite.ts';
import {
  CheckCircleIcon,
  DownloadIcon,
  WhatsAppIcon,
} from '../components/Icons.tsx';
import { formatPhoneWithPrefix, normalizeDialDigits } from '../lib/phoneFormat.ts';
import {
  buildChristmasWishesWaUrl,
  buildTomorrowReminderWaUrl,
  shareTomorrowReminderWithImage,
} from '../lib/followupMessages.ts';

interface FollowupWorkerListProps {
  records: ReadonlyArray<AdminUnifiedRecord>;
  loading: boolean;
  followUpStage: FollowUpMessageStage;
  onChangeFollowUpStage: (stage: FollowUpMessageStage) => void;
  busyUid: string | null;
  actionToast: string;
  error: string;
  myContactsCount: number;
  vcfExportBusy: boolean;
  onExportMyContacts: () => void;
  onSendCardAndWhatsApp: (rec: AdminUnifiedRecord) => Promise<void>;
  onBuildWaUrl: (rec: AdminUnifiedRecord) => string;
  onTrackWaTextClick: (rec: AdminUnifiedRecord) => Promise<void>;
  onTrackReminderClick: (rec: AdminUnifiedRecord) => Promise<void>;
  onTrackWishesClick: (rec: AdminUnifiedRecord) => Promise<void>;
  onUpdateOutcome: (rec: AdminUnifiedRecord, next: GuestFollowupOutcome) => Promise<void>;
  onUpdateSeats: (rec: AdminUnifiedRecord, nextSeats: number) => Promise<void>;
  onSaveNote: (rec: AdminUnifiedRecord, noteText: string) => Promise<void>;
  onSaveTransport: (
    rec: AdminUnifiedRecord,
    needsTransport: boolean,
    pickupArea: string
  ) => Promise<void>;
}

type WorkerFilter = 'all' | 'to_contact' | 'coming' | 'need_reminder' | 'need_wishes' | 'transport';

function cleanUserNote(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === MEMBER_SELF_NOTE || trimmed === MEMBER_SOUL_NOTE) return '';
  return trimmed;
}

function isGuestContacted(r: AdminUnifiedRecord): boolean {
  return (
    (r.cardWaClicks ?? 0) > 0 ||
    (r.waTextClicks ?? 0) > 0 ||
    r.whatsappSent ||
    r.followupOutcome === 'no_whatsapp' ||
    r.followupOutcome === 'not_reachable'
  );
}

function isGuestComing(r: AdminUnifiedRecord): boolean {
  return r.followupOutcome === 'will_come' || r.rsvpStatus === 'confirmed';
}

function followupSortRank(r: AdminUnifiedRecord): number {
  if (isGuestComing(r)) {
    const needsAction =
      r.followupOutcome !== 'no_whatsapp' &&
      (!r.reminderSent || (Boolean(r.attended) && !r.wishesSent));
    return needsAction ? 0 : 1;
  }
  if (
    r.followupOutcome === 'declined' ||
    r.rsvpStatus === 'declined' ||
    r.followupOutcome === 'no_whatsapp' ||
    r.followupOutcome === 'not_reachable'
  ) {
    return 4;
  }
  return isGuestContacted(r) ? 3 : 2;
}

export function FollowupWorkerList({
  records,
  loading,
  followUpStage,
  onChangeFollowUpStage,
  busyUid,
  actionToast,
  error,
  myContactsCount,
  vcfExportBusy,
  onExportMyContacts,
  onSendCardAndWhatsApp,
  onBuildWaUrl,
  onTrackWaTextClick,
  onTrackReminderClick,
  onTrackWishesClick,
  onUpdateOutcome,
  onUpdateSeats,
  onSaveNote,
  onSaveTransport,
}: FollowupWorkerListProps) {
  const [filter, setFilter] = useState<WorkerFilter>('all');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [transportOpenUid, setTransportOpenUid] = useState<string | null>(null);
  const [pickupDraft, setPickupDraft] = useState('');

  const counts = useMemo(() => {
    let toContact = 0;
    let coming = 0;
    let needReminder = 0;
    let needWishes = 0;
    let transport = 0;
    for (const r of records) {
      const contacted = isGuestContacted(r);
      const isComing = isGuestComing(r);
      if (!contacted && !isComing) toContact += 1;
      if (isComing) {
        coming += 1;
        if (!r.reminderSent && r.followupOutcome !== 'no_whatsapp') needReminder += 1;
      }
      if (r.attended && !r.wishesSent && r.followupOutcome !== 'no_whatsapp') {
        needWishes += 1;
      }
      if (r.needsTransport) transport += 1;
    }
    return { all: records.length, toContact, coming, needReminder, needWishes, transport };
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => {
        const contacted = isGuestContacted(r);
        const isComing = isGuestComing(r);
        if (filter === 'to_contact' && (contacted || isComing)) return false;
        if (filter === 'coming' && !isComing) return false;
        if (
          filter === 'need_reminder' &&
          (!isComing || r.reminderSent || r.followupOutcome === 'no_whatsapp')
        ) {
          return false;
        }
        if (
          filter === 'need_wishes' &&
          (!r.attended || r.wishesSent || r.followupOutcome === 'no_whatsapp')
        ) {
          return false;
        }
        if (filter === 'transport' && !r.needsTransport) return false;
        if (q) {
          const hay = [r.soulName, r.soulPhone, r.pickupArea || '', r.notes || '']
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rankDiff = followupSortRank(a) - followupSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [records, filter, search]);

  return (
    <section className="fu-mobile-wrap" aria-label="My assigned follow-up guests">
      {/* Compact Sticky-Friendly Controls Card */}
      <div className="card-panel fu-controls-card">
        <div className="fu-controls-top">
          <div className="fu-filter-pills" role="group" aria-label="Filter my guests">
            <button
              type="button"
              className={`fu-pill${filter === 'all' ? ' is-active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All <b>{counts.all}</b>
            </button>
            <button
              type="button"
              className={`fu-pill${filter === 'to_contact' ? ' is-active' : ''}`}
              onClick={() => setFilter('to_contact')}
            >
              ⏳ To Contact <b>{counts.toContact}</b>
            </button>
            <button
              type="button"
              className={`fu-pill fu-pill--green${filter === 'coming' ? ' is-active' : ''}`}
              onClick={() => setFilter('coming')}
            >
              ✅ Coming <b>{counts.coming}</b>
            </button>
            {counts.needReminder > 0 && (
              <button
                type="button"
                className={`fu-pill fu-pill--amber${filter === 'need_reminder' ? ' is-active' : ''}`}
                onClick={() => setFilter('need_reminder')}
              >
                🔔 Need Reminder <b>{counts.needReminder}</b>
              </button>
            )}
            {counts.needWishes > 0 && (
              <button
                type="button"
                className={`fu-pill fu-pill--red${filter === 'need_wishes' ? ' is-active' : ''}`}
                onClick={() => setFilter('need_wishes')}
              >
                🎄 Need Wishes <b>{counts.needWishes}</b>
              </button>
            )}
            {counts.transport > 0 && (
              <button
                type="button"
                className={`fu-pill fu-pill--amber${filter === 'transport' ? ' is-active' : ''}`}
                onClick={() => setFilter('transport')}
              >
                🚐 Transport <b>{counts.transport}</b>
              </button>
            )}
          </div>

          <button
            type="button"
            className="fu-vcf-btn"
            disabled={vcfExportBusy || myContactsCount === 0}
            onClick={onExportMyContacts}
          >
            <DownloadIcon size={14} />
            <span>
              {vcfExportBusy ? 'Exporting…' : `My Contacts .vcf (${myContactsCount})`}
            </span>
          </button>
        </div>

        <input
          type="search"
          className="form-input fu-search-input"
          placeholder="Search assigned guest by name or phone…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {/* Compact 1-Row Message Template Picker */}
        <div className="fu-stage-row" role="group" aria-label="WhatsApp message template">
          <span className="fu-stage-label">Message:</span>
          <button
            type="button"
            className={`fu-stage-chip${followUpStage === 'invite' ? ' is-active' : ''}`}
            onClick={() => onChangeFollowUpStage('invite')}
          >
            🎟️ Invite
          </button>
          <button
            type="button"
            className={`fu-stage-chip${followUpStage === 'confirm' ? ' is-active' : ''}`}
            onClick={() => onChangeFollowUpStage('confirm')}
          >
            ✅ Confirm
          </button>
          <button
            type="button"
            className={`fu-stage-chip${followUpStage === 'event_day' ? ' is-active' : ''}`}
            onClick={() => onChangeFollowUpStage('event_day')}
          >
            🎄 Event Day
          </button>
          <button
            type="button"
            className={`fu-stage-chip${followUpStage === 'transport' ? ' is-active' : ''}`}
            onClick={() => onChangeFollowUpStage('transport')}
          >
            🚐 Transport
          </button>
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
      </div>

      {/* Clean Mobile Guest Cards */}
      {loading ? (
        <div className="card-panel admin-empty-state" role="status">
          Loading your assigned guests…
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-panel admin-empty-state" role="status">
          <strong>
            {records.length === 0
              ? 'No guests assigned to you yet.'
              : 'No guests match this filter.'}
          </strong>
          <span>
            {records.length === 0
              ? 'Once Admin assigns guests to you, they will appear right here.'
              : 'Tap "All" above to see your full assigned list.'}
          </span>
        </div>
      ) : (
        <div className="fu-card-list">
          {filtered.map((rec) => {
            const isBusy = busyUid === rec.uid;
            const isWillCome =
              rec.followupOutcome === 'will_come' || rec.rsvpStatus === 'confirmed';
            const isDeclined =
              rec.followupOutcome === 'declined' || rec.rsvpStatus === 'declined';
            const isContacted =
              (rec.cardWaClicks ?? 0) > 0 || (rec.waTextClicks ?? 0) > 0 || rec.whatsappSent;
            const savedNote = cleanUserNote(rec.notes);
            const noteVal = noteDrafts[rec.uid] !== undefined ? noteDrafts[rec.uid] : savedNote;
            const noteDirty = noteVal.trim() !== savedNote;
            const cleanTel = normalizeDialDigits(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
            const displayPhone = formatPhoneWithPrefix(rec.soulPhone, rec.soulNormalizedPhone, rec.campus);
            const isTransportEditing = transportOpenUid === rec.uid;
            const cardTone = isWillCome
              ? 'coming'
              : isDeclined
                ? 'declined'
                : isContacted
                  ? 'contacted'
                  : 'pending';

            return (
              <article key={rec.uid} className={`fu-card fu-card--${cardTone}`}>
                {/* Card Header: Name + Seats + 1-Tap Call */}
                <div className="fu-card__head">
                  <div className="fu-card__title-block">
                    <strong className="fu-card__name">{rec.soulName}</strong>
                    <div className="fu-card__sub">
                      {cleanTel ? (
                        <a href={`tel:+${cleanTel}`} className="fu-phone-link">
                          📞 {displayPhone}
                        </a>
                      ) : (
                        <span>📱 {displayPhone || 'No phone'}</span>
                      )}
                      {rec.personType === 'invited_guest' && rec.memberName && (
                        <span>· Invited by {rec.memberName}</span>
                      )}
                      {rec.source === 'register' &&
                        rec.personType === 'direct_guest' &&
                        rec.memberName &&
                        rec.memberName !== GUEST_SIGNUP_DEFAULT_INVITER &&
                        rec.memberName !== 'Singapore Guest Self Sign-Up' && (
                          <span className="fu-skip-badge">
                            🤝 Invited by: {rec.memberName}
                          </span>
                        )}
                    </div>
                  </div>
                  <div className="fu-card__badges">
                    <div className="fu-seat-stepper" role="group" aria-label={`Seats for ${rec.soulName}`}>
                      <button
                        type="button"
                        className="fu-seat-stepper__btn"
                        aria-label={`Decrease seats for ${rec.soulName}`}
                        disabled={isBusy || rec.memberCount <= 1}
                        onClick={() => void onUpdateSeats(rec, Math.max(1, rec.memberCount - 1))}
                      >
                        −
                      </button>
                      <span className="fu-seat-stepper__val">
                        {rec.memberCount} {rec.memberCount === 1 ? 'seat' : 'seats'}
                      </span>
                      <button
                        type="button"
                        className="fu-seat-stepper__btn fu-seat-stepper__btn--plus"
                        aria-label={`Add seat for ${rec.soulName}`}
                        disabled={isBusy || rec.memberCount >= 50}
                        onClick={() => void onUpdateSeats(rec, Math.min(50, rec.memberCount + 1))}
                      >
                        +
                      </button>
                    </div>
                    {isContacted && <span className="fu-sent-pill">Sent ✓</span>}
                  </div>
                </div>

                {/* Transport Summary Chip (only if needed) */}
                {rec.needsTransport && (
                  <div className="fu-transport-chip">
                    🚐 Transport Needed
                    {rec.pickupArea ? ` · ${rec.pickupArea}` : ''}
                    {rec.transportPickupTime ? ` · ⏰ ${rec.transportPickupTime}` : ''}
                    {rec.transportDriver ? ` · 🚗 ${rec.transportDriver}` : ''}
                  </div>
                )}

                {/* Row 1: Two Big Thumb-Friendly Primary Buttons */}
                <div className="fu-primary-actions">
                  {rec.followupOutcome === 'no_whatsapp' && cleanTel ? (
                    <a
                      href={`tel:+${cleanTel}`}
                      className="fu-action-btn fu-action-btn--call"
                    >
                      <span>📞 Direct Call</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      className="fu-action-btn fu-action-btn--cardwa"
                      onClick={() => void onSendCardAndWhatsApp(rec)}
                    >
                      <span>🎟️ Card + WA</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    aria-pressed={isWillCome}
                    className={`fu-action-btn ${
                      isWillCome ? 'fu-action-btn--coming-yes' : 'fu-action-btn--coming-no'
                    }`}
                    onClick={() =>
                      void onUpdateOutcome(rec, isWillCome ? 'sent_no_reply' : 'will_come')
                    }
                  >
                    <CheckCircleIcon size={17} />
                    <span>{isWillCome ? 'Will Be Coming ✓' : 'Mark Will Come'}</span>
                  </button>
                </div>

                {/* Row 2: Secondary Quick Actions (WA Text or Call + Outcome + Transport) */}
                <div className="fu-secondary-actions">
                  {rec.followupOutcome === 'no_whatsapp' ? (
                    cleanTel ? (
                      <a href={`tel:+${cleanTel}`} className="fu-mini-btn fu-mini-btn--call">
                        <span>📞 Call</span>
                      </a>
                    ) : (
                      <span className="fu-mini-btn" aria-disabled="true">
                        No phone
                      </span>
                    )
                  ) : (
                    <>
                      <a
                        href={onBuildWaUrl(rec)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="fu-mini-btn fu-mini-btn--wa"
                        onClick={() => void onTrackWaTextClick(rec)}
                      >
                        <WhatsAppIcon size={14} />
                        <span>WA Text</span>
                      </a>
                      {isWillCome && buildTomorrowReminderWaUrl(rec) && (
                        <button
                          type="button"
                          className={`fu-mini-btn fu-mini-btn--remind ${
                            rec.reminderSent ? 'is-sent' : 'is-flashing'
                          }`}
                          title={
                            rec.reminderSent
                              ? 'Reminder sent — tap to resend poster + reminder message'
                              : 'Tap to send Christmas Eve reminder poster + message'
                          }
                          onClick={() => {
                            void onTrackReminderClick(rec);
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
                          className={`fu-mini-btn fu-mini-btn--wishes ${
                            rec.wishesSent ? 'is-sent' : 'is-flashing'
                          }`}
                          title={
                            rec.wishesSent
                              ? 'Christmas Wishes sent — tap to resend'
                              : 'Tap to send Christmas Wishes & thank-you message'
                          }
                          onClick={() => void onTrackWishesClick(rec)}
                        >
                          <span>{rec.wishesSent ? '✅ Wishes Sent' : '🎄 Send Wishes'}</span>
                        </a>
                      )}
                    </>
                  )}

                  <select
                    aria-label={`Follow-up outcome for ${rec.soulName}`}
                    className="fu-outcome-select"
                    disabled={isBusy}
                    value={rec.followupOutcome || (isWillCome ? 'will_come' : 'pending')}
                    onChange={(e) =>
                      void onUpdateOutcome(rec, e.target.value as GuestFollowupOutcome)
                    }
                  >
                    <option value="pending">⏳ Pending</option>
                    <option value="sent_no_reply">📲 No Reply Yet</option>
                    <option value="will_come">✅ Will Be Coming</option>
                    <option value="needs_transport">🚐 Needs Transport</option>
                    <option value="no_whatsapp">📵 No WhatsApp</option>
                    <option value="not_reachable">📴 Not Reachable</option>
                    <option value="declined">❌ Can’t Make It</option>
                  </select>

                  <button
                    type="button"
                    disabled={isBusy}
                    className={`fu-mini-btn${rec.needsTransport ? ' fu-mini-btn--transport-on' : ''}`}
                    onClick={() => {
                      if (isTransportEditing) {
                        setTransportOpenUid(null);
                      } else {
                        setTransportOpenUid(rec.uid);
                        setPickupDraft(rec.pickupArea || rec.address || '');
                      }
                    }}
                  >
                    🚐 {rec.needsTransport ? 'Pickup' : '+ Ride'}
                  </button>
                </div>

                {/* Expandable Transport Pickup Editor */}
                {isTransportEditing && (
                  <div className="fu-transport-box">
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Pickup area (e.g. Tampoi, Skudai) — auto-notifies Roshan"
                      value={pickupDraft}
                      onChange={(e) => setPickupDraft(e.target.value)}
                    />
                    <div className="fu-transport-box__btns">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={isBusy}
                        onClick={async () => {
                          await onSaveTransport(rec, true, pickupDraft);
                          setTransportOpenUid(null);
                        }}
                      >
                        Save Transport
                      </button>
                      {rec.needsTransport && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={isBusy}
                          onClick={async () => {
                            await onSaveTransport(rec, false, '');
                            setTransportOpenUid(null);
                          }}
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setTransportOpenUid(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Row 3: Always-Ready Inline Note Bar */}
                <div className="fu-note-row">
                  <input
                    type="text"
                    className="form-input fu-note-input"
                    aria-label={`Follow-up note for ${rec.soulName}`}
                    placeholder="Add note (e.g. coming with family, call at 5pm)…"
                    value={noteVal}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [rec.uid]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && noteDirty && !isBusy) {
                        e.preventDefault();
                        void onSaveNote(rec, noteVal).then(() => {
                          setNoteDrafts((prev) => {
                            const copy = { ...prev };
                            delete copy[rec.uid];
                            return copy;
                          });
                        });
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isBusy || !noteDirty}
                    className={`fu-note-save${noteDirty ? ' is-dirty' : ''}`}
                    onClick={async () => {
                      await onSaveNote(rec, noteVal);
                      setNoteDrafts((prev) => {
                        const copy = { ...prev };
                        delete copy[rec.uid];
                        return copy;
                      });
                    }}
                  >
                    Save
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
