import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import type {
  EventSettings,
  ExistingMemberReservationLookup,
  MemberReserveResult,
} from '../types.ts';
import { lookupMemberByPhone, submitMemberReservation } from '../lib/api.ts';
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
  DownloadIcon,
  MapPinIcon,
  QrBoardIcon,
  ShieldCheckIcon,
  TimerClockIcon,
  UserPlusIcon,
  WazeIcon,
  WhatsAppIcon,
} from '../components/Icons.tsx';
import { ConfettiBurst } from '../components/ConfettiBurst.tsx';
import { VenueMap } from '../register/VenueMap.tsx';
import { RESERVE_COPY, type ReserveCopy, type ReserveLang } from './reserveCopy.ts';

const RESERVE_STORAGE_KEY = 'ccc_kog_member_reserve_v1';
const LANG_STORAGE_KEY = 'ccc_kog_reserve_lang_v1';
const MAX_SEATS = KING_OF_GLORY_INVITE.maxSeatsPerRegistration;
const MAX_FRIENDS = 20;
const MAX_PEOPLE_GLYPHS = 10;
const { venue } = KING_OF_GLORY_INVITE;

interface FriendDraft {
  key: string;
  existingId?: number;
  name: string;
  phone: string;
  seats: number;
}

interface FriendRowErrors {
  name?: string;
  phone?: string;
}

interface FormErrors {
  memberName?: string;
  memberPhone?: string;
  friends: Record<string, FriendRowErrors>;
}

function resolveInitialLang(): ReserveLang {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('lang') || '').toLowerCase();
    if (q === 'ta' || q === 'tamil') return 'ta';
    if (q === 'en' || q === 'english') return 'en';
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ta' || saved === 'en') return saved;
  } catch {
    // Ignore storage / URL errors
  }
  return 'en';
}

function persistLang(lang: ReserveLang): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore private-mode storage errors
  }
}

function makeDraftKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyFriend(): FriendDraft {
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
      Array.isArray(parsed.entries) &&
      parsed.entries.length > 0
    ) {
      return {
        memberName: parsed.memberName,
        memberPhone: typeof parsed.memberPhone === 'string' ? parsed.memberPhone : '',
        churchZone: typeof parsed.churchZone === 'string' ? parsed.churchZone : 'Johor Bahru',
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

function EventFacts({ variant, copy }: { variant: 'hero' | 'ticket'; copy: ReserveCopy }) {
  return (
    <dl className={`rg-facts rg-facts--${variant}`}>
      <div className="rg-facts__row">
        <dt>
          <CalendarIcon size={18} />
          <span className="visually-hidden">Date</span>
        </dt>
        <dd>
          <strong>{copy.dateLabel}</strong>
          <span>{copy.eventSub}</span>
        </dd>
      </div>
      <div className="rg-facts__row">
        <dt>
          <TimerClockIcon size={18} />
          <span className="visually-hidden">Time</span>
        </dt>
        <dd>
          <strong>{KING_OF_GLORY_INVITE.timeLabel}</strong>
          <span>{copy.timeArriveBy}</span>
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
            {variant === 'ticket' ? `${venue.room} · ${VENUE_ADDRESS_LABEL}` : copy.venueSubHero}
          </span>
        </dd>
      </div>
    </dl>
  );
}

function BrandBar({
  lang,
  copy,
  onChangeLang,
}: {
  lang: ReserveLang;
  copy: ReserveCopy;
  onChangeLang: (next: ReserveLang) => void;
}) {
  return (
    <header className="rg-brand mr-brand">
      <div className="mr-brand__left">
        <span className="rg-brand__mark" aria-hidden="true">
          <MangerCrownMark />
        </span>
        <div className="mr-brand__titles">
          <span className="rg-brand__name">{KING_OF_GLORY_INVITE.churchShortName}</span>
          <span className="mr-brand__sub">{copy.brandSub}</span>
        </div>
      </div>

      <div className="mr-lang-switch" role="group" aria-label={copy.langSwitchAria}>
        <button
          type="button"
          lang="en"
          aria-pressed={lang === 'en'}
          className={`mr-lang-switch__btn ${lang === 'en' ? 'is-active' : ''}`}
          onClick={() => onChangeLang('en')}
        >
          English
        </button>
        <button
          type="button"
          lang="ta"
          aria-pressed={lang === 'ta'}
          className={`mr-lang-switch__btn ${lang === 'ta' ? 'is-active' : ''}`}
          onClick={() => onChangeLang('ta')}
        >
          தமிழ்
        </button>
      </div>
    </header>
  );
}

function MemberReserveHero({ copy }: { copy: ReserveCopy }) {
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
            <p className="rg-hero__eyebrow">{copy.heroEyebrow}</p>
            <h1 id="mr-hero-title" className="rg-hero__title">
              {copy.heroTitle}
            </h1>
            <p className="rg-hero__lead">{copy.heroLead}</p>
            <EventFacts variant="hero" copy={copy} />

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

export function MemberReservePage(_props: MemberReservePageProps = {}) {
  const formIdPrefix = useId();
  const [lang, setLang] = useState<ReserveLang>(() => resolveInitialLang());
  const copy = RESERVE_COPY[lang];

  const [completed, setCompleted] = useState<MemberReserveResult | null>(() => loadSavedReservation());
  const [justReserved, setJustReserved] = useState(false);

  const [memberPhone, setMemberPhone] = useState('');
  const [memberName, setMemberName] = useState('');
  const [includeSelf, setIncludeSelf] = useState(true);
  const [memberSeats, setMemberSeats] = useState<number>(1);
  const [friends, setFriends] = useState<FriendDraft[]>(() => [createEmptyFriend()]);

  // Privacy-preserving phone-first autofill state (existing /reserve reservation OR past REVIVAL CONFERENCE record)
  const [autofillState, setAutofillState] = useState<
    | { kind: 'idle' }
    | {
        kind: 'applied';
        source: 'reservation' | 'revival';
        name: string;
        pastSeats: number;
        guestCount: number;
      }
    | {
        kind: 'suggested';
        source: 'reservation' | 'revival';
        name: string;
        pastSeats: number;
        guestCount: number;
        existingReservation?: ExistingMemberReservationLookup;
      }
  >({ kind: 'idle' });
  const [seatsPrefillNotice, setSeatsPrefillNotice] = useState<'none' | 'prompt' | 'confirmed'>('none');
  const [seatsPrefillSource, setSeatsPrefillSource] = useState<'reservation' | 'revival'>('revival');
  const [pastTicketsCount, setPastTicketsCount] = useState<number>(1);
  const [existingGuestsCount, setExistingGuestsCount] = useState<number>(0);

  const lastLookedUpDigitsRef = useRef<string>('');
  const nameManuallyEditedRef = useRef<boolean>(false);
  const seatsManuallyEditedRef = useRef<boolean>(false);
  const friendsManuallyEditedRef = useRef<boolean>(false);
  const friendsFromLookupRef = useRef<boolean>(false);

  const [errors, setErrors] = useState<FormErrors>({ friends: {} });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const batchRequestIdRef = useRef<string>(newBatchRequestId());
  const announceTimerRef = useRef<number | undefined>(undefined);
  const memberPhoneRef = useRef<HTMLInputElement>(null);
  const memberNameRef = useRef<HTMLInputElement>(null);
  const friendsSectionRef = useRef<HTMLFieldSetElement>(null);
  const doneHeadingRef = useRef<HTMLHeadingElement>(null);
  const friendNameRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const friendPhoneRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => () => window.clearTimeout(announceTimerRef.current), []);

  const handleChangeLang = (next: ReserveLang) => {
    setLang(next);
    persistLang(next);
    playCinematicSoftTouch(next === 'ta');
  };

  const buildFriendsFromExisting = (existing: ExistingMemberReservationLookup): FriendDraft[] => {
    const savedRows: FriendDraft[] = existing.guests.slice(0, MAX_FRIENDS).map((g) => ({
      key: `existing-${g.id}`,
      existingId: g.id,
      name: g.name,
      phone: g.phone,
      seats: Math.min(MAX_SEATS, Math.max(1, Number(g.seats) || 1)),
    }));
    if (savedRows.length < MAX_FRIENDS) {
      savedRows.push(createEmptyFriend());
    }
    return savedRows;
  };

  // Debounced exact-phone lookup against existing /reserve records first, then JB REVIVAL CONFERENCE directory
  useEffect(() => {
    const digits = memberPhone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) {
      if (digits.length < 7) {
        lastLookedUpDigitsRef.current = '';
        setAutofillState({ kind: 'idle' });
        setSeatsPrefillNotice('none');
        setExistingGuestsCount(0);
        if (friendsFromLookupRef.current && !friendsManuallyEditedRef.current) {
          friendsFromLookupRef.current = false;
          setFriends([createEmptyFriend()]);
        }
      }
      return;
    }
    if (digits === lastLookedUpDigitsRef.current) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      lastLookedUpDigitsRef.current = digits;
      try {
        const res = await lookupMemberByPhone(memberPhone);
        if (cancelled) return;
        if (res.matched && res.name) {
          const source: 'reservation' | 'revival' =
            res.source === 'reservation' ? 'reservation' : 'revival';
          const existing = res.existingReservation;
          const guestCount = existing?.guests.length ?? 0;
          const pastSeats = Math.min(
            MAX_SEATS,
            Math.max(
              1,
              source === 'reservation' && existing?.hasSelf
                ? Number(existing.memberSeats) || 1
                : Number(res.defaultSeats) || 1
            )
          );
          setPastTicketsCount(pastSeats);
          setExistingGuestsCount(guestCount);

          const currentName = memberName.trim();
          const shouldAutoApplyName = !currentName || !nameManuallyEditedRef.current;
          const matchesExistingName = currentName.toLowerCase() === res.name.toLowerCase();

          if (shouldAutoApplyName) {
            setMemberName(res.name);
            setErrors((prev) => ({ ...prev, memberName: undefined }));
            setAutofillState({ kind: 'applied', source, name: res.name, pastSeats, guestCount });
            playCinematicSoftTouch(true);
            setAnnouncement(
              source === 'reservation'
                ? copy.autofillReservedApplied(res.name, guestCount)
                : copy.autofillApplied(res.name)
            );
          } else if (!matchesExistingName) {
            setAutofillState({
              kind: 'suggested',
              source,
              name: res.name,
              pastSeats,
              guestCount,
              existingReservation: existing,
            });
          } else {
            setAutofillState({ kind: 'applied', source, name: res.name, pastSeats, guestCount });
          }

          if (shouldAutoApplyName || matchesExistingName) {
            // Autofill existing reserved family seats OR past REVIVAL CONFERENCE ticket count
            if (!seatsManuallyEditedRef.current) {
              if (source === 'reservation' && existing) {
                if (existing.hasSelf) {
                  setIncludeSelf(true);
                  setMemberSeats(pastSeats);
                  setSeatsPrefillSource('reservation');
                  setSeatsPrefillNotice('prompt');
                } else if (includeSelf) {
                  setMemberSeats(pastSeats);
                  setSeatsPrefillSource('revival');
                  setSeatsPrefillNotice('none');
                }
              } else if (includeSelf) {
                setMemberSeats(pastSeats);
                setSeatsPrefillSource('revival');
                setSeatsPrefillNotice('prompt');
              }
            }

            // Autofill existing reserved invited guests (+ 1 ready blank card to add more faster)
            if (source === 'reservation' && existing && existing.guests.length > 0) {
              setFriends((curr) => {
                const hasManualTypedFriends =
                  friendsManuallyEditedRef.current &&
                  curr.some((r) => !r.existingId && (r.name.trim().length > 0 || r.phone.trim().length > 0));
                if (hasManualTypedFriends) return curr;
                friendsFromLookupRef.current = true;
                return buildFriendsFromExisting(existing);
              });
            } else if (friendsFromLookupRef.current && !friendsManuallyEditedRef.current) {
              friendsFromLookupRef.current = false;
              setFriends([createEmptyFriend()]);
            }
          }
        } else {
          setAutofillState({ kind: 'idle' });
          setSeatsPrefillNotice('none');
          setExistingGuestsCount(0);
          if (friendsFromLookupRef.current && !friendsManuallyEditedRef.current) {
            friendsFromLookupRef.current = false;
            setFriends([createEmptyFriend()]);
          }
        }
      } catch {
        // Silently degrade if rate-limited or offline
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [memberPhone, memberName, includeSelf, copy]);

  const announcePolite = (msg: string) => {
    window.clearTimeout(announceTimerRef.current);
    announceTimerRef.current = window.setTimeout(() => setAnnouncement(msg), 350);
  };

  const validateMemberField = (field: 'memberName' | 'memberPhone', value: string): string | undefined => {
    const trimmed = value.trim();
    if (field === 'memberName') {
      return trimmed.length < 2 ? copy.errMemberName : undefined;
    }
    if (!trimmed) return copy.errMemberPhoneEmpty;
    return !isPhonePlausible(trimmed) ? copy.errMemberPhoneInvalid : undefined;
  };

  const validateFriendRow = (row: FriendDraft, required: boolean): FriendRowErrors => {
    const nameTrim = row.name.trim();
    const phoneTrim = row.phone.trim();
    const hasAnyInput = nameTrim.length > 0 || phoneTrim.length > 0;
    if (!hasAnyInput && !required) return {};

    const rowErr: FriendRowErrors = {};
    if (nameTrim.length < 2) {
      rowErr.name = copy.errFriendName;
    }
    if (!phoneTrim) {
      rowErr.phone = copy.errFriendPhoneEmpty;
    } else if (!isPhonePlausible(phoneTrim)) {
      rowErr.phone = copy.errFriendPhoneInvalid;
    }
    return rowErr;
  };

  const handleMemberBlur = (field: 'memberName' | 'memberPhone', label: string, value: string) => {
    if (!touched[field]) return;
    const msg = validateMemberField(field, value);
    setErrors((prev) => ({ ...prev, [field]: msg }));
    if (msg) announcePolite(`${label}: ${msg}`);
    else setAnnouncement('');
  };

  const handleFriendChange = (key: string, patch: Partial<Omit<FriendDraft, 'key'>>) => {
    friendsManuallyEditedRef.current = true;
    setFriends((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    if (patch.name !== undefined) {
      setTouched((prev) => ({ ...prev, [`${key}-name`]: true }));
      setErrors((prev) => ({
        ...prev,
        friends: { ...prev.friends, [key]: { ...prev.friends[key], name: undefined } },
      }));
    }
    if (patch.phone !== undefined) {
      setTouched((prev) => ({ ...prev, [`${key}-phone`]: true }));
      setErrors((prev) => ({
        ...prev,
        friends: { ...prev.friends, [key]: { ...prev.friends[key], phone: undefined } },
      }));
    }
    if (submitError) setSubmitError('');
  };

  const handleFriendBlur = (row: FriendDraft, field: 'name' | 'phone', index: number) => {
    const touchKey = `${row.key}-${field}`;
    if (!touched[touchKey]) return;
    const rowErr = validateFriendRow(row, false);
    setErrors((prev) => ({
      ...prev,
      friends: {
        ...prev.friends,
        [row.key]: {
          ...prev.friends[row.key],
          [field]: rowErr[field],
        },
      },
    }));
    const msg = rowErr[field];
    if (msg) announcePolite(`${copy.friendBadge(index + 1)}: ${msg}`);
  };

  const handleAddFriendRow = () => {
    if (friends.length >= MAX_FRIENDS) return;
    const fresh = createEmptyFriend();
    setFriends((prev) => [...prev, fresh]);
    playCinematicSoftTouch(true);
    window.setTimeout(() => {
      friendNameRefs.current[fresh.key]?.focus();
    }, 30);
  };

  const handleRemoveFriendRow = (key: string) => {
    setFriends((prev) => prev.filter((row) => row.key !== key));
    setErrors((prev) => {
      const nextFriends = { ...prev.friends };
      delete nextFriends[key];
      return { ...prev, friends: nextFriends };
    });
    playCinematicSoftTouch(false);
  };

  const changeMemberSeats = (next: number) => {
    const clamped = Math.min(MAX_SEATS, Math.max(1, next));
    setMemberSeats(clamped);
    seatsManuallyEditedRef.current = true;
    playCinematicSoftTouch(clamped > memberSeats);
  };

  const handleConfirmFamilySeatsAndMove = () => {
    setSeatsPrefillNotice('confirmed');
    seatsManuallyEditedRef.current = true;
    playCinematicSoftTouch(true);
    const firstBlank = friends.find((f) => !f.existingId && f.name.trim().length === 0);
    let targetKey = firstBlank?.key || friends[0]?.key;
    if (!targetKey) {
      const fresh = createEmptyFriend();
      targetKey = fresh.key;
      setFriends([fresh]);
    }
    friendsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      friendNameRefs.current[targetKey!]?.focus();
    }, 260);
  };

  const changeFriendSeats = (key: string, current: number, next: number) => {
    const clamped = Math.min(MAX_SEATS, Math.max(1, next));
    handleFriendChange(key, { seats: clamped });
    playCinematicSoftTouch(clamped > current);
  };

  const filledFriends = friends.filter((s) => s.name.trim().length > 0 || s.phone.trim().length > 0);
  const selfSeatTotal = includeSelf ? memberSeats : 0;
  const friendsSeatTotal = filledFriends.reduce((sum, s) => sum + s.seats, 0);
  const totalSeatsPreview = selfSeatTotal + friendsSeatTotal;

  const submitButtonLabel = () => {
    if (totalSeatsPreview === 0) return copy.submitDefault;
    if (includeSelf && filledFriends.length > 0) {
      return copy.submitSelfAndFriends(totalSeatsPreview, filledFriends.length);
    }
    if (includeSelf) {
      return copy.submitSelfOnly(memberSeats);
    }
    return copy.submitFriendsOnly(friendsSeatTotal, filledFriends.length);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    const nextMemberPhoneErr = validateMemberField('memberPhone', memberPhone);
    const nextMemberNameErr = validateMemberField('memberName', memberName);

    const nextFriendErrors: Record<string, FriendRowErrors> = {};
    let firstInvalidFriendTarget: { key: string; field: 'name' | 'phone' } | null = null;

    const activeFriends = friends.filter((row) => row.name.trim().length > 0 || row.phone.trim().length > 0);

    if (!includeSelf && activeFriends.length === 0) {
      let targetKey = friends[0]?.key;
      if (!targetKey) {
        const fresh = createEmptyFriend();
        targetKey = fresh.key;
        setFriends([fresh]);
      }
      nextFriendErrors[targetKey] = {
        name: copy.errNeedOneOrSelf,
      };
      firstInvalidFriendTarget = { key: targetKey, field: 'name' };
    } else {
      for (const row of activeFriends) {
        const rowErr = validateFriendRow(row, true);
        if (rowErr.name || rowErr.phone) {
          nextFriendErrors[row.key] = rowErr;
          if (!firstInvalidFriendTarget) {
            firstInvalidFriendTarget = {
              key: row.key,
              field: rowErr.name ? 'name' : 'phone',
            };
          }
        }
      }
    }

    setErrors({
      memberPhone: nextMemberPhoneErr,
      memberName: nextMemberNameErr,
      friends: nextFriendErrors,
    });

    if (nextMemberPhoneErr) {
      memberPhoneRef.current?.focus();
      return;
    }
    if (nextMemberNameErr) {
      memberNameRef.current?.focus();
      return;
    }
    if (firstInvalidFriendTarget) {
      const refMap = firstInvalidFriendTarget.field === 'name' ? friendNameRefs.current : friendPhoneRefs.current;
      window.setTimeout(() => refMap[firstInvalidFriendTarget!.key]?.focus(), 20);
      return;
    }

    setSubmitting(true);
    try {
      const { reservation } = await submitMemberReservation({
        memberName: memberName.trim(),
        memberPhone: memberPhone.trim(),
        includeSelf,
        memberSeats: includeSelf ? memberSeats : undefined,
        souls: activeFriends.map((row) => ({
          ...(row.existingId ? { id: row.existingId } : {}),
          name: row.name.trim(),
          phone: row.phone.trim(),
          seats: row.seats,
        })),
        clientRequestId: batchRequestIdRef.current,
      });

      saveReservation(reservation);
      setJustReserved(true);
      setCompleted(reservation);
      playCinematicConfirmationSound();
      batchRequestIdRef.current = newBatchRequestId();
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.setTimeout(() => doneHeadingRef.current?.focus(), 60);
    } catch (err) {
      setSubmitError(err instanceof Error && err.message ? err.message : copy.errSubmitFallback);
    } finally {
      setSubmitting(false);
    }
  };

  /** Re-opens the form with the member's phone so their saved family + guests auto-load for fast edits or additions! */
  const handleAddMoreFriends = () => {
    const prev = completed;
    saveReservation(null);
    setCompleted(null);
    setJustReserved(false);
    nameManuallyEditedRef.current = false;
    seatsManuallyEditedRef.current = false;
    friendsManuallyEditedRef.current = false;
    friendsFromLookupRef.current = false;
    lastLookedUpDigitsRef.current = '';
    if (prev) {
      setMemberName(prev.memberName);
      setMemberPhone(prev.memberPhone);
    }
    setAutofillState({ kind: 'idle' });
    setSeatsPrefillNotice('none');
    setExistingGuestsCount(0);
    setIncludeSelf(true);
    setMemberSeats(1);
    const fresh = createEmptyFriend();
    setFriends([fresh]);
    setErrors({ friends: {} });
    setTouched({});
    setSubmitError('');
    batchRequestIdRef.current = newBatchRequestId();
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleStartFresh = () => {
    saveReservation(null);
    setCompleted(null);
    setJustReserved(false);
    setMemberPhone('');
    setMemberName('');
    setAutofillState({ kind: 'idle' });
    setSeatsPrefillNotice('none');
    setExistingGuestsCount(0);
    nameManuallyEditedRef.current = false;
    seatsManuallyEditedRef.current = false;
    friendsManuallyEditedRef.current = false;
    friendsFromLookupRef.current = false;
    lastLookedUpDigitsRef.current = '';
    setIncludeSelf(true);
    setMemberSeats(1);
    setFriends([createEmptyFriend()]);
    setErrors({ friends: {} });
    setTouched({});
    setSubmitError('');
    batchRequestIdRef.current = newBatchRequestId();
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.setTimeout(() => memberPhoneRef.current?.focus(), 60);
  };

  return (
    <div className="rg" lang={lang}>
      <BrandBar lang={lang} copy={copy} onChangeLang={handleChangeLang} />

      {completed ? (
        <MemberReserveDone
          reservation={completed}
          justReserved={justReserved}
          lang={lang}
          copy={copy}
          headingRef={doneHeadingRef}
          onAddMoreFriends={handleAddMoreFriends}
          onStartFresh={handleStartFresh}
        />
      ) : (
        <div className="rg-layout">
          <MemberReserveHero copy={copy} />

          <section className="rg-card" aria-labelledby="mr-form-title">
            <p className="rg-step">
              <span className="rg-step__dot rg-step__dot--on" aria-hidden="true" />
              <span className="rg-step__dot" aria-hidden="true" />
              <span>{copy.formStepTag}</span>
            </p>
            <h2 id="mr-form-title" className="rg-card__title">
              {copy.formTitle}
            </h2>
            <p className="rg-card__sub">{copy.formSub}</p>

            <form
              className="rg-form"
              action="/api/public/member-reserve"
              method="post"
              noValidate
              aria-labelledby="mr-form-title"
              onSubmit={handleSubmit}
            >
              {/* Section 1: Church Member Details & Family Members */}
              <fieldset className="mr-fieldset">
                <legend className="mr-legend">{copy.section1Legend}</legend>

                <div className="rg-field">
                  <label htmlFor={`${formIdPrefix}-memberPhone`} className="rg-label">
                    {copy.phoneLabel} <span className="mr-req" aria-hidden="true">*</span>
                  </label>
                  <span id={`${formIdPrefix}-memberPhone-hint`} className="rg-hint">
                    {copy.phoneHint}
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
                    onBlur={() => handleMemberBlur('memberPhone', copy.phoneLabel, memberPhone)}
                  />
                  {errors.memberPhone && (
                    <p id={`${formIdPrefix}-memberPhone-err`} className="rg-error">
                      <span role="img" aria-label="Error">⚠</span> {errors.memberPhone}
                    </p>
                  )}

                  {autofillState.kind === 'applied' && (
                    <div className="mr-autofill-pill" role="status">
                      <CheckCircleIcon size={16} />
                      <span>
                        {autofillState.source === 'reservation'
                          ? copy.autofillReservedApplied(autofillState.name, autofillState.guestCount)
                          : copy.autofillApplied(autofillState.name)}
                      </span>
                    </div>
                  )}
                  {autofillState.kind === 'suggested' && (
                    <div className="mr-autofill-pill mr-autofill-pill--suggest" role="status">
                      <span>
                        {autofillState.source === 'reservation'
                          ? copy.autofillReservedSuggestLabel(
                              autofillState.name,
                              autofillState.guestCount
                            )
                          : copy.autofillSuggestLabel(autofillState.name)}
                      </span>
                      <button
                        type="button"
                        className="mr-autofill-pill__btn"
                        onClick={() => {
                          setMemberName(autofillState.name);
                          nameManuallyEditedRef.current = false;
                          setErrors((prev) => ({ ...prev, memberName: undefined }));
                          setAutofillState({
                            kind: 'applied',
                            source: autofillState.source,
                            name: autofillState.name,
                            pastSeats: autofillState.pastSeats,
                            guestCount: autofillState.guestCount,
                          });
                          const existing = autofillState.existingReservation;
                          if (autofillState.source === 'reservation' && existing) {
                            if (existing.hasSelf && !seatsManuallyEditedRef.current) {
                              setIncludeSelf(true);
                              setMemberSeats(autofillState.pastSeats);
                              setSeatsPrefillSource('reservation');
                              setSeatsPrefillNotice('prompt');
                            }
                            if (existing.guests.length > 0) {
                              friendsFromLookupRef.current = true;
                              friendsManuallyEditedRef.current = false;
                              setFriends(buildFriendsFromExisting(existing));
                            }
                          } else if (includeSelf && !seatsManuallyEditedRef.current) {
                            setMemberSeats(autofillState.pastSeats);
                            setSeatsPrefillSource('revival');
                            setSeatsPrefillNotice('prompt');
                          }
                          playCinematicSoftTouch(true);
                        }}
                      >
                        {copy.autofillUseBtn}
                      </button>
                    </div>
                  )}
                </div>

                <div className="rg-field">
                  <label htmlFor={`${formIdPrefix}-memberName`} className="rg-label">
                    {copy.nameLabel} <span className="mr-req" aria-hidden="true">*</span>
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
                      const next = e.target.value;
                      setMemberName(next);
                      nameManuallyEditedRef.current = next.trim().length > 0;
                      setTouched((prev) => ({ ...prev, memberName: true }));
                      if (errors.memberName) setErrors((prev) => ({ ...prev, memberName: undefined }));
                      if (submitError) setSubmitError('');
                    }}
                    onBlur={() => handleMemberBlur('memberName', copy.nameLabel, memberName)}
                  />
                  {errors.memberName && (
                    <p id={`${formIdPrefix}-memberName-err`} className="rg-error">
                      <span role="img" aria-label="Error">⚠</span> {errors.memberName}
                    </p>
                  )}
                </div>

                {/* Self & Family Members Seat Toggle + Stepper + Revival Conference Confirm Prompt */}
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
                      <strong>{copy.selfCheckTitle}</strong>
                      <span>{copy.selfCheckSub}</span>
                    </label>
                  </div>

                  {includeSelf && (
                    <>
                      <div className="mr-self-box__seats">
                        <span className="mr-self-box__seats-label">{copy.familySeatsLabel}</span>
                        <div className="rg-stepper mr-stepper--compact">
                          <button
                            type="button"
                            className="rg-stepper__btn"
                            aria-label={copy.removeSelfSeatAria}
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
                            aria-label={copy.selfSeatsInputAria}
                            className="rg-stepper__input"
                            value={memberSeats}
                            onChange={(e) => {
                              const n = Number.parseInt(e.target.value, 10);
                              if (Number.isFinite(n)) {
                                setMemberSeats(Math.min(MAX_SEATS, Math.max(1, n)));
                                seatsManuallyEditedRef.current = true;
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="rg-stepper__btn"
                            aria-label={copy.addSelfSeatAria}
                            disabled={memberSeats >= MAX_SEATS}
                            onClick={() => changeMemberSeats(memberSeats + 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {seatsPrefillNotice === 'prompt' && (
                        <div className="mr-seats-confirm" role="status">
                          <p className="mr-seats-confirm__text">
                            {seatsPrefillSource === 'reservation'
                              ? copy.reservedSeatsPrompt(pastTicketsCount, existingGuestsCount)
                              : copy.revivalSeatsPrompt(pastTicketsCount)}
                          </p>
                          <button
                            type="button"
                            className="mr-seats-confirm__btn"
                            onClick={handleConfirmFamilySeatsAndMove}
                          >
                            {seatsPrefillSource === 'reservation'
                              ? copy.reservedSeatsConfirmBtn
                              : copy.revivalSeatsConfirmBtn}
                          </button>
                        </div>
                      )}

                      {seatsPrefillNotice === 'confirmed' && (
                        <p className="mr-seats-confirmed-note" role="status">
                          <CheckCircleIcon size={15} />
                          <span>{copy.revivalSeatsConfirmed}</span>
                        </p>
                      )}
                    </>
                  )}
                </div>
              </fieldset>

              {/* Section 2: Friends & Invited Guests You Are Bringing */}
              <fieldset ref={friendsSectionRef} className="mr-fieldset">
                <legend className="mr-legend">{copy.section2Legend}</legend>
                <p className="rg-hint mr-souls-intro">
                  {includeSelf ? copy.section2IntroWithSelf : copy.section2IntroOnlyFriends}
                </p>

                <div className="mr-soul-list">
                  {friends.map((row, idx) => {
                    const rowErr = errors.friends[row.key] || {};
                    const nameId = `${formIdPrefix}-friend-name-${row.key}`;
                    const phoneId = `${formIdPrefix}-friend-phone-${row.key}`;
                    const nameErrId = `${nameId}-err`;
                    const phoneErrId = `${phoneId}-err`;

                    const isSavedGuest = row.existingId !== undefined;
                    const hasAnySavedGuests = friends.some((f) => f.existingId !== undefined);

                    return (
                      <div
                        key={row.key}
                        className={`mr-soul-card ${isSavedGuest ? 'mr-soul-card--saved' : ''}`}
                      >
                        <div className="mr-soul-card__head">
                          <div className="mr-soul-card__badges">
                            <span className="mr-soul-card__badge">
                              {!isSavedGuest && hasAnySavedGuests
                                ? copy.friendNewBadge(idx + 1)
                                : copy.friendBadge(idx + 1)}
                            </span>
                            {isSavedGuest && (
                              <span className="mr-soul-card__saved-pill">
                                <CheckCircleIcon size={13} />
                                <span>{copy.friendSavedTag}</span>
                              </span>
                            )}
                          </div>
                          {!isSavedGuest && (friends.length > 1 || includeSelf) && (
                            <button
                              type="button"
                              className="mr-soul-card__remove"
                              aria-label={copy.removeBtnAria(idx + 1)}
                              onClick={() => handleRemoveFriendRow(row.key)}
                            >
                              {copy.removeBtn}
                            </button>
                          )}
                        </div>

                        <div className="mr-soul-card__grid">
                          <div className="rg-field">
                            <label htmlFor={nameId} className="rg-label">
                              {copy.friendNameLabel}
                            </label>
                            <input
                              ref={(el) => {
                                friendNameRefs.current[row.key] = el;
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
                              placeholder={copy.friendNamePlaceholder}
                              value={row.name}
                              aria-invalid={rowErr.name ? 'true' : 'false'}
                              aria-describedby={rowErr.name ? nameErrId : undefined}
                              onChange={(e) => handleFriendChange(row.key, { name: e.target.value })}
                              onBlur={() => handleFriendBlur(row, 'name', idx)}
                            />
                            {rowErr.name && (
                              <p id={nameErrId} className="rg-error">
                                <span role="img" aria-label="Error">⚠</span> {rowErr.name}
                              </p>
                            )}
                          </div>

                          <div className="rg-field">
                            <label htmlFor={phoneId} className="rg-label">
                              {copy.friendPhoneLabel}
                            </label>
                            <input
                              ref={(el) => {
                                friendPhoneRefs.current[row.key] = el;
                              }}
                              id={phoneId}
                              name={`souls[${idx}][phone]`}
                              type="tel"
                              inputMode="tel"
                              maxLength={30}
                              autoComplete="off"
                              enterKeyHint="next"
                              className="rg-input"
                              placeholder={copy.friendPhonePlaceholder}
                              value={row.phone}
                              aria-invalid={rowErr.phone ? 'true' : 'false'}
                              aria-describedby={rowErr.phone ? phoneErrId : undefined}
                              onChange={(e) => handleFriendChange(row.key, { phone: e.target.value })}
                              onBlur={() => handleFriendBlur(row, 'phone', idx)}
                            />
                            {rowErr.phone && (
                              <p id={phoneErrId} className="rg-error">
                                <span role="img" aria-label="Error">⚠</span> {rowErr.phone}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mr-soul-card__seats">
                          <span className="mr-soul-card__seats-label">{copy.friendSeatsLabel}</span>
                          <div className="rg-stepper mr-stepper--compact">
                            <button
                              type="button"
                              className="rg-stepper__btn"
                              aria-label={copy.removeFriendSeatAria(idx + 1)}
                              disabled={row.seats <= 1}
                              onClick={() => changeFriendSeats(row.key, row.seats, row.seats - 1)}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={MAX_SEATS}
                              aria-label={copy.friendSeatsInputAria(idx + 1)}
                              className="rg-stepper__input"
                              value={row.seats}
                              onChange={(e) => {
                                const n = Number.parseInt(e.target.value, 10);
                                if (Number.isFinite(n)) {
                                  handleFriendChange(row.key, { seats: Math.min(MAX_SEATS, Math.max(1, n)) });
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="rg-stepper__btn"
                              aria-label={copy.addFriendSeatAria(idx + 1)}
                              disabled={row.seats >= MAX_SEATS}
                              onClick={() => changeFriendSeats(row.key, row.seats, row.seats + 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {friends.length < MAX_FRIENDS && (
                  <button
                    type="button"
                    className="rg-btn rg-btn--ghost rg-btn--block mr-add-soul-btn"
                    onClick={handleAddFriendRow}
                  >
                    <UserPlusIcon size={18} />
                    <span>
                      {friends.length === 0 ? copy.addFirstFriendBtn : copy.addAnotherFriendBtn}
                    </span>
                  </button>
                )}
              </fieldset>

              {/* Live Total Seats Summary */}
              <div className="mr-summary-bar" aria-live="polite">
                <div className="mr-summary-bar__top">
                  <span className="mr-summary-bar__label">{copy.summaryTotalLabel}</span>
                  <strong className="mr-summary-bar__total">{copy.seatsLabel(totalSeatsPreview)}</strong>
                </div>
                <div className="mr-summary-bar__meta">
                  {includeSelf && <span>{copy.summaryYourSeats(memberSeats)}</span>}
                  {filledFriends.length > 0 && (
                    <span>{copy.summaryFriendsSeats(filledFriends.length, friendsSeatTotal)}</span>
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
                    <span>{copy.submittingLabel}</span>
                  </>
                ) : (
                  <span>{submitButtonLabel()}</span>
                )}
              </button>

              <p className="rg-trust">
                <ShieldCheckIcon size={16} />
                <span>{copy.trustNote}</span>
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
  lang: ReserveLang;
  copy: ReserveCopy;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onAddMoreFriends: () => void;
  onStartFresh: () => void;
}

function MemberReserveDone({
  reservation,
  justReserved,
  lang,
  copy,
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
      setIcsError(copy.icsError);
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
                    <span>{copy.doneStepTag}</span>
                  </p>
                  <h2 id="mr-done-title" ref={headingRef} tabIndex={-1} className="rg-ticket__title">
                    <CheckCircleIcon size={26} className="rg-ticket__check" />
                    <span>{copy.doneTitle(reservation.memberName)}</span>
                  </h2>
                  <p className="rg-ticket__lead">
                    {invitedFriends.length > 0
                      ? copy.doneLeadWithFriends(reservation.totalSeats)
                      : copy.doneLeadSelfOnly(reservation.totalSeats)}
                  </p>

                  {/* Reserved Seat Roster */}
                  <ul className="mr-roster" aria-label={copy.rosterListAria}>
                    {reservation.entries.map((entry) => (
                      <li key={entry.id} className={`mr-roster__item ${entry.isSelf ? 'mr-roster__item--self' : ''}`}>
                        <div className="mr-roster__info">
                          <div className="mr-roster__name-row">
                            <strong>{entry.name}</strong>
                            <span className={`mr-roster__tag ${entry.isSelf ? 'mr-roster__tag--self' : ''}`}>
                              {entry.isSelf ? copy.rosterSelfTag(entry.seats) : copy.rosterFriendTag(entry.seats)}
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
                            <span>{copy.sendInviteBtn}</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>

                  <EventFacts variant="ticket" copy={copy} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rg-actions">
          <a className="rg-btn rg-btn--primary" href={VENUE_NAV_LINKS.googleMaps} target="_blank" rel="noopener noreferrer">
            <MapPinIcon size={18} />
            <span>{copy.googleMapsBtn}</span>
          </a>
          <a className="rg-btn rg-btn--waze" href={VENUE_NAV_LINKS.waze} target="_blank" rel="noopener noreferrer">
            <WazeIcon size={18} />
            <span>{copy.wazeBtn}</span>
          </a>
          <a
            className="rg-btn rg-btn--ghost"
            href={buildInviteGoogleCalendarUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            <CalendarIcon size={18} />
            <span>{copy.googleCalBtn}</span>
          </a>
          <button type="button" className="rg-btn rg-btn--ghost" onClick={downloadIcs}>
            <DownloadIcon size={18} />
            <span>{copy.icsBtn}</span>
          </button>
        </div>
        {icsError && (
          <p className="rg-error rg-actions__error" role="alert">
            {icsError}
          </p>
        )}

        <div className="rg-qr-reminder" role="note" aria-label={copy.qrReminderTitle}>
          <span className="rg-qr-reminder__icon" aria-hidden="true">
            <QrBoardIcon size={22} />
          </span>
          <div className="rg-qr-reminder__body">
            <strong>{copy.qrReminderTitle}</strong>
            <p>{copy.qrReminderBody(KING_OF_GLORY_INVITE.dateLabel)}</p>
          </div>
        </div>
      </section>

      <div className="mr-done-more">
        <p>{copy.moreFriendsPrompt}</p>
        <div className="mr-done-more__btns">
          <button type="button" className="rg-btn rg-btn--primary" onClick={onAddMoreFriends}>
            <UserPlusIcon size={18} />
            <span>{copy.addMoreFriendsBtn}</span>
          </button>
          <button type="button" className="rg-btn rg-btn--ghost" onClick={onStartFresh}>
            {copy.anotherMemberBtn}
          </button>
        </div>
      </div>

      <section className="rg-route" aria-labelledby="mr-route-title">
        <div className="rg-route__head">
          <h2 id="mr-route-title" className="rg-route__title">
            {copy.routeTitle(venue.building)}
          </h2>
          <p className="rg-route__sub">{copy.routeSub}</p>
        </div>

        <ol className="rg-arrival-tips" aria-label={copy.arrivalTipsAria}>
          <li>
            <span className="rg-arrival-tips__badge">{copy.tipDriveBadge}</span>
            <span>{copy.tipDriveText(venue.building)}</span>
          </li>
          <li>
            <span className="rg-arrival-tips__badge rg-arrival-tips__badge--park">{copy.tipParkBadge}</span>
            <span>{copy.tipParkText}</span>
          </li>
          <li>
            <span className="rg-arrival-tips__badge rg-arrival-tips__badge--gold">{copy.tipLiftBadge}</span>
            <span>{copy.tipLiftText(venue.floor, venue.room, KING_OF_GLORY_INVITE.arriveByLabel)}</span>
          </li>
        </ol>

        <VenueMap lang={lang} />
      </section>
    </div>
  );
}
