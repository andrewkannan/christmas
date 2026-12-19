import { useCallback, useEffect, useState } from 'react';
import type { PersonalInviteRecord } from '../types.ts';
import { fetchPersonalInvite, submitPersonalInviteRsvp } from '../lib/api.ts';
import { renderBilingualInviteCardBlob } from '../lib/ticketCanvas.ts';
import {
  KING_OF_GLORY_INVITE,
  VENUE_ADDRESS_LABEL,
  VENUE_FULL_LABEL,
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
            <p className="pinv-ta">உங்கள் சிறப்பு கிறிஸ்துமஸ் அழைப்பிதழ் ஏற்றப்படுகிறது…</p>
          </div>
        ) : !invite ? (
          <div className="pinv-state-card" role="alert">
            <h1>Invitation Not Found</h1>
            <p>{error || 'We could not find an invitation for this link.'}</p>
            <a href="/register" className="pinv-btn pinv-btn--gold">
              Register for Christmas Celebration →
            </a>
          </div>
        ) : (
          <>
            {/* Personalized Bilingual Invitation Card */}
            <article className="pinv-card" aria-label="Personal Christmas Celebration Invitation">
              <div className="pinv-card__header">
                <span className="pinv-logo-ring" aria-hidden="true">
                  <img src="/favicon.svg" alt="" width="44" height="44" />
                </span>
                <span className="pinv-eyebrow">
                  {isSg
                    ? 'CCC SG BILINGUAL · கிறிஸ்துமஸ் கொண்டாட்டம்'
                    : 'CCCJB BILINGUAL · கிறிஸ்துமஸ் கொண்டாட்டம்'}
                </span>
                <h1 className="pinv-title">
                  {isSg ? 'A Christmas Celebration' : KING_OF_GLORY_INVITE.title}
                </h1>
                <p className="pinv-title-ta">
                  {isSg
                    ? 'இயேசு, மகிமையின் ராஜா · சிங்கப்பூர்'
                    : 'இயேசு, மகிமையின் ராஜா'}
                </p>
                <p className="pinv-tagline">
                  {isSg
                    ? 'A Bilingual Christmas Celebration · English & தமிழ்'
                    : 'Christmas Eve Celebration · English & தமிழ்'}
                </p>
              </div>

              {/* Personalized Guest Name & Seats Spotlight */}
              <div className="pinv-guest-box">
                <span className="pinv-guest-box__label">
                  SPECIALLY INVITED VIP · அன்புடன் எதிர்பார்க்கிறோம்
                </span>
                <strong className="pinv-guest-box__name">{invite.guestName}</strong>
                <span className="pinv-guest-box__seats">
                  🎟️ {invite.seats} {invite.seats === 1 ? 'Seat Reserved' : 'Seats Reserved'} ·{' '}
                  {invite.seats} {invite.seats === 1 ? 'இருக்கை' : 'இருக்கைகள்'}
                </span>
                {!isSg && (
                  <div className="pinv-perks-strip">
                    <span>✨ FREE ENTRY</span>
                    <span>🍽️ Free Food</span>
                    <span>🎁 Lucky Draw</span>
                    <span>🎭 Drama &amp; Dance</span>
                  </div>
                )}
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
                        <span>உங்கள் வருகை உறுதி செய்யப்பட்டது! சந்திப்போம்!</span>
                      </div>
                    </div>
                    {invite.source === 'register' && (
                      <div className="pinv-seat-adjust">
                        <span>Need to update seats? / இருக்கை மாற்ற வேண்டுமா?</span>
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
                      <span>நீங்கள் கொண்டாட்டத்திற்கு வருகிறீர்களா?</span>
                    </div>

                    {invite.source === 'register' && (
                      <div className="pinv-seat-adjust">
                        <span>Total coming (including you) / மொத்த நபர்கள்:</span>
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
                      <span>
                        {saving
                          ? 'Confirming…'
                          : 'Yes, I’m Coming! · ஆம், நான் வருகிறேன்!'}
                      </span>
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
                        Unable to attend? Let us know · வர முடியவில்லையா?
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

              {/* Bilingual Event Details */}
              <div className="pinv-details">
                <div className="pinv-detail-row">
                  <span className="pinv-detail-icon" aria-hidden="true">📅</span>
                  <div>
                    <strong>
                      {isSg
                        ? `${SINGAPORE_INVITE.dateLabel} · ${SINGAPORE_INVITE.timeLabel}`
                        : `${KING_OF_GLORY_INVITE.dateLabel} · ${KING_OF_GLORY_INVITE.timeLabel}`}
                    </strong>
                    <span>
                      {isSg
                        ? 'சனி, 19 டிசம்பர் 2026 · மாலை 6:00 மணி (Arrive by 5:45 PM)'
                        : 'வியாழன், 24 டிசம்பர் 2026 · மாலை 7:30 மணி (Doors open 7:15 PM)'}
                    </span>
                  </div>
                </div>

                <div className="pinv-detail-row">
                  <span className="pinv-detail-icon" aria-hidden="true">📍</span>
                  <div>
                    <strong>{isSg ? SG_VENUE_FULL_LABEL : VENUE_FULL_LABEL}</strong>
                    <span>{isSg ? SG_VENUE_ADDRESS_LABEL : VENUE_ADDRESS_LABEL}</span>
                  </div>
                </div>

                <div className="pinv-detail-row pinv-detail-row--parking">
                  <span className="pinv-detail-icon" aria-hidden="true">
                    {isSg ? '🚇' : '🅿️'}
                  </span>
                  <div>
                    <strong>
                      {isSg
                        ? 'Nearest MRT: MacPherson MRT (Exit B · 200 m walk)'
                        : 'Parking & Lift: Park at Level 4 & above → Lift to Level 8'}
                    </strong>
                    <span>
                      {isSg
                        ? 'அருகிலுள்ள MRT: MacPherson MRT (Exit B · 200 மீ)'
                        : 'நிலை 4-க்கு மேல் பார்க் செய்து → லிஃப்ட் மூலம் நிலை 8, Auditorium 3 செல்லவும்'}
                    </span>
                  </div>
                </div>

                {invite.needsTransport && (
                  <div className="pinv-detail-row pinv-detail-row--transport">
                    <span className="pinv-detail-icon" aria-hidden="true">🚐</span>
                    <div>
                      <strong>Transport Requested · போக்குவரத்து ஏற்பாடு</strong>
                      <span>
                        {invite.pickupArea
                          ? `Pickup area: ${invite.pickupArea} — our team will coordinate with you!`
                          : 'Our church team will message you to coordinate your ride!'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons: Save Bilingual Card + Maps + Calendar */}
              <div className="pinv-actions">
                <button
                  type="button"
                  className="pinv-btn pinv-btn--gold"
                  disabled={cardBusy}
                  onClick={() => void handleDownloadCard()}
                >
                  <DownloadIcon size={18} />
                  <span>
                    {cardBusy
                      ? 'Preparing Card…'
                      : 'Save Invitation Card (EN + தமிழ்)'}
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

              <p className="pinv-verse">
                “{KING_OF_GLORY_INVITE.verse.text}” — {KING_OF_GLORY_INVITE.verse.reference}
              </p>
            </article>
          </>
        )}
      </main>
    </div>
  );
}
