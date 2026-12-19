import { useCallback, useEffect, useState } from 'react';
import type { PersonalInviteRecord } from '../types.ts';
import { fetchPersonalInvite, submitPersonalInviteRsvp } from '../lib/api.ts';
import { renderBilingualInviteCardBlob } from '../lib/ticketCanvas.ts';
import {
  KING_OF_GLORY_INVITE,
  VENUE_ADDRESS_LABEL,
  VENUE_NAV_LINKS,
  buildInviteGoogleCalendarUrl,
  buildInviteIcsContent,
} from './kingOfGloryInvite.ts';
import {
  SINGAPORE_INVITE,
  SG_VENUE_ADDRESS_LABEL,
  SG_VENUE_FULL_LABEL,
  SG_VENUE_NAV_LINKS,
  buildSgGoogleCalendarUrl,
  buildSgIcsContent,
} from './singaporeInvite.ts';
import {
  CalendarIcon,
  CheckCircleIcon,
  DownloadIcon,
  MapPinIcon,
  TimerClockIcon,
  WazeIcon,
} from '../components/Icons.tsx';
import { ConfettiBurst } from '../components/ConfettiBurst.tsx';
import { VenueMap } from '../register/VenueMap.tsx';

interface PersonalInvitePageProps {
  code: string;
}

export function PersonalInvitePage({ code }: PersonalInvitePageProps) {
  const [invite, setInvite] = useState<PersonalInviteRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [seatDraft, setSeatDraft] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const loadInvite = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPersonalInvite(code);
      setInvite(res.invite);
      setSeatDraft(res.invite.seats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your invitation.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  const handleRsvp = async (status: 'confirmed' | 'declined') => {
    if (!invite) return;
    setSaving(true);
    setError('');
    try {
      const res = await submitPersonalInviteRsvp(invite.code, {
        status,
        seats: invite.source === 'register' && status === 'confirmed' ? seatDraft : undefined,
      });
      setInvite(res.invite);
      setSeatDraft(res.invite.seats);
      if (status === 'confirmed') {
        setCelebrating(true);
        window.setTimeout(() => setCelebrating(false), 3200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your response.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCard = async () => {
    if (!invite) return;
    setCardBusy(true);
    try {
      const blob = await renderBilingualInviteCardBlob({
        guestName: invite.guestName,
        seats: invite.seats,
        campus: invite.campus,
      });
      if (!blob) return;
      const safeName = invite.guestName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'guest';
      const fileName = `christmas-invitation-${safeName}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      const isTouch =
        typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
      if (
        isTouch &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: `${KING_OF_GLORY_INVITE.title} · VIP Invitation`,
          });
          return;
        } catch {
          // User cancelled or share unavailable — fall through to download
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setCardBusy(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!invite) return;
    const isSg = invite.campus === 'sg';
    const ics = isSg
      ? buildSgIcsContent(invite.code)
      : buildInviteIcsContent(invite.code);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isSg ? 'sg-christmas-celebration.ics' : 'cccjb-christmas-celebration.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const isSg = invite?.campus === 'sg';
  const navLinks = isSg ? SG_VENUE_NAV_LINKS : VENUE_NAV_LINKS;
  const calUrl = isSg ? buildSgGoogleCalendarUrl() : buildInviteGoogleCalendarUrl();

  return (
    <div className={`pinv-page${isSg ? ' pinv-page--sg' : ''}`}>
      {celebrating && <ConfettiBurst intensity="high" />}

      <main className="pinv-shell">
        {loading ? (
          <div className="pinv-state-card" role="status">
            <p>Loading your personal Christmas invitation…</p>
          </div>
        ) : !invite ? (
          <div className="pinv-state-card" role="alert">
            <h1>Invitation Not Found</h1>
            <p>{error || 'We could not find an invitation for this link.'}</p>
            <a href="/register" className="pinv-btn pinv-btn--primary">
              Register for Christmas Celebration →
            </a>
          </div>
        ) : (
          <>
            {/* Top Brand Header Bar matching official confirmation card */}
            <header className="pinv-topbar">
              <div className="pinv-brand">
                <span className="pinv-crest" aria-hidden="true">
                  <img src="/favicon.svg" alt="" width="34" height="34" />
                </span>
                <strong>{isSg ? 'CCC SG Bilingual' : 'CCCJB Bilingual'}</strong>
              </div>
              <span className="pinv-theme-label">JESUS THE KING OF GLORY</span>
            </header>

            {/* Clean Postage-Stamp Invitation Card (English Only, Matches /register Card) */}
            <div className="rg-shadow">
              <div className={`rg-stamp rg-stamp--cream${isSg ? ' pinv-stamp--sg' : ''}`}>
                <div className="rg-stamp__paper">
                  <article
                    className="pinv-sheet"
                    aria-label="Personal Christmas Celebration Invitation"
                  >
                    <div className="pinv-eyebrow-row">
                      <span className="pinv-dots" aria-hidden="true">
                        <i />
                        <i />
                      </span>
                      <span>
                        {invite.rsvpStatus === 'confirmed'
                          ? 'CONFIRMED · ALL SET'
                          : 'SPECIALLY INVITED · VIP PASS'}
                      </span>
                    </div>

                    <div className="pinv-headline-row">
                      <span className="pinv-check-ring" aria-hidden="true">
                        <CheckCircleIcon size={24} />
                      </span>
                      <h1 className="pinv-guest-box__name">
                        YOU’RE IN, {invite.guestName.trim().toUpperCase()}!
                      </h1>
                    </div>

                    <p className="pinv-lead">
                      We’ve saved{' '}
                      <strong>
                        {invite.seats} {invite.seats === 1 ? 'seat' : 'seats'}
                      </strong>{' '}
                      for you. We’re expecting you at our{' '}
                      {isSg ? 'Christmas Celebration!' : 'Christmas Eve Celebration!'}
                    </p>

                    <div className="pinv-details">
                      <div className="pinv-detail-row">
                        <span className="pinv-detail-circle" aria-hidden="true">
                          <CalendarIcon size={18} />
                        </span>
                        <div>
                          <strong>
                            {isSg ? SINGAPORE_INVITE.dateLabel : KING_OF_GLORY_INVITE.dateLabel}
                          </strong>
                          <span>
                            {isSg
                              ? 'Christmas Celebration Service · Free Entry'
                              : 'Christmas Eve Celebration · Free Entry'}
                          </span>
                        </div>
                      </div>

                      <div className="pinv-detail-row">
                        <span className="pinv-detail-circle" aria-hidden="true">
                          <TimerClockIcon size={18} />
                        </span>
                        <div>
                          <strong>
                            {isSg ? SINGAPORE_INVITE.timeLabel : KING_OF_GLORY_INVITE.timeLabel}
                          </strong>
                          <span>
                            {isSg
                              ? 'Please arrive by 5:45 PM'
                              : 'Please arrive by 7:15 PM · Park Level 4+ → Lift Level 8'}
                          </span>
                        </div>
                      </div>

                      <div className="pinv-detail-row">
                        <span className="pinv-detail-circle" aria-hidden="true">
                          <MapPinIcon size={18} />
                        </span>
                        <div>
                          <strong>
                            {isSg
                              ? SG_VENUE_FULL_LABEL
                              : `${KING_OF_GLORY_INVITE.venue.building}, ${KING_OF_GLORY_INVITE.venue.floor}`}
                          </strong>
                          <span>
                            {isSg
                              ? `${SG_VENUE_ADDRESS_LABEL} · Nearest MRT: MacPherson MRT (200 m)`
                              : `${KING_OF_GLORY_INVITE.venue.room} · ${VENUE_ADDRESS_LABEL}`}
                          </span>
                        </div>
                      </div>

                      {invite.needsTransport && (
                        <div className="pinv-transport-note">
                          <strong>🚐 Transport Requested</strong>
                          <span>
                            {invite.pickupArea
                              ? `Pickup area: ${invite.pickupArea} — our team will coordinate with you.`
                              : 'Our church team will message you to coordinate your ride.'}
                          </span>
                        </div>
                      )}
                    </div>

                    {!isSg && (
                      <div className="pinv-perks-footer">
                        FREE ENTRY · FREE FOOD · LUCKY DRAW · DRAMA &amp; DANCE
                      </div>
                    )}
                  </article>
                </div>
              </div>
            </div>

            {/* 1-Tap "Yes, I'm Coming!" RSVP Confirmation Box */}
            <section
              className={`pinv-rsvp-box pinv-rsvp-box--${invite.rsvpStatus}`}
              aria-live="polite"
            >
              {invite.rsvpStatus === 'confirmed' ? (
                <>
                  <div className="pinv-rsvp-confirmed-badge">
                    <CheckCircleIcon size={22} />
                    <div>
                      <strong>We’ve confirmed your seats! See you there! 🎉</strong>
                      <span>
                        {invite.seats} {invite.seats === 1 ? 'seat' : 'seats'} reserved for{' '}
                        {invite.guestName}
                      </span>
                    </div>
                  </div>
                  {invite.source === 'register' && (
                    <div className="pinv-seat-adjust">
                      <span>Need to update your seat count?</span>
                      <div className="pinv-stepper">
                        <button
                          type="button"
                          disabled={saving || seatDraft <= 1}
                          onClick={() => setSeatDraft((s) => Math.max(1, s - 1))}
                          aria-label="Decrease seats"
                        >
                          −
                        </button>
                        <strong>{seatDraft}</strong>
                        <button
                          type="button"
                          disabled={saving || seatDraft >= 20}
                          onClick={() => setSeatDraft((s) => Math.min(20, s + 1))}
                          aria-label="Increase seats"
                        >
                          +
                        </button>
                        {seatDraft !== invite.seats && (
                          <button
                            type="button"
                            className="pinv-btn pinv-btn--emerald pinv-btn--sm"
                            disabled={saving}
                            onClick={() => void handleRsvp('confirmed')}
                          >
                            {saving ? 'Saving…' : 'Update Seats'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="pinv-rsvp-prompt">
                    <strong>Will you be joining us?</strong>
                    <span>Tap below to confirm your seats in one click.</span>
                  </div>

                  {invite.source === 'register' && (
                    <div className="pinv-seat-adjust">
                      <span>Total coming (including you):</span>
                      <div className="pinv-stepper">
                        <button
                          type="button"
                          disabled={saving || seatDraft <= 1}
                          onClick={() => setSeatDraft((s) => Math.max(1, s - 1))}
                          aria-label="Decrease seats"
                        >
                          −
                        </button>
                        <strong>{seatDraft}</strong>
                        <button
                          type="button"
                          disabled={saving || seatDraft >= 20}
                          onClick={() => setSeatDraft((s) => Math.min(20, s + 1))}
                          aria-label="Increase seats"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="pinv-btn pinv-btn--confirm"
                    disabled={saving}
                    onClick={() => void handleRsvp('confirmed')}
                  >
                    <CheckCircleIcon size={20} />
                    <span>{saving ? 'Confirming…' : 'Yes, I’m Coming!'}</span>
                  </button>

                  {invite.rsvpStatus === 'declined' ? (
                    <p className="pinv-declined-note">
                      We noted you can’t make it — tap above anytime if your plans change! ❤️
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="pinv-decline-link"
                      disabled={saving}
                      onClick={() => void handleRsvp('declined')}
                    >
                      Unable to attend? Let us know
                    </button>
                  )}
                </>
              )}

              {error && (
                <p className="pinv-error" role="alert">
                  {error}
                </p>
              )}
            </section>

            {/* Action Buttons: Save Invitation Card + Maps + Calendar + 3D Map */}
            <div className="pinv-actions">
              <button
                type="button"
                className="pinv-btn pinv-btn--primary"
                disabled={cardBusy}
                onClick={() => void handleDownloadCard()}
              >
                <DownloadIcon size={18} />
                <span>
                  {cardBusy ? 'Preparing Card…' : 'Save Invitation Card (PNG)'}
                </span>
              </button>

              <div className="pinv-nav-grid">
                <a
                  href={navLinks.googleMaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pinv-btn pinv-btn--subtle"
                >
                  <MapPinIcon size={16} />
                  <span>Google Maps</span>
                </a>
                <a
                  href={navLinks.waze}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pinv-btn pinv-btn--subtle"
                >
                  <WazeIcon size={16} />
                  <span>Waze</span>
                </a>
                <a
                  href={calUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pinv-btn pinv-btn--subtle"
                >
                  <CalendarIcon size={16} />
                  <span>Google Cal</span>
                </a>
                <button
                  type="button"
                  className="pinv-btn pinv-btn--subtle"
                  onClick={handleDownloadIcs}
                >
                  <DownloadIcon size={16} />
                  <span>Apple Cal</span>
                </button>
              </div>

              <button
                type="button"
                className="pinv-btn pinv-btn--outline"
                onClick={() => setShowMap((v) => !v)}
              >
                <span>
                  {showMap
                    ? 'Hide 3D Directions Map'
                    : isSg
                      ? '🗺️ Open 3D Walking Guide (MacPherson MRT)'
                      : '🗺️ Open 3D Parking & Lift Guide (Menara Zurich)'}
                </span>
              </button>
            </div>

            {showMap && (
              <div className="pinv-map-wrap">
                <VenueMap campus={invite.campus} />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
