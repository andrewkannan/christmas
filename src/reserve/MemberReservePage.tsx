import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  DEFAULT_CHURCH_ZONES,
  type CrownStatusResponse,
  type EventSettings,
  type MemberReserveResult,
} from '../types.ts';
import { fetchCrownStatus, submitMemberReservation } from '../lib/api.ts';
import {
  playCinematicConfirmationSound,
  playCinematicSoftTouch,
} from '../lib/sound.ts';
import {
  KING_OF_GLORY_INVITE,
  VENUE_ADDRESS_LABEL,
  VENUE_NAV_LINKS,
  buildInviteGoogleCalendarUrl,
  buildInviteIcsContent,
} from '../invite/kingOfGloryInvite.ts';
import {
  CalendarIcon,
  CheckCircleIcon,
  CrownIcon,
  DownloadIcon,
  MapPinIcon,
  ShieldCheckIcon,
  TimerClockIcon,
  UserPlusIcon,
  WazeIcon,
  WhatsAppIcon,
} from '../components/Icons.tsx';
import { ConfettiBurst } from '../components/ConfettiBurst.tsx';
import { VenueMap } from '../register/VenueMap.tsx';

const RESERVE_STORAGE_KEY = 'ccc_kog_member_reserve_v1';
const MAX_SEATS = KING_OF_GLORY_INVITE.maxSeatsPerRegistration;
const MAX_SOULS = 20;
const MAX_PEOPLE_GLYPHS = 10;
const { venue } = KING_OF_GLORY_INVITE;

interface SoulDraft {
  key: string;
  name: string;
  phone: string;
  seats: number;
}

interface SoulRowErrors {
  name?: string;
  phone?: string;
}

interface FormErrors {
  memberName?: string;
  memberPhone?: string;
  churchZone?: string;
  souls: Record<string, SoulRowErrors>;
}

function makeDraftKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptySoul(): SoulDraft {
  return { key: makeDraftKey(), name: '', phone: '', seats: 1 };
}

function newBatchRequestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `mres-${crypto.randomUUID()}`
    : `mres-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isPhonePlausible(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function loadSavedReservation(): MemberReserveResult | null {
  try {
    const raw = localStorage.getItem(RESERVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MemberReserveResult>;
    if (
      typeof parsed.memberName === 'string' &&
      typeof parsed.churchZone === 'string' &&
      Array.isArray(parsed.entries) &&
      parsed.entries.length > 0
    ) {
      return {
        memberName: parsed.memberName,
        memberPhone: typeof parsed.memberPhone === 'string' ? parsed.memberPhone : '',
        churchZone: parsed.churchZone,
        totalSeats: typeof parsed.totalSeats === 'number' ? parsed.totalSeats : parsed.entries.length,
        memberSeats: typeof parsed.memberSeats === 'number' ? parsed.memberSeats : 0,
        soulsSeats: typeof parsed.soulsSeats === 'number' ? parsed.soulsSeats : 0,
        entries: parsed.entries,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
  } catch {
    // Ignore corrupt or blocked localStorage
  }
  return null;
}

function saveReservation(res: MemberReserveResult | null): void {
  try {
    if (res) localStorage.setItem(RESERVE_STORAGE_KEY, JSON.stringify(res));
    else localStorage.removeItem(RESERVE_STORAGE_KEY);
  } catch {
    // Ignore private-mode storage failures
  }
}

const seatsLabel = (n: number) => (n === 1 ? '1 seat' : `${n} seats`);

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg className={`rg-flourish ${className}`} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <path d="M4 60 C4 30 12 14 34 6" />
        <path d="M4 60 C30 60 48 52 58 30" />
        <path d="M14 46 c-6 -6 -2 -16 7 -14 c6 1 6 9 1 10 c-3 1 -5 -2 -3 -4" />
        <path d="M24 38 c4 -10 16 -12 20 -4" />
      </g>
      <circle cx="4" cy="60" r="2.4" fill="currentColor" />
    </svg>
  );
}

function MangerCrownMark({ className = '' }: { className?: string }) {
  return (
    <svg className={`rg-manger ${className}`} viewBox="0 0 120 92" aria-hidden="true" focusable="false">
      <g className="rg-manger__crown">
        <path d="M38 30 L34 8 L48 20 L60 4 L72 20 L86 8 L82 30 Z" />
        <circle cx="34" cy="7" r="3" />
        <circle cx="60" cy="3.5" r="3" />
        <circle cx="86" cy="7" r="3" />
        <rect x="37" y="29" width="46" height="5" rx="1.5" />
      </g>
      <path
        className="rg-manger__straw"
        d="M18 46 L24 36 L28 44 L34 33 L40 43 L46 34 L52 43 L58 33 L64 43 L70 34 L76 43 L82 33 L88 44 L94 36 L100 46 Z"
      />
      <g className="rg-manger__wood">
        <path d="M14 45 H106 L96 66 H24 Z" />
        <path d="M30 64 L44 64 L30 90 L20 90 Z" />
        <path d="M76 64 L90 64 L100 90 L90 90 Z" />
      </g>
    </svg>
  );
}

function PeopleGlyphs({ count }: { count: number }) {
  const safe = Number.isFinite(count) ? Math.max(0, Math.min(50, count)) : 0;
  const shown = Math.min(safe, MAX_PEOPLE_GLYPHS);
  return (
    <span className="rg-people" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className="rg-people__seat-token"
          style={{ animationDelay: `${i * 30}ms` }}
        >
          <svg className="rg-people__flame" viewBox="0 0 16 16">
            <path d="M8 1 L9.6 5.4 L14 7 L9.6 8.6 L8 13 L6.4 8.6 L2 7 L6.4 5.4 Z" />
          </svg>
          <svg className="rg-people__icon" viewBox="0 0 24 24">
            <circle cx="12" cy="7.5" r="4" />
            <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" />
          </svg>
        </span>
      ))}
      {safe > MAX_PEOPLE_GLYPHS && <span className="rg-people__more">+{safe - MAX_PEOPLE_GLYPHS}</span>}
    </span>
  );
}

function EventFacts({ variant }: { variant: 'hero' | 'ticket' }) {
  return (
    <dl className={`rg-facts rg-facts--${variant}`}>
      <div className="rg-facts__row">
        <dt>
          <CalendarIcon size={18} />
          <span className="visually-hidden">Date</span>
        </dt>
        <dd>
          <strong>{KING_OF_GLORY_INVITE.dateLabel}</strong>
          <span>Christmas Celebration</span>
        </dd>
      </div>
      <div className="rg-facts__row">
        <dt>
          <TimerClockIcon size={18} />
          <span className="visually-hidden">Time</span>
        </dt>
        <dd>
          <strong>{KING_OF_GLORY_INVITE.timeLabel}</strong>
          <span>Please arrive by {KING_OF_GLORY_INVITE.arriveByLabel}</span>
        </dd>
      </div>
      <div className="rg-facts__row">
        <dt>
          <MapPinIcon size={18} />
          <span className="visually-hidden">Venue</span>
        </dt>
        <dd>
          <strong>
            {venue.building}, {venue.floor}
          </strong>
          <span>
            {venue.room} · {variant === 'ticket' ? VENUE_ADDRESS_LABEL : 'Jalan Dato Abdullah Tahir, Johor Bahru'}
          </span>
        </dd>
      </div>
    </dl>
  );
}

function BrandBar() {
  return (
    <header className="rg-brand">
      <span className="rg-brand__mark" aria-hidden="true">
        <MangerCrownMark />
      </span>
      <span className="rg-brand__name">{KING_OF_GLORY_INVITE.churchShortName}</span>
      <span className="rg-brand__church">CHURCH MEMBER RESERVATION</span>
    </header>
  );
}

function MemberReserveHero({ crown }: { crown: CrownStatusResponse | null }) {
  return (
    <section className="rg-hero rg-shadow" aria-labelledby="mr-hero-title">
      <div className="rg-stamp rg-stamp--red">
        <div className="rg-stamp__paper">
          <div className="rg-hero__panel">
            <div className="rg-foil-sheen" aria-hidden="true" />
            <CornerFlourish className="rg-flourish--tl" />
            <CornerFlourish className="rg-flourish--tr" />
            <CornerFlourish className="rg-flourish--bl" />
            <CornerFlourish className="rg-flourish--br" />
            <p className="rg-hero__eyebrow">Church Members · Seats &amp; Souls</p>
            <h1 id="mr-hero-title" className="rg-hero__title">
              Reserve your Christmas seats &amp; souls
            </h1>
            <p className="rg-hero__lead">
              Book your own seat for our Christmas Celebration and reserve seats for every friend, family member, or
              new soul you’re bringing along.
            </p>
            <EventFacts variant="hero" />

            {crown && (
              <div className="mr-crown-meter" aria-label="Church Christmas seats progress">
                <div className="mr-crown-meter__top">
                  <span className="mr-crown-meter__label">
                    <CrownIcon size={15} />
                    <span>King of Glory Crown</span>
                  </span>
                  <strong className="mr-crown-meter__count">
                    {crown.totalProgressSouls.toLocaleString()} / {crown.targetSouls.toLocaleString()} seats
                  </strong>
                </div>
                <div className="mr-crown-meter__track" aria-hidden="true">
                  <div
                    className="mr-crown-meter__fill"
                    style={{ width: `${Math.min(100, Math.max(2, crown.fillPercentage))}%` }}
                  />
                </div>
              </div>
            )}

            <MangerCrownMark className="rg-hero__manger" />
          </div>
        </div>
      </div>
    </section>
  );
}

interface MemberReservePageProps {
  settings?: EventSettings;
}

export function MemberReservePage({ settings }: MemberReservePageProps = {}) {
  const formIdPrefix = useId();
  const [completed, setCompleted] = useState<MemberReserveResult | null>(() => loadSavedReservation());
  const [justReserved, setJustReserved] = useState(false);
  const [crownStatus, setCrownStatus] = useState<CrownStatusResponse | null>(null);

  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [churchZone, setChurchZone] = useState('');
  const [includeSelf, setIncludeSelf] = useState(true);
  const [memberSeats, setMemberSeats] = useState<number>(1);
  const [souls, setSouls] = useState<SoulDraft[]>(() => [createEmptySoul()]);

  const [errors, setErrors] = useState<FormErrors>({ souls: {} });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const batchRequestIdRef = useRef<string>(newBatchRequestId());
  const announceTimerRef = useRef<number | undefined>(undefined);
  const memberNameRef = useRef<HTMLInputElement>(null);
  const memberPhoneRef = useRef<HTMLInputElement>(null);
  const churchZoneRef = useRef<HTMLSelectElement>(null);
  const doneHeadingRef = useRef<HTMLHeadingElement>(null);
  const soulNameRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const soulPhoneRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => () => window.clearTimeout(announceTimerRef.current), []);

  useEffect(() => {
    let active = true;
    fetchCrownStatus()
      .then((status) => {
        if (active) setCrownStatus(status);
      })
      .catch(() => {
        // Form works even if live crown counter is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const availableZones =
    crownStatus?.churchZones && crownStatus.churchZones.length > 0
      ? crownStatus.churchZones
      : settings?.churchZones && settings.churchZones.length > 0
        ? settings.churchZones
        : [...DEFAULT_CHURCH_ZONES];

  const announcePolite = (msg: string) => {
    window.clearTimeout(announceTimerRef.current);
    announceTimerRef.current = window.setTimeout(() => setAnnouncement(msg), 350);
  };

  const validateMemberField = (field: 'memberName' | 'memberPhone' | 'churchZone', value: string): string | undefined => {
    const trimmed = value.trim();
    if (field === 'memberName') {
      return trimmed.length < 2 ? 'Please enter your name (at least 2 characters).' : undefined;
    }
    if (field === 'memberPhone') {
      if (!trimmed) return 'Please enter your WhatsApp number.';
      return !isPhonePlausible(trimmed)
        ? 'Please enter a valid mobile number, for example 012-345 6789.'
        : undefined;
    }
    return !trimmed ? 'Please choose your Home Church Zone.' : undefined;
  };

  const validateSoulRow = (row: SoulDraft, required: boolean): SoulRowErrors => {
    const nameTrim = row.name.trim();
    const phoneTrim = row.phone.trim();
    const hasAnyInput = nameTrim.length > 0 || phoneTrim.length > 0;
    if (!hasAnyInput && !required) return {};

    const rowErr: SoulRowErrors = {};
    if (nameTrim.length < 2) {
      rowErr.name = 'Please enter their name (at least 2 characters).';
    }
    if (!phoneTrim) {
      rowErr.phone = 'Please enter their WhatsApp / mobile number.';
    } else if (!isPhonePlausible(phoneTrim)) {
      rowErr.phone = 'Please enter a valid mobile number, e.g. 012-345 6789.';
    }
    return rowErr;
  };

  const handleMemberBlur = (field: 'memberName' | 'memberPhone' | 'churchZone', label: string, value: string) => {
    if (!touched[field]) return;
    const msg = validateMemberField(field, value);
    setErrors((prev) => ({ ...prev, [field]: msg }));
    if (msg) announcePolite(`${label}: ${msg}`);
    else setAnnouncement('');
  };

  const handleSoulChange = (key: string, patch: Partial<Omit<SoulDraft, 'key'>>) => {
    setSouls((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    if (patch.name !== undefined) {
      setTouched((prev) => ({ ...prev, [`${key}-name`]: true }));
      setErrors((prev) => ({
        ...prev,
        souls: { ...prev.souls, [key]: { ...prev.souls[key], name: undefined } },
      }));
    }
    if (patch.phone !== undefined) {
      setTouched((prev) => ({ ...prev, [`${key}-phone`]: true }));
      setErrors((prev) => ({
        ...prev,
        souls: { ...prev.souls, [key]: { ...prev.souls[key], phone: undefined } },
      }));
    }
    if (submitError) setSubmitError('');
  };

  const handleSoulBlur = (row: SoulDraft, field: 'name' | 'phone', index: number) => {
    const touchKey = `${row.key}-${field}`;
    if (!touched[touchKey]) return;
    const rowErr = validateSoulRow(row, false);
    setErrors((prev) => ({
      ...prev,
      souls: {
        ...prev.souls,
        [row.key]: {
          ...prev.souls[row.key],
          [field]: rowErr[field],
        },
      },
    }));
    const msg = rowErr[field];
    if (msg) announcePolite(`Friend ${index + 1} ${field}: ${msg}`);
  };

  const handleAddSoulRow = () => {
    if (souls.length >= MAX_SOULS) return;
    const fresh = createEmptySoul();
    setSouls((prev) => [...prev, fresh]);
    playCinematicSoftTouch(true);
    window.setTimeout(() => {
      soulNameRefs.current[fresh.key]?.focus();
    }, 30);
  };

  const handleRemoveSoulRow = (key: string) => {
    setSouls((prev) => prev.filter((row) => row.key !== key));
    setErrors((prev) => {
      const nextSouls = { ...prev.souls };
      delete nextSouls[key];
      return { ...prev, souls: nextSouls };
    });
    playCinematicSoftTouch(false);
  };

  const changeMemberSeats = (next: number) => {
    const clamped = Math.min(MAX_SEATS, Math.max(1, next));
    setMemberSeats(clamped);
    playCinematicSoftTouch(clamped > memberSeats);
  };

  const changeSoulSeats = (key: string, current: number, next: number) => {
    const clamped = Math.min(MAX_SEATS, Math.max(1, next));
    handleSoulChange(key, { seats: clamped });
    playCinematicSoftTouch(clamped > current);
  };

  // Active non-empty soul rows for live totals
  const filledSouls = souls.filter((s) => s.name.trim().length > 0 || s.phone.trim().length > 0);
  const selfSeatTotal = includeSelf ? memberSeats : 0;
  const soulsSeatTotal = filledSouls.reduce((sum, s) => sum + s.seats, 0);
  const totalSeatsPreview = selfSeatTotal + soulsSeatTotal;

  const submitButtonLabel = () => {
    if (totalSeatsPreview === 0) return 'Reserve seats';
    if (includeSelf && filledSouls.length > 0) {
      return `Reserve ${seatsLabel(totalSeatsPreview)} (You + ${filledSouls.length} ${
        filledSouls.length === 1 ? 'friend' : 'friends'
      })`;
    }
    if (includeSelf) {
      return memberSeats === 1 ? 'Reserve my seat' : `Reserve my ${memberSeats} seats`;
    }
    return `Reserve ${seatsLabel(soulsSeatTotal)} for ${filledSouls.length} ${
      filledSouls.length === 1 ? 'soul / friend' : 'souls / friends'
    }`;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    const nextMemberNameErr = validateMemberField('memberName', memberName);
    const nextMemberPhoneErr = validateMemberField('memberPhone', memberPhone);
    const nextZoneErr = validateMemberField('churchZone', churchZone);

    const nextSoulErrors: Record<string, SoulRowErrors> = {};
    let firstInvalidSoulTarget: { key: string; field: 'name' | 'phone' } | null = null;

    const activeSouls = souls.filter((row) => row.name.trim().length > 0 || row.phone.trim().length > 0);

    // If member unchecked their own seat AND didn't fill any friend, require the first soul row (or add one)
    if (!includeSelf && activeSouls.length === 0) {
      let targetKey = souls[0]?.key;
      if (!targetKey) {
        const fresh = createEmptySoul();
        targetKey = fresh.key;
        setSouls([fresh]);
      }
      nextSoulErrors[targetKey] = {
        name: 'Please add at least one soul or friend, or check “Reserve my own seat”.',
      };
      firstInvalidSoulTarget = { key: targetKey, field: 'name' };
    } else {
      for (const row of activeSouls) {
        const rowErr = validateSoulRow(row, true);
        if (rowErr.name || rowErr.phone) {
          nextSoulErrors[row.key] = rowErr;
          if (!firstInvalidSoulTarget) {
            firstInvalidSoulTarget = {
              key: row.key,
              field: rowErr.name ? 'name' : 'phone',
            };
          }
        }
      }
    }

    setErrors({
      memberName: nextMemberNameErr,
      memberPhone: nextMemberPhoneErr,
      churchZone: nextZoneErr,
      souls: nextSoulErrors,
    });

    if (nextMemberNameErr) {
      memberNameRef.current?.focus();
      return;
    }
    if (nextMemberPhoneErr) {
      memberPhoneRef.current?.focus();
      return;
    }
    if (nextZoneErr) {
      churchZoneRef.current?.focus();
      return;
    }
    if (firstInvalidSoulTarget) {
      const refMap = firstInvalidSoulTarget.field === 'name' ? soulNameRefs.current : soulPhoneRefs.current;
      window.setTimeout(() => refMap[firstInvalidSoulTarget!.key]?.focus(), 20);
      return;
    }

    setSubmitting(true);
    try {
      const { reservation, crownStatus: updatedCrown } = await submitMemberReservation({
        memberName: memberName.trim(),
        memberPhone: memberPhone.trim(),
        churchZone: churchZone.trim(),
        includeSelf,
        memberSeats: includeSelf ? memberSeats : undefined,
        souls: activeSouls.map((row) => ({
          name: row.name.trim(),
          phone: row.phone.trim(),
          seats: row.seats,
        })),
        clientRequestId: batchRequestIdRef.current,
      });

      saveReservation(reservation);
      setCrownStatus(updatedCrown);
      setJustReserved(true);
      setCompleted(reservation);
      playCinematicConfirmationSound();
      batchRequestIdRef.current = newBatchRequestId();
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.setTimeout(() => doneHeadingRef.current?.focus(), 60);
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'We couldn’t save your reservation right now. Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  /** Keeps church member details pre-filled and lets them quickly add more souls/friends! */
  const handleAddMoreFriends = () => {
    const prev = completed;
    saveReservation(null);
    setCompleted(null);
    setJustReserved(false);
    if (prev) {
      setMemberName(prev.memberName);
      setMemberPhone(prev.memberPhone);
      setChurchZone(prev.churchZone);
    }
    setIncludeSelf(false);
    setMemberSeats(1);
    const fresh = createEmptySoul();
    setSouls([fresh]);
    setErrors({ souls: {} });
    setTouched({});
    setSubmitError('');
    batchRequestIdRef.current = newBatchRequestId();
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.setTimeout(() => soulNameRefs.current[fresh.key]?.focus(), 60);
  };

  const handleStartFresh = () => {
    saveReservation(null);
    setCompleted(null);
    setJustReserved(false);
    setMemberName('');
    setMemberPhone('');
    setChurchZone('');
    setIncludeSelf(true);
    setMemberSeats(1);
    setSouls([createEmptySoul()]);
    setErrors({ souls: {} });
    setTouched({});
    setSubmitError('');
    batchRequestIdRef.current = newBatchRequestId();
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.setTimeout(() => memberNameRef.current?.focus(), 60);
  };

  return (
    <div className="rg">
      <BrandBar />

      {completed ? (
        <MemberReserveDone
          reservation={completed}
          justReserved={justReserved}
          crownStatus={crownStatus}
          headingRef={doneHeadingRef}
          onAddMoreFriends={handleAddMoreFriends}
          onStartFresh={handleStartFresh}
        />
      ) : (
        <div className="rg-layout">
          <MemberReserveHero crown={crownStatus} />

          <section className="rg-card" aria-labelledby="mr-form-title">
            <p className="rg-step">
              <span className="rg-step__dot rg-step__dot--on" aria-hidden="true" />
              <span className="rg-step__dot" aria-hidden="true" />
              <span>Church Member Reservation</span>
            </p>
            <h2 id="mr-form-title" className="rg-card__title">
              Reserve seats for yourself &amp; souls
            </h2>
            <p className="rg-card__sub">
              Enter your details, then add the name and WhatsApp number of every friend or new soul you’re bringing.
            </p>

            <form
              className="rg-form"
              action="/api/public/member-reserve"
              method="post"
              noValidate
              aria-labelledby="mr-form-title"
              onSubmit={handleSubmit}
            >
              {/* Section 1: Church Member Details */}
              <fieldset className="mr-fieldset">
                <legend className="mr-legend">1. Your Details (Church Member)</legend>

                <div className="rg-field">
                  <label htmlFor={`${formIdPrefix}-memberName`} className="rg-label">
                    Your name <span className="mr-req" aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={memberNameRef}
                    id={`${formIdPrefix}-memberName`}
                    name="memberName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="next"
                    className="rg-input"
                    value={memberName}
                    aria-invalid={errors.memberName ? 'true' : 'false'}
                    aria-describedby={errors.memberName ? `${formIdPrefix}-memberName-err` : undefined}
                    onChange={(e) => {
                      setMemberName(e.target.value);
                      setTouched((prev) => ({ ...prev, memberName: true }));
                      if (errors.memberName) setErrors((prev) => ({ ...prev, memberName: undefined }));
                      if (submitError) setSubmitError('');
                    }}
                    onBlur={() => handleMemberBlur('memberName', 'Your name', memberName)}
                  />
                  {errors.memberName && (
                    <p id={`${formIdPrefix}-memberName-err`} className="rg-error">
                      <span role="img" aria-label="Error">⚠</span> {errors.memberName}
                    </p>
                  )}
                </div>

                <div className="rg-field">
                  <label htmlFor={`${formIdPrefix}-memberPhone`} className="rg-label">
                    Your WhatsApp number <span className="mr-req" aria-hidden="true">*</span>
                  </label>
                  <span id={`${formIdPrefix}-memberPhone-hint`} className="rg-hint">
                    e.g. 012-345 6789
                  </span>
                  <input
                    ref={memberPhoneRef}
                    id={`${formIdPrefix}-memberPhone`}
                    name="memberPhone"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={30}
                    autoComplete="tel"
                    enterKeyHint="next"
                    className="rg-input"
                    value={memberPhone}
                    aria-invalid={errors.memberPhone ? 'true' : 'false'}
                    aria-describedby={[
                      `${formIdPrefix}-memberPhone-hint`,
                      errors.memberPhone ? `${formIdPrefix}-memberPhone-err` : undefined,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onChange={(e) => {
                      setMemberPhone(e.target.value);
                      setTouched((prev) => ({ ...prev, memberPhone: true }));
                      if (errors.memberPhone) setErrors((prev) => ({ ...prev, memberPhone: undefined }));
                      if (submitError) setSubmitError('');
                    }}
                    onBlur={() => handleMemberBlur('memberPhone', 'Your WhatsApp number', memberPhone)}
                  />
                  {errors.memberPhone && (
                    <p id={`${formIdPrefix}-memberPhone-err`} className="rg-error">
                      <span role="img" aria-label="Error">⚠</span> {errors.memberPhone}
                    </p>
                  )}
                </div>

                <div className="rg-field">
                  <label htmlFor={`${formIdPrefix}-churchZone`} className="rg-label">
                    Home Church Zone <span className="mr-req" aria-hidden="true">*</span>
                  </label>
                  <select
                    ref={churchZoneRef}
                    id={`${formIdPrefix}-churchZone`}
                    name="churchZone"
                    required
                    className="rg-input mr-select"
                    value={churchZone}
                    aria-invalid={errors.churchZone ? 'true' : 'false'}
                    aria-describedby={errors.churchZone ? `${formIdPrefix}-churchZone-err` : undefined}
                    onChange={(e) => {
                      setChurchZone(e.target.value);
                      setTouched((prev) => ({ ...prev, churchZone: true }));
                      if (errors.churchZone) setErrors((prev) => ({ ...prev, churchZone: undefined }));
                      if (submitError) setSubmitError('');
                    }}
                    onBlur={() => handleMemberBlur('churchZone', 'Home Church Zone', churchZone)}
                  >
                    <option value="">Select your zone…</option>
                    {availableZones.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                  {errors.churchZone && (
                    <p id={`${formIdPrefix}-churchZone-err`} className="rg-error">
                      <span role="img" aria-label="Error">⚠</span> {errors.churchZone}
                    </p>
                  )}
                </div>

                {/* Self Seat Reservation Toggle + Stepper */}
                <div className={`mr-self-box ${includeSelf ? 'mr-self-box--on' : ''}`}>
                  <div className="mr-self-box__check-row">
                    <input
                      id={`${formIdPrefix}-includeSelf`}
                      name="includeSelf"
                      type="checkbox"
                      className="mr-checkbox"
                      checked={includeSelf}
                      onChange={(e) => {
                        setIncludeSelf(e.target.checked);
                        playCinematicSoftTouch(e.target.checked);
                        if (submitError) setSubmitError('');
                      }}
                    />
                    <label htmlFor={`${formIdPrefix}-includeSelf`} className="mr-self-box__label">
                      <strong>Reserve my own seat(s)</strong>
                      <span>Uncheck if you already booked your seat and only want to add new friends/souls.</span>
                    </label>
                  </div>

                  {includeSelf && (
                    <div className="mr-self-box__seats">
                      <span className="mr-self-box__seats-label">Seats for you / household:</span>
                      <div className="rg-stepper mr-stepper--compact">
                        <button
                          type="button"
                          className="rg-stepper__btn"
                          aria-label="Remove one seat for yourself"
                          disabled={memberSeats <= 1}
                          onClick={() => changeMemberSeats(memberSeats - 1)}
                        >
                          −
                        </button>
                        <input
                          id={`${formIdPrefix}-memberSeats`}
                          name="memberSeats"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={MAX_SEATS}
                          aria-label="Number of seats for yourself"
                          className="rg-stepper__input"
                          value={memberSeats}
                          onChange={(e) => {
                            const n = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(n)) {
                              setMemberSeats(Math.min(MAX_SEATS, Math.max(1, n)));
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="rg-stepper__btn"
                          aria-label="Add one seat for yourself"
                          disabled={memberSeats >= MAX_SEATS}
                          onClick={() => changeMemberSeats(memberSeats + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </fieldset>

              {/* Section 2: Souls & Friends You Are Bringing */}
              <fieldset className="mr-fieldset">
                <legend className="mr-legend">2. Souls &amp; Friends You’re Bringing</legend>
                <p className="rg-hint mr-souls-intro">
                  Add each friend, family member, or new soul with their name and WhatsApp number.
                  {includeSelf ? ' Leave blank if you’re only reserving for yourself right now.' : ''}
                </p>

                <div className="mr-soul-list">
                  {souls.map((row, idx) => {
                    const rowErr = errors.souls[row.key] || {};
                    const nameId = `${formIdPrefix}-soul-name-${row.key}`;
                    const phoneId = `${formIdPrefix}-soul-phone-${row.key}`;
                    const nameErrId = `${nameId}-err`;
                    const phoneErrId = `${phoneId}-err`;

                    return (
                      <div key={row.key} className="mr-soul-card">
                        <div className="mr-soul-card__head">
                          <span className="mr-soul-card__badge">Soul / Friend #{idx + 1}</span>
                          {(souls.length > 1 || includeSelf) && (
                            <button
                              type="button"
                              className="mr-soul-card__remove"
                              aria-label={`Remove Soul or Friend #${idx + 1}`}
                              onClick={() => handleRemoveSoulRow(row.key)}
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <div className="mr-soul-card__grid">
                          <div className="rg-field">
                            <label htmlFor={nameId} className="rg-label">
                              Friend / Soul name
                            </label>
                            <input
                              ref={(el) => {
                                soulNameRefs.current[row.key] = el;
                              }}
                              id={nameId}
                              name={`souls[${idx}][name]`}
                              type="text"
                              maxLength={80}
                              autoComplete="off"
                              autoCapitalize="words"
                              spellCheck={false}
                              enterKeyHint="next"
                              className="rg-input"
                              placeholder="e.g. Sarah Tan"
                              value={row.name}
                              aria-invalid={rowErr.name ? 'true' : 'false'}
                              aria-describedby={rowErr.name ? nameErrId : undefined}
                              onChange={(e) => handleSoulChange(row.key, { name: e.target.value })}
                              onBlur={() => handleSoulBlur(row, 'name', idx)}
                            />
                            {rowErr.name && (
                              <p id={nameErrId} className="rg-error">
                                <span role="img" aria-label="Error">⚠</span> {rowErr.name}
                              </p>
                            )}
                          </div>

                          <div className="rg-field">
                            <label htmlFor={phoneId} className="rg-label">
                              WhatsApp number
                            </label>
                            <input
                              ref={(el) => {
                                soulPhoneRefs.current[row.key] = el;
                              }}
                              id={phoneId}
                              name={`souls[${idx}][phone]`}
                              type="tel"
                              inputMode="tel"
                              maxLength={30}
                              autoComplete="off"
                              enterKeyHint="next"
                              className="rg-input"
                              placeholder="e.g. 016-778 8899"
                              value={row.phone}
                              aria-invalid={rowErr.phone ? 'true' : 'false'}
                              aria-describedby={rowErr.phone ? phoneErrId : undefined}
                              onChange={(e) => handleSoulChange(row.key, { phone: e.target.value })}
                              onBlur={() => handleSoulBlur(row, 'phone', idx)}
                            />
                            {rowErr.phone && (
                              <p id={phoneErrId} className="rg-error">
                                <span role="img" aria-label="Error">⚠</span> {rowErr.phone}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mr-soul-card__seats">
                          <span className="mr-soul-card__seats-label">Seats for this friend / family:</span>
                          <div className="rg-stepper mr-stepper--compact">
                            <button
                              type="button"
                              className="rg-stepper__btn"
                              aria-label={`Remove one seat for Soul or Friend #${idx + 1}`}
                              disabled={row.seats <= 1}
                              onClick={() => changeSoulSeats(row.key, row.seats, row.seats - 1)}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={MAX_SEATS}
                              aria-label={`Seats for Soul or Friend #${idx + 1}`}
                              className="rg-stepper__input"
                              value={row.seats}
                              onChange={(e) => {
                                const n = Number.parseInt(e.target.value, 10);
                                if (Number.isFinite(n)) {
                                  handleSoulChange(row.key, { seats: Math.min(MAX_SEATS, Math.max(1, n)) });
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="rg-stepper__btn"
                              aria-label={`Add one seat for Soul or Friend #${idx + 1}`}
                              disabled={row.seats >= MAX_SEATS}
                              onClick={() => changeSoulSeats(row.key, row.seats, row.seats + 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {souls.length < MAX_SOULS && (
                  <button
                    type="button"
                    className="rg-btn rg-btn--ghost rg-btn--block mr-add-soul-btn"
                    onClick={handleAddSoulRow}
                  >
                    <UserPlusIcon size={18} />
                    <span>
                      {souls.length === 0 ? 'Add a soul or friend' : 'Add another soul / friend'}
                    </span>
                  </button>
                )}
              </fieldset>

              {/* Live Total Seats Summary */}
              <div className="mr-summary-bar" aria-live="polite">
                <div className="mr-summary-bar__top">
                  <span className="mr-summary-bar__label">Total seats to reserve</span>
                  <strong className="mr-summary-bar__total">{seatsLabel(totalSeatsPreview)}</strong>
                </div>
                <div className="mr-summary-bar__meta">
                  {includeSelf && <span>Your seat: {seatsLabel(memberSeats)}</span>}
                  {filledSouls.length > 0 && (
                    <span>
                      Souls / friends ({filledSouls.length}): {seatsLabel(soulsSeatTotal)}
                    </span>
                  )}
                </div>
                {totalSeatsPreview > 0 && <PeopleGlyphs count={totalSeatsPreview} />}
              </div>

              {submitError && (
                <div className="rg-alert" role="alert">
                  {submitError}
                </div>
              )}

              <button type="submit" className="rg-btn rg-btn--primary rg-btn--block rg-btn--lg" disabled={submitting}>
                {submitting ? (
                  <>
                    <span className="rg-spinner rg-spinner--light" aria-hidden="true" />
                    <span>Saving reservation…</span>
                  </>
                ) : (
                  <span>{submitButtonLabel()}</span>
                )}
              </button>

              <p className="rg-trust">
                <ShieldCheckIcon size={16} />
                <span>Saved directly to the {KING_OF_GLORY_INVITE.churchShortName} Christmas welcome list.</span>
              </p>
            </form>
          </section>
        </div>
      )}

      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}

/* ==========================================================================
   After Reservation: Seat Roster, 1-Tap WhatsApp Invites, Directions & Map
   ========================================================================== */

interface MemberReserveDoneProps {
  reservation: MemberReserveResult;
  justReserved: boolean;
  crownStatus: CrownStatusResponse | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onAddMoreFriends: () => void;
  onStartFresh: () => void;
}

function MemberReserveDone({
  reservation,
  justReserved,
  crownStatus,
  headingRef,
  onAddMoreFriends,
  onStartFresh,
}: MemberReserveDoneProps) {
  const [icsError, setIcsError] = useState('');

  const downloadIcs = () => {
    try {
      const uidSeed = `member-${reservation.createdAt || Date.now()}`;
      const blob = new Blob([buildInviteIcsContent(uidSeed)], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cccjb-christmas-celebration.ics';
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setIcsError('');
    } catch {
      setIcsError('Couldn’t create the calendar file on this device. Try “Google Calendar” instead.');
    }
  };

  const invitedFriends = reservation.entries.filter((e) => !e.isSelf);

  return (
    <div className="rg-done">
      {justReserved && <ConfettiBurst intensity="high" />}

      <section className="rg-ticket-wrap" aria-labelledby="mr-done-title">
        <div className="rg-shadow">
          <div className="rg-stamp rg-stamp--cream">
            <div className="rg-stamp__paper">
              <div className="rg-ticket">
                <div className="rg-foil-sheen" aria-hidden="true" />
                <div className="rg-ticket__main">
                  <p className="rg-step rg-step--done">
                    <span className="rg-step__dot rg-step__dot--on" aria-hidden="true" />
                    <span className="rg-step__dot rg-step__dot--on" aria-hidden="true" />
                    <span>All set · {reservation.churchZone}</span>
                  </p>
                  <h2 id="mr-done-title" ref={headingRef} tabIndex={-1} className="rg-ticket__title">
                    <CheckCircleIcon size={26} className="rg-ticket__check" />
                    <span>Seats reserved, {reservation.memberName}!</span>
                  </h2>
                  <p className="rg-ticket__lead">
                    We’ve saved <strong>{seatsLabel(reservation.totalSeats)}</strong> for our Christmas Celebration.
                    {invitedFriends.length > 0
                      ? ' Tap below to send a warm WhatsApp invitation straight to each friend you’re bringing!'
                      : ' See you at our Christmas Celebration!'}
                  </p>

                  {/* Reserved Seat Roster */}
                  <ul className="mr-roster" aria-label="Reserved seats list">
                    {reservation.entries.map((entry) => (
                      <li key={entry.id} className={`mr-roster__item ${entry.isSelf ? 'mr-roster__item--self' : ''}`}>
                        <div className="mr-roster__info">
                          <div className="mr-roster__name-row">
                            <strong>{entry.name}</strong>
                            <span className={`mr-roster__tag ${entry.isSelf ? 'mr-roster__tag--self' : ''}`}>
                              {entry.isSelf ? 'Your seat' : 'Soul / Friend'} · {seatsLabel(entry.seats)}
                            </span>
                          </div>
                          {entry.phone && <span className="mr-roster__phone">{entry.phone}</span>}
                        </div>

                        {entry.whatsappInviteUrl && (
                          <a
                            href={entry.whatsappInviteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mr-roster__wa-btn"
                          >
                            <WhatsAppIcon size={16} />
                            <span>Send Invite</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>

                  {crownStatus && (
                    <div className="mr-done-crown">
                      <CrownIcon size={18} />
                      <span>
                        Church Christmas Progress:{' '}
                        <strong>
                          {crownStatus.totalProgressSouls.toLocaleString()} / {crownStatus.targetSouls.toLocaleString()} seats
                        </strong>{' '}
                        ({crownStatus.fillPercentage}%)
                      </span>
                    </div>
                  )}

                  <EventFacts variant="ticket" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rg-actions">
          <a className="rg-btn rg-btn--primary" href={VENUE_NAV_LINKS.googleMaps} target="_blank" rel="noopener noreferrer">
            <MapPinIcon size={18} />
            <span>Directions in Google Maps</span>
          </a>
          <a className="rg-btn rg-btn--waze" href={VENUE_NAV_LINKS.waze} target="_blank" rel="noopener noreferrer">
            <WazeIcon size={18} />
            <span>Open in Waze</span>
          </a>
          <a
            className="rg-btn rg-btn--ghost"
            href={buildInviteGoogleCalendarUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            <CalendarIcon size={18} />
            <span>Add to Google Calendar</span>
          </a>
          <button type="button" className="rg-btn rg-btn--ghost" onClick={downloadIcs}>
            <DownloadIcon size={18} />
            <span>Apple / Outlook calendar</span>
          </button>
        </div>
        {icsError && (
          <p className="rg-error rg-actions__error" role="alert">
            {icsError}
          </p>
        )}
      </section>

      <div className="mr-done-more">
        <p>Bringing more friends or souls?</p>
        <div className="mr-done-more__btns">
          <button type="button" className="rg-btn rg-btn--primary" onClick={onAddMoreFriends}>
            <UserPlusIcon size={18} />
            <span>Add more souls / friends</span>
          </button>
          <button type="button" className="rg-btn rg-btn--ghost" onClick={onStartFresh}>
            Reserve for another member
          </button>
        </div>
      </div>

      <section className="rg-route" aria-labelledby="mr-route-title">
        <div className="rg-route__head">
          <h2 id="mr-route-title" className="rg-route__title">
            Your way to {venue.building}
          </h2>
          <p className="rg-route__sub">
            Tap each stop to fly there on the map. The tower lit up in gold is where we’ll be.
          </p>
        </div>
        <VenueMap />
      </section>
    </div>
  );
}
