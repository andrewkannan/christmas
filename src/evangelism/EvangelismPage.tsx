import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EvangelismSignupResult,
  EvangelismSlotPublic,
  EvangelismTransportMode,
} from '../types.ts';
import {
  fetchEvangelismSlots,
  lookupMemberByPhone,
  submitEvangelismSignup,
} from '../lib/api.ts';

type Lang = 'en' | 'ta';

const STORAGE_KEY = 'cccjb_evangelism_confirmation_v2';

const HERO_SNOW = [
  { left: 6, size: 11, dur: 14, delay: -2 },
  { left: 16, size: 7, dur: 19, delay: -8 },
  { left: 28, size: 12, dur: 16, delay: -5 },
  { left: 42, size: 8, dur: 21, delay: -12 },
  { left: 56, size: 11, dur: 15, delay: -3 },
  { left: 71, size: 9, dur: 18, delay: -9 },
  { left: 84, size: 13, dur: 17, delay: -6 },
  { left: 93, size: 8, dur: 20, delay: -11 },
] as const;

const FAIRY_DROPS = [
  { left: 6, drop: 26, delay: 0.2 },
  { left: 16, drop: 38, delay: 1.1 },
  { left: 27, drop: 24, delay: 0.6 },
  { left: 38, drop: 42, delay: 1.8 },
  { left: 50, drop: 30, delay: 0.4 },
  { left: 62, drop: 40, delay: 1.5 },
  { left: 73, drop: 26, delay: 0.9 },
  { left: 84, drop: 38, delay: 2.0 },
  { left: 94, drop: 24, delay: 0.5 },
] as const;

const COPY = {
  en: {
    scriptAccent: 'Spread the Light',
    title: 'Christmas Evangelism',
    subtitle:
      'Step onto the streets of Johor Bahru together — share the joy, hope, and love of Jesus this December.',
    statDates: 'Dec 14 – 20',
    statSlots: (n: number) => `${n} Outreach Slots`,
    statJoined: (n: number) => `${n} Sign-Ups`,
    statCards: (n: number) => `${n} Cards Planted`,
    statGuests: (guests: number, signups: number) =>
      `${guests} ${guests === 1 ? 'Guest' : 'Guests'} · ${signups} ${signups === 1 ? 'Sign-Up' : 'Sign-Ups'}`,
    progressEyebrow: 'LIVE OUTREACH PROGRESS',
    progressTitle: 'God Is Moving Across Johor Bahru!',
    progressSub:
      'Every card planted is a seed of hope. Join tonight’s team and help reach even more families this Christmas!',
    progressGuestsEyebrow: 'CHRISTMAS GUESTS REGISTERED',
    progressGuestsUnit: (guests: number) => (guests === 1 ? 'Guest Coming' : 'Guests Coming'),
    progressGuestsFromSignups: (signups: number) =>
      signups === 1 ? 'From 1 street outreach sign-up' : `From ${signups} street outreach sign-ups`,
    progressCardsLabel: 'Cards Planted',
    progressSessionsLabel: 'Nights Done',
    progressTeamLabel: 'Team Sign-Ups',
    cardsPlantedPill: (n: number) => `${n} cards planted`,
    cardsShort: (n: number) => `${n} cards`,
    guestsCountBadge: (guests: number) => (guests === 1 ? '1 guest' : `${guests} guests`),
    signupsSubLabel: (signups: number) => (signups === 1 ? '1 sign-up' : `${signups} sign-ups`),
    guestSignupsPill: (guests: number, signups: number) =>
      `${guests} ${guests === 1 ? 'guest' : 'guests'} · ${signups} ${signups === 1 ? 'sign-up' : 'sign-ups'}`,
    meetingPointLabel: 'Meet:',
    step1Badge: 'STEP 1',
    step1Title: 'Choose Your Outreach Night(s)',
    step1Hint: 'Tap as many nights and locations as you can join.',
    selectedLabel: (n: number) => (n === 1 ? '1 night selected' : `${n} nights selected`),
    clearAll: 'Clear',
    ledBy: 'Led by',
    joinedCount: (n: number) => `${n} joined`,
    tbcBadge: 'Arranging',
    todayBadge: 'TONIGHT · TODAY',
    todayCardTag: 'Tonight',
    completedBadge: 'Completed',
    completedSectionHeading: 'Completed Outreach Nights',
    andrewTreatBadge: 'After-Outreach Treat · Dinner & Snacks on Us!',
    andrewTreatShort: 'Dinner & Snacks on Us After!',
    step2Badge: 'STEP 2',
    step2Title: 'Your Details & Transport',
    phoneLabel: 'Mobile / WhatsApp Number',
    phonePlaceholder: 'e.g. 012-345 6789',
    autofillFound: (name: string) => `Revival Conference member — auto-filled for ${name}!`,
    nameLabel: 'Your Full Name',
    namePlaceholder: 'Enter your full name',
    transportLabel: 'Do you need transport?',
    transportOwnTitle: 'Own Transport',
    transportOwnSub: 'I can get there',
    transportNeedTitle: 'Need Transport',
    transportNeedSub: 'Arrange a ride',
    transportDriveTitle: 'Can Offer Ride',
    transportDriveSub: 'Happy to carpool',
    pickupNeedLabel: 'Your Pickup Area / Landmark',
    pickupNeedPlaceholder: 'e.g. Taman Universiti, Skudai, Mount Austin, or Church',
    pickupDriveLabel: 'Area & Extra Seats You Can Offer',
    pickupDrivePlaceholder: 'e.g. From Skudai — 3 extra seats',
    notesLabel: 'Optional Note',
    notesPlaceholder: 'e.g. Arriving slightly after 7:45 PM',
    submitEmpty: 'Select at least 1 night above',
    submitReady: (n: number) =>
      n === 1 ? 'Confirm 1 Outreach Night →' : `Confirm ${n} Outreach Nights →`,
    submitting: 'Confirming your spot…',
    jumpToForm: 'Complete Sign-Up ↓',
    loading: 'Loading Christmas Evangelism schedule…',
    loadError: 'Unable to load the schedule right now. Please tap retry.',
    retry: 'Retry',
    doneBadge: 'OUTREACH TEAM PASS',
    doneTitle: (name: string) => `Thank you, ${name}!`,
    doneSub:
      'You’re officially on the Christmas Evangelism team! Your location leader will message you on WhatsApp with final meetup instructions.',
    doneSlotsHeading: 'Your Confirmed Nights',
    doneTransportNeed: (area: string) =>
      area ? `Transport Requested · Pickup: ${area}` : 'Transport Requested · Leader will arrange a ride',
    doneTransportDrive: (area: string) =>
      area ? `Offering Carpool · ${area}` : 'Offering Carpool Ride — Thank you!',
    doneTransportOwn: 'Own Transport',
    addMoreBtn: '+ Add More Outreach Nights',
    backToReserve: 'Also reserve seats for Christmas Celebration → /reserve',
  },
  ta: {
    scriptAccent: 'இயேசுவின் ஒளியைப் பகிர்வோம்',
    title: 'கிறிஸ்துமஸ் நற்செய்தி ஊழியம்',
    subtitle:
      'ஜொகூர் பாரு முழுவதும் இயேசுவின் அன்பையும் மகிழ்ச்சியையும் பகிர நமது குழுவுடன் இணையுங்கள்!',
    statDates: 'டிச 14 – 20',
    statSlots: (n: number) => `${n} ஊழிய இடங்கள்`,
    statJoined: (n: number) => `${n} பதிவுகள்`,
    statCards: (n: number) => `${n} அழைப்பிதழ்கள் வழங்கப்பட்டன`,
    statGuests: (guests: number, signups: number) => `${guests} விருந்தினர்கள் · ${signups} பதிவுகள்`,
    progressEyebrow: 'நேரடி நற்செய்தி முன்னேற்றம்',
    progressTitle: 'ஜொகூர் பாருவில் தேவன் செயல்படுகிறார்!',
    progressSub:
      'வழங்கப்படும் ஒவ்வொரு அழைப்பிதழும் நம்பிக்கையின் விதை. இன்றைய குழுவுடன் இணைந்து மேலும் பல குடும்பங்களைச் சென்றடையுங்கள்!',
    progressGuestsEyebrow: 'கிறிஸ்துமஸ் விருந்தினர்கள் பதிவு',
    progressGuestsUnit: () => 'விருந்தினர்கள் வருகின்றனர்',
    progressGuestsFromSignups: (signups: number) => `${signups} நற்செய்தி பதிவுகள் மூலம்`,
    progressCardsLabel: 'அழைப்பிதழ்கள்',
    progressSessionsLabel: 'நிறைவடைந்தவை',
    progressTeamLabel: 'குழு பதிவுகள்',
    cardsPlantedPill: (n: number) => `${n} அழைப்பிதழ்கள்`,
    cardsShort: (n: number) => `${n} அழைப்பிதழ்கள்`,
    guestsCountBadge: (guests: number) => `${guests} விருந்தினர்கள்`,
    signupsSubLabel: (signups: number) => `${signups} பதிவுகள்`,
    guestSignupsPill: (guests: number, signups: number) =>
      `${guests} விருந்தினர்கள் · ${signups} பதிவுகள்`,
    meetingPointLabel: 'சந்திப்பு இடம்:',
    step1Badge: 'படி 1',
    step1Title: 'உங்கள் நாட்களைத் தேர்ந்தெடுக்கவும்',
    step1Hint: 'நீங்கள் இணைய விரும்பும் அனைத்து நாட்களையும் தட்டவும்.',
    selectedLabel: (n: number) => `${n} இரவு தேர்ந்தெடுக்கப்பட்டது`,
    clearAll: 'அழி',
    ledBy: 'தலைவர்:',
    joinedCount: (n: number) => `${n} பேர்`,
    tbcBadge: 'ஏற்பாடு செய்யப்படுகிறது',
    todayBadge: 'இன்று · இன்றைய ஊழியம்',
    todayCardTag: 'இன்று',
    completedBadge: 'முடிந்தது',
    completedSectionHeading: 'நிறைவடைந்த ஊழிய இரவுகள்',
    andrewTreatBadge: 'ஊழியத்திற்குப் பின் சிறப்பு விருந்து · உணவு & சிற்றுண்டி உண்டு!',
    andrewTreatShort: 'பின்னர் உணவு & சிற்றுண்டி உண்டு!',
    step2Badge: 'படி 2',
    step2Title: 'உங்கள் விவரங்கள் & போக்குவரத்து',
    phoneLabel: 'கைபேசி / WhatsApp எண்',
    phonePlaceholder: 'எ.கா. 012-345 6789',
    autofillFound: (name: string) => `Revival Conference உறுப்பினர் — ${name} தானாக நிரப்பப்பட்டது!`,
    nameLabel: 'உங்கள் முழுப் பெயர்',
    namePlaceholder: 'உங்கள் பெயரை உள்ளிடவும்',
    transportLabel: 'உங்களுக்கு போக்குவரத்து (Transport) தேவையா?',
    transportOwnTitle: 'சொந்த வாகனம்',
    transportOwnSub: 'நானே வருவேன்',
    transportNeedTitle: 'போக்குவரத்து தேவை',
    transportNeedSub: 'அழைத்துச் செல்ல ஏற்பாடு',
    transportDriveTitle: 'கார் வசதி உண்டு',
    transportDriveSub: 'மற்றவர்களை அழைத்து வரலாம்',
    pickupNeedLabel: 'உங்களை அழைத்துச் செல்ல வேண்டிய பகுதி',
    pickupNeedPlaceholder: 'எ.கா. Skudai, Taman Universiti, அல்லது Church',
    pickupDriveLabel: 'பகுதி & காலியான இருக்கைகள்',
    pickupDrivePlaceholder: 'எ.கா. Skudai — 3 இருக்கைகள் உள்ளன',
    notesLabel: 'விருப்பக் குறிப்பு',
    notesPlaceholder: 'எ.கா. இரவு 7:45 மணிக்கு வருவேன்',
    submitEmpty: 'மேலே குறைந்தது 1 நாளைத் தேர்ந்தெடுக்கவும்',
    submitReady: (n: number) => `${n} நற்செய்தி நாட்களை உறுதி செய் →`,
    submitting: 'பதிவு செய்யப்படுகிறது…',
    jumpToForm: 'விவரங்களை உள்ளிடவும் ↓',
    loading: 'நற்செய்தி அட்டவணை ஏற்றப்படுகிறது…',
    loadError: 'அட்டவணையை ஏற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
    retry: 'மீண்டும் முயற்சி',
    doneBadge: 'நற்செய்தி குழு அனுமதி',
    doneTitle: (name: string) => `நன்றி, ${name}!`,
    doneSub:
      'நீங்கள் கிறிஸ்துமஸ் நற்செய்தி குழுவில் இணைந்துவிட்டீர்கள்! உங்கள் குழுத் தலைவர் WhatsApp மூலம் தொடர்பு கொள்வார்.',
    doneSlotsHeading: 'உங்கள் உறுதிசெய்யப்பட்ட நாட்கள்',
    doneTransportNeed: (area: string) =>
      area ? `போக்குவரத்து தேவை · பகுதி: ${area}` : 'போக்குவரத்து தேவை · ஏற்பாடு செய்யப்படும்',
    doneTransportDrive: (area: string) =>
      area ? `கார் வசதி வழங்குகிறார் · ${area}` : 'கார் வசதி வழங்குகிறார் — நன்றி!',
    doneTransportOwn: 'சொந்த வாகனம்',
    addMoreBtn: '+ மேலும் நாட்கள் சேர்க்கவும்',
    backToReserve: 'கிறிஸ்துமஸ் கொண்டாட்ட இருக்கை முன்பதிவுக்கு → /reserve',
  },
} as const;

function isPlaceholderText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return lower.includes('tbc') || lower.includes('another location') || lower.includes('another leader');
}

function isAndrewLedSlot(leaderName: string): boolean {
  return /\bandrew\b/i.test(leaderName || '');
}

type DayStatus = 'today' | 'upcoming' | 'completed';

/** Returns today's YYYY-MM-DD date in Malaysia Time (Asia/Kuala_Lumpur, GMT+8). */
function getTodayMalaysiaIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const myDate = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return myDate.toISOString().slice(0, 10);
  }
}

function classifyDayStatus(dayDate: string, todayIso: string): DayStatus {
  if (dayDate === todayIso) return 'today';
  if (dayDate > todayIso) return 'upcoming';
  return 'completed';
}

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean || isPlaceholderText(clean)) return '★';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function splitDayBadge(dayLabel: string): { weekday: string; dateText: string } {
  const parts = dayLabel.split('·').map((p) => p.trim());
  if (parts.length >= 2) {
    return { weekday: parts[0], dateText: parts[1] };
  }
  return { weekday: dayLabel, dateText: '' };
}

function loadSavedConfirmation(): EvangelismSignupResult | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EvangelismSignupResult;
    if (
      parsed &&
      parsed.volunteerName &&
      Array.isArray(parsed.confirmedSlots) &&
      parsed.confirmedSlots.length > 0
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveConfirmation(res: EvangelismSignupResult) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(res));
  } catch {
    // Ignore storage quota issues
  }
}

export function EvangelismPage() {
  const [lang, setLang] = useState<Lang>('en');
  const [slots, setSlots] = useState<EvangelismSlotPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [transportMode, setTransportMode] = useState<EvangelismTransportMode>('own');
  const [pickupArea, setPickupArea] = useState('');
  const [notes, setNotes] = useState('');
  const [autofillName, setAutofillName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<EvangelismSignupResult | null>(() =>
    loadSavedConfirmation()
  );

  const formSectionRef = useRef<HTMLFormElement | null>(null);
  const lookupSeqRef = useRef(0);
  const t = COPY[lang];

  const loadSlots = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const res = await fetchEvangelismSlots();
      setSlots(res.slots);
    } catch {
      setLoadErr('load_failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  // Privacy-safe exact-phone autofill from JB Revival Conference directory
  useEffect(() => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9) {
      setAutofillName('');
      return;
    }
    const seq = ++lookupSeqRef.current;
    const timer = window.setTimeout(() => {
      lookupMemberByPhone(phone)
        .then((res) => {
          if (seq !== lookupSeqRef.current) return;
          if (res.matched && res.name) {
            setAutofillName(res.name);
            setName((curr) => (curr.trim().length === 0 ? res.name! : curr));
          } else {
            setAutofillName('');
          }
        })
        .catch(() => {});
    }, 320);
    return () => window.clearTimeout(timer);
  }, [phone]);

  const todayIso = useMemo(() => getTodayMalaysiaIso(), []);

  const { activeDayGroups, completedDayGroups } = useMemo(() => {
    const map = new Map<
      string,
      { dayDate: string; dayLabel: string; status: DayStatus; slots: EvangelismSlotPublic[] }
    >();
    for (const s of slots) {
      const existing = map.get(s.dayDate);
      if (existing) {
        existing.slots.push(s);
      } else {
        map.set(s.dayDate, {
          dayDate: s.dayDate,
          dayLabel: s.dayLabel,
          status: classifyDayStatus(s.dayDate, todayIso),
          slots: [s],
        });
      }
    }
    const all = Array.from(map.values()).sort((a, b) => a.dayDate.localeCompare(b.dayDate));
    const todayGroups = all.filter((g) => g.status === 'today');
    const upcomingGroups = all.filter((g) => g.status === 'upcoming');
    const pastGroups = all.filter((g) => g.status === 'completed');
    return {
      activeDayGroups: [...todayGroups, ...upcomingGroups],
      completedDayGroups: pastGroups,
    };
  }, [slots, todayIso]);

  const totalSignupsCount = useMemo(
    () => slots.reduce((sum, s) => sum + (s.volunteerCount || 0), 0),
    [slots]
  );

  const totalCardsPlanted = useMemo(
    () => slots.reduce((sum, s) => sum + (s.cardsPlanted || 0), 0),
    [slots]
  );

  const totalGuestSignups = useMemo(
    () => slots.reduce((sum, s) => sum + (s.guestSignupsCount || 0), 0),
    [slots]
  );

  const totalGuestSeats = useMemo(
    () => slots.reduce((sum, s) => sum + (s.guestSeatsCount || 0), 0),
    [slots]
  );

  const completedSessionsCount = useMemo(
    () => completedDayGroups.reduce((sum, g) => sum + g.slots.length, 0),
    [completedDayGroups]
  );

  const impactDays = useMemo(() => {
    const activeImpact = slots.filter(
      (s) =>
        (s.cardsPlanted || 0) > 0 ||
        (s.guestSignupsCount || 0) > 0 ||
        s.dayDate === '2026-12-20'
    );
    const byDate = new Map<
      string,
      {
        dayDate: string;
        dayLabel: string;
        slots: EvangelismSlotPublic[];
        totalCards: number;
        totalGuestSignups: number;
        totalGuestSeats: number;
      }
    >();
    for (const s of activeImpact) {
      const existing = byDate.get(s.dayDate);
      if (existing) {
        existing.slots.push(s);
        existing.totalCards += s.cardsPlanted || 0;
        existing.totalGuestSignups += s.guestSignupsCount || 0;
        existing.totalGuestSeats += s.guestSeatsCount || 0;
      } else {
        byDate.set(s.dayDate, {
          dayDate: s.dayDate,
          dayLabel: s.dayLabel,
          slots: [s],
          totalCards: s.cardsPlanted || 0,
          totalGuestSignups: s.guestSignupsCount || 0,
          totalGuestSeats: s.guestSeatsCount || 0,
        });
      }
    }
    return Array.from(byDate.values())
      .filter((d) => d.totalCards > 0 || d.totalGuestSignups > 0)
      .sort((a, b) => a.dayDate.localeCompare(b.dayDate));
  }, [slots]);

  const toggleSlot = (slotId: number, disabled = false) => {
    if (disabled) return;
    setFormError('');
    setSelectedIds((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (selectedIds.length === 0) {
      setFormError(t.submitEmpty);
      return;
    }
    if (name.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setFormError('Please enter a valid WhatsApp / mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitEvangelismSignup({
        name: name.trim(),
        phone: phone.trim(),
        slotIds: selectedIds,
        needsTransport: transportMode === 'need_ride',
        transportMode,
        pickupArea: transportMode === 'own' ? '' : pickupArea.trim(),
        notes: notes.trim(),
        countryCode: '60',
      });
      setSlots(res.slots);

      const prev = confirmation;
      const mergedSlotsMap = new Map<number, EvangelismSlotPublic>();
      if (prev && prev.normalizedPhone === res.result.normalizedPhone) {
        for (const s of prev.confirmedSlots) mergedSlotsMap.set(s.id, s);
      }
      for (const s of res.result.confirmedSlots) mergedSlotsMap.set(s.id, s);
      const mergedResult: EvangelismSignupResult = {
        ...res.result,
        confirmedSlots: Array.from(mergedSlotsMap.values()).sort(
          (a, b) => a.dayDate.localeCompare(b.dayDate) || a.sortOrder - b.sortOrder
        ),
      };

      saveConfirmation(mergedResult);
      setConfirmation(mergedResult);
      setSelectedIds([]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save sign-up. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMore = () => {
    if (confirmation) {
      setName(confirmation.volunteerName);
      setPhone(confirmation.phone);
      setTransportMode(confirmation.transportMode || 'own');
      setPickupArea(confirmation.pickupArea || '');
    }
    setConfirmation(null);
    void loadSlots();
  };

  return (
    <div className="evang-page">
      {/* Subtle luxury Christmas atmosphere: aurora, falling snow & warm fairy drops */}
      <div className="evang-atmosphere" aria-hidden="true">
        {HERO_SNOW.map((s, idx) => (
          <span
            key={idx}
            className="evang-snow"
            style={{
              left: `${s.left}%`,
              fontSize: `${s.size}px`,
              animationDuration: `${s.dur}s`,
              animationDelay: `${s.delay}s`,
            }}
          >
            {idx % 2 === 0 ? '❄' : '✦'}
          </span>
        ))}
        <div className="evang-fairy-canopy">
          {FAIRY_DROPS.map((f, idx) => (
            <span
              key={idx}
              className="evang-fairy-strand"
              style={{ left: `${f.left}%`, height: `${f.drop}px` }}
            >
              <i style={{ animationDelay: `${f.delay}s` }} />
            </span>
          ))}
        </div>
      </div>

      <div className="evang-shell">
        {/* Luxury Christmas Editorial Hero */}
        <header className="evang-hero">
          <div className="evang-hero__top">
            <div className="evang-hero__brand">
              <span className="evang-hero__logo-ring">
                <img src="/favicon.svg" alt="" className="evang-hero__logo" width="48" height="48" />
              </span>
              <span className="evang-hero__church">CCCJB BILINGUAL</span>
            </div>

            <div className="evang-lang-switch" role="group" aria-label="Language">
              <button
                type="button"
                className={lang === 'en' ? 'evang-lang-btn evang-lang-btn--active' : 'evang-lang-btn'}
                onClick={() => setLang('en')}
              >
                English
              </button>
              <button
                type="button"
                className={lang === 'ta' ? 'evang-lang-btn evang-lang-btn--active' : 'evang-lang-btn'}
                onClick={() => setLang('ta')}
              >
                தமிழ்
              </button>
            </div>
          </div>

          <div className="evang-hero__body">
            <span className="evang-hero__script">{t.scriptAccent}</span>
            <h1 className="evang-hero__title">{t.title}</h1>
            <p className="evang-hero__sub">{t.subtitle}</p>
          </div>

          <div className="evang-hero__stats">
            <span className="evang-hero-chip">
              <span aria-hidden="true">📅</span> {t.statDates}
            </span>
            <span className="evang-hero-chip">
              <span aria-hidden="true">📍</span> {t.statSlots(slots.length || 9)}
            </span>
            {totalCardsPlanted > 0 && (
              <span className="evang-hero-chip evang-hero-chip--gold">
                <span aria-hidden="true">🔥</span> {t.statCards(totalCardsPlanted)}
              </span>
            )}
            {totalGuestSeats > 0 && (
              <span className="evang-hero-chip evang-hero-chip--guests">
                <span aria-hidden="true">🎟️</span> {t.statGuests(totalGuestSeats, totalGuestSignups)}
              </span>
            )}
            {totalSignupsCount > 0 && (
              <span className="evang-hero-chip">
                <span aria-hidden="true">🙌</span> {t.statJoined(totalSignupsCount)}
              </span>
            )}
          </div>
        </header>

        {/* Live Evangelism Impact & Progress Board (visible to everyone signing up) */}
        {!confirmation && totalCardsPlanted > 0 && (
          <section className="evang-progress-board" aria-label="Christmas Evangelism Live Progress">
            <div className="evang-progress-head">
              <span className="evang-progress-eyebrow">🔥 {t.progressEyebrow}</span>
              <h2 className="evang-progress-title">{t.progressTitle}</h2>
              <p className="evang-progress-sub">{t.progressSub}</p>
            </div>

            {totalGuestSeats > 0 && (
              <div className="evang-guests-spotlight">
                <span className="evang-guests-spotlight__eyebrow">
                  ✨ {t.progressGuestsEyebrow}
                </span>
                <div className="evang-guests-spotlight__hero">
                  <strong className="evang-guests-spotlight__num">{totalGuestSeats}</strong>
                  <span className="evang-guests-spotlight__unit">
                    {t.progressGuestsUnit(totalGuestSeats)}
                  </span>
                </div>
                <span className="evang-guests-spotlight__sub">
                  🎟️ {t.progressGuestsFromSignups(totalGuestSignups)}
                </span>
              </div>
            )}

            <div className="evang-progress-metrics">
              <div className="evang-progress-stat evang-progress-stat--cards">
                <strong>{totalCardsPlanted}</strong>
                <span>{t.progressCardsLabel}</span>
              </div>
              <div className="evang-progress-stat">
                <strong>
                  {completedSessionsCount}/{slots.length || 9}
                </strong>
                <span>{t.progressSessionsLabel}</span>
              </div>
              <div className="evang-progress-stat">
                <strong>{totalSignupsCount}</strong>
                <span>{t.progressTeamLabel}</span>
              </div>
            </div>

            {impactDays.length > 0 && (
              <div className="evang-impact-list">
                {impactDays.map((day) => {
                  const cardsSlots = day.slots.filter((s) => s.cardsPlanted > 0);
                  const isMultiCardsNight = cardsSlots.length > 1;
                  const titleText = day.slots
                    .map((s) => s.location.replace(/\s*·\s*Team\s+[AB]$/i, ''))
                    .join(' & ');
                  return (
                    <div
                      key={`impact-${day.dayDate}`}
                      className={`evang-impact-row${day.totalGuestSeats > 0 ? ' evang-impact-row--has-guests' : ''}`}
                    >
                      <div className="evang-impact-row__left">
                        <div className="evang-impact-row__title">
                          <strong>{titleText}</strong>
                          <span className="evang-impact-row__date">
                            {splitDayBadge(day.dayLabel).dateText}
                          </span>
                        </div>
                        {isMultiCardsNight ? (
                          <div className="evang-impact-row__cards-multi">
                            {cardsSlots.map((s) => (
                              <span
                                key={`cards-${s.id}`}
                                className="evang-impact-row__card-chip"
                              >
                                🔥 {s.location}: {t.cardsShort(s.cardsPlanted)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          day.totalCards > 0 && (
                            <span className="evang-impact-row__cards">
                              🔥 {t.cardsPlantedPill(day.totalCards)}
                            </span>
                          )
                        )}
                      </div>
                      {day.totalGuestSeats > 0 && (
                        <div className="evang-impact-row__guests">
                          <strong>🎟️ {t.guestsCountBadge(day.totalGuestSeats)}</strong>
                          <span>{t.signupsSubLabel(day.totalGuestSignups)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Keepsake Outreach Team Confirmation Pass */}
        {confirmation ? (
          <section className="evang-pass" aria-live="polite">
            <div className="evang-pass__crest">
              <span className="evang-pass__badge">✦ {t.doneBadge} ✦</span>
              <h2 className="evang-pass__title">{t.doneTitle(confirmation.volunteerName)}</h2>
              <p className="evang-pass__sub">{t.doneSub}</p>
            </div>

            <div className="evang-pass__tear" aria-hidden="true" />

            <div className="evang-pass__body">
              <div
                className={`evang-pass__transport evang-pass__transport--${confirmation.transportMode}`}
              >
                <span aria-hidden="true">
                  {confirmation.transportMode === 'need_ride'
                    ? '🙋'
                    : confirmation.transportMode === 'can_drive'
                      ? '🚐'
                      : '🚗'}
                </span>
                <span>
                  {confirmation.transportMode === 'need_ride'
                    ? t.doneTransportNeed(confirmation.pickupArea)
                    : confirmation.transportMode === 'can_drive'
                      ? t.doneTransportDrive(confirmation.pickupArea)
                      : t.doneTransportOwn}
                </span>
              </div>

              <h3 className="evang-pass__heading">{t.doneSlotsHeading}</h3>
              <ul className="evang-done__list">
                {confirmation.confirmedSlots.map((slot) => (
                  <li key={slot.id} className="evang-done__item">
                    <div className="evang-done__item-day">
                      <strong>{slot.dayLabel}</strong>
                      <span>{slot.timeLabel}</span>
                    </div>
                    <div className="evang-done__item-loc">
                      <strong>{slot.location}</strong>
                      <span>
                        {t.ledBy} {slot.leaderName}
                      </span>
                      {isAndrewLedSlot(slot.leaderName) && (
                        <span className="evang-done__perk">
                          <span aria-hidden="true">🍽️</span> {t.andrewTreatShort}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="evang-done__actions">
                <button
                  type="button"
                  className="evang-btn evang-btn--gold evang-btn--lg"
                  onClick={handleAddMore}
                >
                  {t.addMoreBtn}
                </button>
                <a href="/reserve" className="evang-link-secondary">
                  {t.backToReserve}
                </a>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Step 1: Warm Parchment Editorial Schedule Deck */}
            <section className="evang-deck" aria-label="Evangelism outreach schedule">
              <div className="evang-section-head">
                <div>
                  <span className="evang-step-eyebrow">{t.step1Badge}</span>
                  <h2 className="evang-section-title">{t.step1Title}</h2>
                  <p className="evang-section-hint">{t.step1Hint}</p>
                </div>
                {selectedIds.length > 0 && (
                  <div className="evang-selected-bar">
                    <span className="evang-selected-pill">
                      ✓ {t.selectedLabel(selectedIds.length)}
                    </span>
                    <button
                      type="button"
                      className="evang-clear-btn"
                      onClick={() => setSelectedIds([])}
                    >
                      {t.clearAll}
                    </button>
                  </div>
                )}
              </div>

              {loading ? (
                <div className="evang-state-box">{t.loading}</div>
              ) : loadErr ? (
                <div className="evang-state-box evang-state-box--err">
                  <p>{t.loadError}</p>
                  <button type="button" className="evang-btn evang-btn--subtle" onClick={loadSlots}>
                    {t.retry}
                  </button>
                </div>
              ) : (
                <div className="evang-days-list">
                  {activeDayGroups.map((group) => {
                    const { weekday, dateText } = splitDayBadge(group.dayLabel);
                    const isToday = group.status === 'today';
                    return (
                      <div
                        key={group.dayDate}
                        className={`evang-day-group${isToday ? ' evang-day-group--today' : ''}`}
                      >
                        <div className="evang-day-banner">
                          <span
                            className={`evang-day-pill${isToday ? ' evang-day-pill--today' : ''}`}
                          >
                            <strong>{dateText || weekday}</strong>
                            {dateText && <span>{weekday}</span>}
                          </span>
                          {isToday && (
                            <span className="evang-today-live-pill">
                              <span className="evang-today-live-dot" aria-hidden="true" />
                              {t.todayBadge}
                            </span>
                          )}
                          <span className="evang-day-rule" aria-hidden="true" />
                        </div>

                        <div className="evang-slots-grid">
                          {group.slots.map((slot) => {
                            const selected = selectedIds.includes(slot.id);
                            const locTbc = isPlaceholderText(slot.location);
                            const leaderTbc = isPlaceholderText(slot.leaderName);
                            const hasFoodTreat = isAndrewLedSlot(slot.leaderName);
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                className={`evang-slot-btn${
                                  selected ? ' evang-slot-btn--selected' : ''
                                }${isToday ? ' evang-slot-btn--today' : ''}${
                                  locTbc ? ' evang-slot-btn--tbc' : ''
                                }`}
                                aria-pressed={selected}
                                onClick={() => toggleSlot(slot.id)}
                              >
                                <span className="evang-slot-check" aria-hidden="true">
                                  {selected ? '✓' : ''}
                                </span>

                                <div className="evang-slot-body">
                                  <div className="evang-slot-top">
                                    <strong className="evang-slot-location">
                                      <span className="evang-slot-pin" aria-hidden="true">
                                        <svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor">
                                          <path
                                            fillRule="evenodd"
                                            d="M10 2a6 6 0 0 0-6 6c0 4.2 5.1 9.1 5.32 9.3a1 1 0 0 0 1.36 0C10.9 17.1 16 12.2 16 8a6 6 0 0 0-6-6Zm0 8.25a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5Z"
                                            clipRule="evenodd"
                                          />
                                        </svg>
                                      </span>
                                      <span className="evang-slot-location__text">
                                        {slot.location}
                                      </span>
                                    </strong>
                                    <span className="evang-slot-time">{slot.timeLabel}</span>
                                  </div>

                                  <div className="evang-slot-meta">
                                    <span
                                      className={
                                        leaderTbc
                                          ? 'evang-slot-leader evang-slot-leader--tbc'
                                          : 'evang-slot-leader'
                                      }
                                    >
                                      <span className="evang-leader-avatar" aria-hidden="true">
                                        {getInitials(slot.leaderName)}
                                      </span>
                                      <span>
                                        {t.ledBy} <b>{slot.leaderName}</b>
                                      </span>
                                    </span>

                                    <div className="evang-slot-tags">
                                      {isToday && (
                                        <span className="evang-tonight-tag">★ {t.todayCardTag}</span>
                                      )}
                                      {slot.guestSignupsCount > 0 && (
                                        <span className="evang-guests-tag">
                                          🎟️ {t.guestSignupsPill(slot.guestSeatsCount, slot.guestSignupsCount)}
                                        </span>
                                      )}
                                      {locTbc && (
                                        <span className="evang-tbc-tag">{t.tbcBadge}</span>
                                      )}
                                      {slot.volunteerCount > 0 && (
                                        <span className="evang-joined-tag">
                                          {t.joinedCount(slot.volunteerCount)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {slot.meetingPoint && (
                                    <div className="evang-slot-meet">
                                      <span aria-hidden="true">📌</span>
                                      <span>
                                        {t.meetingPointLabel} <b>{slot.meetingPoint}</b>
                                      </span>
                                    </div>
                                  )}

                                  {hasFoodTreat && (
                                    <div className="evang-slot-perk">
                                      <span className="evang-slot-perk__icon" aria-hidden="true">
                                        🍽️
                                      </span>
                                      <span>{t.andrewTreatBadge}</span>
                                    </div>
                                  )}

                                  {slot.members && slot.members.length > 0 && (
                                    <div className="evang-slot-roster" aria-label="Members going">
                                      {slot.members.map((m, mIdx) => (
                                        <span
                                          key={`${slot.id}-m-${mIdx}`}
                                          className="evang-member-chip"
                                        >
                                          <span className="evang-member-chip__idx">{mIdx + 1}.</span>
                                          <span className="evang-member-chip__name">{m.name}</span>
                                          {m.note && (
                                            <span className="evang-member-chip__note">
                                              {m.note}
                                            </span>
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {completedDayGroups.length > 0 && (
                    <div className="evang-completed-section">
                      <div className="evang-completed-divider">
                        <span>✓ {t.completedSectionHeading}</span>
                      </div>

                      {completedDayGroups.map((group) => {
                        const { weekday, dateText } = splitDayBadge(group.dayLabel);
                        const isMultiSlotDay = group.slots.length > 1;
                        const dayGuestSignups = group.slots.reduce(
                          (sum, s) => sum + (s.guestSignupsCount || 0),
                          0
                        );
                        const dayGuestSeats = group.slots.reduce(
                          (sum, s) => sum + (s.guestSeatsCount || 0),
                          0
                        );
                        return (
                          <div
                            key={group.dayDate}
                            className="evang-day-group evang-day-group--completed"
                          >
                            <div className="evang-day-banner">
                              <span className="evang-day-pill evang-day-pill--completed">
                                <strong>{dateText || weekday}</strong>
                                {dateText && <span>{weekday}</span>}
                              </span>
                              <span className="evang-completed-pill">✓ {t.completedBadge}</span>
                              {isMultiSlotDay && dayGuestSignups > 0 && (
                                <span className="evang-guests-tag">
                                  🎟️ {t.guestSignupsPill(dayGuestSeats, dayGuestSignups)}
                                </span>
                              )}
                              <span className="evang-day-rule" aria-hidden="true" />
                            </div>

                            <div className="evang-slots-grid">
                              {group.slots.map((slot) => (
                                <button
                                  key={slot.id}
                                  type="button"
                                  disabled
                                  className="evang-slot-btn evang-slot-btn--completed"
                                  aria-disabled="true"
                                >
                                  <span
                                    className="evang-slot-check evang-slot-check--completed"
                                    aria-hidden="true"
                                  >
                                    ✓
                                  </span>

                                  <div className="evang-slot-body">
                                    <div className="evang-slot-top">
                                      <strong className="evang-slot-location">
                                        <span className="evang-slot-pin" aria-hidden="true">
                                          <svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor">
                                            <path
                                              fillRule="evenodd"
                                              d="M10 2a6 6 0 0 0-6 6c0 4.2 5.1 9.1 5.32 9.3a1 1 0 0 0 1.36 0C10.9 17.1 16 12.2 16 8a6 6 0 0 0-6-6Zm0 8.25a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5Z"
                                              clipRule="evenodd"
                                            />
                                          </svg>
                                        </span>
                                        <span className="evang-slot-location__text">
                                          {slot.location}
                                        </span>
                                      </strong>
                                      <span className="evang-slot-time">{slot.timeLabel}</span>
                                    </div>

                                    <div className="evang-slot-meta">
                                      <span className="evang-slot-leader">
                                        <span className="evang-leader-avatar" aria-hidden="true">
                                          {getInitials(slot.leaderName)}
                                        </span>
                                        <span>
                                          {t.ledBy} <b>{slot.leaderName}</b>
                                        </span>
                                      </span>

                                      <div className="evang-slot-tags">
                                        {slot.cardsPlanted > 0 && (
                                          <span className="evang-cards-tag">
                                            🔥 {t.cardsPlantedPill(slot.cardsPlanted)}
                                          </span>
                                        )}
                                        {!isMultiSlotDay && slot.guestSignupsCount > 0 && (
                                          <span className="evang-guests-tag">
                                            🎟️ {t.guestSignupsPill(slot.guestSeatsCount, slot.guestSignupsCount)}
                                          </span>
                                        )}
                                        <span className="evang-done-tag">✓ {t.completedBadge}</span>
                                        {slot.volunteerCount > 0 && (
                                          <span className="evang-joined-tag">
                                            {t.joinedCount(slot.volunteerCount)}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {slot.highlightNote && (
                                      <p className="evang-slot-highlight">✨ {slot.highlightNote}</p>
                                    )}

                                    {slot.members && slot.members.length > 0 && (
                                      <div className="evang-slot-roster" aria-label="Members served">
                                        {slot.members.map((m, mIdx) => (
                                          <span
                                            key={`${slot.id}-m-${mIdx}`}
                                            className="evang-member-chip"
                                          >
                                            <span className="evang-member-chip__idx">{mIdx + 1}.</span>
                                            <span className="evang-member-chip__name">{m.name}</span>
                                            {m.note && (
                                              <span className="evang-member-chip__note">
                                                {m.note}
                                              </span>
                                            )}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Step 2: Member Details + Transport Selector Card */}
            <form
              ref={formSectionRef}
              className="evang-deck evang-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <div>
                <span className="evang-step-eyebrow">{t.step2Badge}</span>
                <h2 className="evang-section-title">{t.step2Title}</h2>
              </div>

              <div className="evang-form-row">
                <div className="evang-field">
                  <label htmlFor="evang-phone" className="evang-label">
                    {t.phoneLabel} <span className="evang-req">*</span>
                  </label>
                  <input
                    id="evang-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="evang-input"
                    placeholder={t.phonePlaceholder}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setFormError('');
                    }}
                    required
                  />
                  {autofillName && (
                    <p className="evang-autofill-note">✨ {t.autofillFound(autofillName)}</p>
                  )}
                </div>

                <div className="evang-field">
                  <label htmlFor="evang-name" className="evang-label">
                    {t.nameLabel} <span className="evang-req">*</span>
                  </label>
                  <input
                    id="evang-name"
                    type="text"
                    autoComplete="name"
                    className="evang-input"
                    placeholder={t.namePlaceholder}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError('');
                    }}
                    required
                  />
                </div>
              </div>

              {/* Transport Option Picker */}
              <div className="evang-field">
                <span className="evang-label" id="evang-transport-label">
                  {t.transportLabel}
                </span>
                <div
                  className="evang-transport-grid"
                  role="radiogroup"
                  aria-labelledby="evang-transport-label"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={transportMode === 'own'}
                    className={`evang-transport-opt${
                      transportMode === 'own' ? ' evang-transport-opt--active' : ''
                    }`}
                    onClick={() => setTransportMode('own')}
                  >
                    <span className="evang-transport-opt__icon" aria-hidden="true">🚗</span>
                    <strong>{t.transportOwnTitle}</strong>
                    <small>{t.transportOwnSub}</small>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={transportMode === 'need_ride'}
                    className={`evang-transport-opt evang-transport-opt--need${
                      transportMode === 'need_ride' ? ' evang-transport-opt--active' : ''
                    }`}
                    onClick={() => setTransportMode('need_ride')}
                  >
                    <span className="evang-transport-opt__icon" aria-hidden="true">🙋</span>
                    <strong>{t.transportNeedTitle}</strong>
                    <small>{t.transportNeedSub}</small>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={transportMode === 'can_drive'}
                    className={`evang-transport-opt${
                      transportMode === 'can_drive' ? ' evang-transport-opt--active' : ''
                    }`}
                    onClick={() => setTransportMode('can_drive')}
                  >
                    <span className="evang-transport-opt__icon" aria-hidden="true">🚐</span>
                    <strong>{t.transportDriveTitle}</strong>
                    <small>{t.transportDriveSub}</small>
                  </button>
                </div>
              </div>

              {transportMode !== 'own' && (
                <div className="evang-field evang-pickup-reveal">
                  <label htmlFor="evang-pickup" className="evang-label">
                    {transportMode === 'need_ride' ? t.pickupNeedLabel : t.pickupDriveLabel}
                  </label>
                  <input
                    id="evang-pickup"
                    type="text"
                    className="evang-input"
                    placeholder={
                      transportMode === 'need_ride'
                        ? t.pickupNeedPlaceholder
                        : t.pickupDrivePlaceholder
                    }
                    value={pickupArea}
                    onChange={(e) => setPickupArea(e.target.value)}
                    maxLength={120}
                  />
                </div>
              )}

              <div className="evang-field">
                <label htmlFor="evang-notes" className="evang-label">
                  {t.notesLabel}
                </label>
                <input
                  id="evang-notes"
                  type="text"
                  className="evang-input"
                  placeholder={t.notesPlaceholder}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={240}
                />
              </div>

              {formError && (
                <div className="evang-error" role="alert">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                className="evang-btn evang-btn--gold evang-btn--lg"
                disabled={submitting || selectedIds.length === 0}
              >
                {submitting
                  ? t.submitting
                  : selectedIds.length === 0
                    ? t.submitEmpty
                    : t.submitReady(selectedIds.length)}
              </button>

              <a href="/reserve" className="evang-link-secondary">
                {t.backToReserve}
              </a>
            </form>

            {/* Floating Bottom Selection Bar */}
            {selectedIds.length > 0 && (
              <div className="evang-sticky-bar">
                <span className="evang-sticky-bar__count">
                  ✦ {t.selectedLabel(selectedIds.length)}
                </span>
                <button
                  type="button"
                  className="evang-sticky-bar__btn"
                  onClick={() => {
                    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  {t.jumpToForm}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
