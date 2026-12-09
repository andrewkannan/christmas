import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EvangelismSignupResult, EvangelismSlotPublic } from '../types.ts';
import {
  fetchEvangelismSlots,
  lookupMemberByPhone,
  submitEvangelismSignup,
} from '../lib/api.ts';

type Lang = 'en' | 'ta';

const STORAGE_KEY = 'cccjb_evangelism_confirmation_v1';

const COPY = {
  en: {
    eyebrow: 'CCCJB BILINGUAL · DECEMBER OUTREACH',
    title: 'Christmas Evangelism',
    subtitle:
      'Pick one or more outreach nights to join our teams across Johor Bahru and share the love of Jesus this Christmas!',
    step1Title: '1. Choose Your Night(s)',
    step1Hint: 'Tap to select as many nights as you can join.',
    selectedLabel: (n: number) => (n === 1 ? '1 slot selected' : `${n} slots selected`),
    clearAll: 'Clear',
    ledBy: 'Led by',
    joinedCount: (n: number) => `${n} joined`,
    tbcBadge: 'Arranging',
    step2Title: '2. Your Details',
    phoneLabel: 'Mobile / WhatsApp Number',
    phonePlaceholder: 'e.g. 012-345 6789',
    autofillFound: (name: string) => `Revival Conference member found — auto-filled for ${name}!`,
    nameLabel: 'Your Full Name',
    namePlaceholder: 'Enter your name',
    notesLabel: 'Optional Note (e.g. carpool, arrival time)',
    notesPlaceholder: 'Optional — e.g. Can drive 3 pax / arriving 7:45 PM',
    submitEmpty: 'Select at least 1 slot above',
    submitReady: (n: number) =>
      n === 1 ? 'Confirm 1 Evangelism Slot' : `Confirm ${n} Evangelism Slots`,
    submitting: 'Saving your sign-up…',
    jumpToForm: 'Enter Name & Phone ↓',
    loading: 'Loading evangelism schedule…',
    loadError: 'Unable to load evangelism slots right now. Please tap retry.',
    retry: 'Retry',
    doneBadge: 'YOU’RE ON THE TEAM!',
    doneTitle: (name: string) => `Thank you, ${name}!`,
    doneSub: 'Your Christmas Evangelism slots are confirmed. Your team leader will reach out on WhatsApp with final meetup details!',
    doneSlotsHeading: 'Your Confirmed Schedule',
    addMoreBtn: 'Sign Up for More Nights',
    backToReserve: 'Need to reserve seats for Christmas Celebration? → /reserve',
  },
  ta: {
    eyebrow: 'CCCJB BILINGUAL · டிசம்பர் நற்செய்தி ஊழியம்',
    title: 'கிறிஸ்துமஸ் நற்செய்தி ஊழியம்',
    subtitle:
      'ஜொகூர் பாரு முழுவதும் இயேசுவின் அன்பை பகிர ஒன்று அல்லது அதற்கு மேற்பட்ட நாட்களைத் தேர்ந்தெடுத்து இணையுங்கள்!',
    step1Title: '1. நாட்களைத் தேர்ந்தெடுக்கவும்',
    step1Hint: 'நீங்கள் இணைய விரும்பும் அனைத்து நாட்களையும் தட்டவும்.',
    selectedLabel: (n: number) => `${n} இடம் தேர்ந்தெடுக்கப்பட்டது`,
    clearAll: 'அழி',
    ledBy: 'வழிநடத்துபவர்:',
    joinedCount: (n: number) => `${n} பேர் இணைந்தனர்`,
    tbcBadge: 'ஏற்பாடு செய்யப்படுகிறது',
    step2Title: '2. உங்கள் விவரங்கள்',
    phoneLabel: 'கைபேசி / WhatsApp எண்',
    phonePlaceholder: 'எ.கா. 012-345 6789',
    autofillFound: (name: string) => `Revival Conference உறுப்பினர் — ${name} தானாக நிரப்பப்பட்டது!`,
    nameLabel: 'உங்கள் முழுப் பெயர்',
    namePlaceholder: 'உங்கள் பெயரை உள்ளிடவும்',
    notesLabel: 'விருப்பக் குறிப்பு (எ.கா. கார் வசதி, வருகை நேரம்)',
    notesPlaceholder: 'விருப்பம் — எ.கா. 3 பேரை அழைத்து வர முடியும்',
    submitEmpty: 'மேலே குறைந்தது 1 இடத்தைத் தேர்ந்தெடுக்கவும்',
    submitReady: (n: number) => `${n} நற்செய்தி இடங்களை உறுதி செய்`,
    submitting: 'பதிவு செய்யப்படுகிறது…',
    jumpToForm: 'பெயர் & எண் உள்ளிடவும் ↓',
    loading: 'நற்செய்தி அட்டவணை ஏற்றப்படுகிறது…',
    loadError: 'அட்டவணையை ஏற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
    retry: 'மீண்டும் முயற்சி',
    doneBadge: 'நீங்கள் குழுவில் இணைந்தீர்கள்!',
    doneTitle: (name: string) => `நன்றி, ${name}!`,
    doneSub: 'உங்கள் கிறிஸ்துமஸ் நற்செய்தி ஊழிய நாட்கள் உறுதிசெய்யப்பட்டன. உங்கள் குழுத் தலைவர் WhatsApp மூலம் தொடர்பு கொள்வார்!',
    doneSlotsHeading: 'உங்கள் உறுதிசெய்யப்பட்ட நாட்கள்',
    addMoreBtn: 'மேலும் நாட்கள் சேர்க்கவும்',
    backToReserve: 'கிறிஸ்துமஸ் கொண்டாட்ட இருக்கை முன்பதிவுக்கு → /reserve',
  },
} as const;

function isPlaceholderText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return lower.includes('tbc') || lower.includes('another location') || lower.includes('another leader');
}

function loadSavedConfirmation(): EvangelismSignupResult | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EvangelismSignupResult;
    if (parsed && parsed.volunteerName && Array.isArray(parsed.confirmedSlots) && parsed.confirmedSlots.length > 0) {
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

  // Group slots cleanly by date
  const groupedDays = useMemo(() => {
    const map = new Map<string, { dayDate: string; dayLabel: string; slots: EvangelismSlotPublic[] }>();
    for (const s of slots) {
      const existing = map.get(s.dayDate);
      if (existing) {
        existing.slots.push(s);
      } else {
        map.set(s.dayDate, { dayDate: s.dayDate, dayLabel: s.dayLabel, slots: [s] });
      }
    }
    return Array.from(map.values());
  }, [slots]);

  const toggleSlot = (slotId: number) => {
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
        notes: notes.trim(),
        countryCode: '60',
      });
      setSlots(res.slots);

      // Merge with any previously saved slots for the same phone in local confirmation view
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
    }
    setConfirmation(null);
    void loadSlots();
  };

  return (
    <div className="evang-page">
      <div className="evang-shell">
        {/* Top Hero Banner */}
        <header className="evang-hero">
          <div className="evang-hero__top">
            <img src="/favicon.svg" alt="" className="evang-hero__logo" width="48" height="48" />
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

          <div className="evang-hero__eyebrow">{t.eyebrow}</div>
          <h1 className="evang-hero__title">{t.title}</h1>
          <p className="evang-hero__sub">{t.subtitle}</p>
        </header>

        {/* Confirmation View */}
        {confirmation ? (
          <section className="evang-card evang-done" aria-live="polite">
            <span className="evang-done__badge">✓ {t.doneBadge}</span>
            <h2 className="evang-done__title">{t.doneTitle(confirmation.volunteerName)}</h2>
            <p className="evang-done__sub">{t.doneSub}</p>

            <div className="evang-done__list-wrap">
              <h3 className="evang-done__list-heading">{t.doneSlotsHeading}</h3>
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
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="evang-done__actions">
              <button type="button" className="evang-btn evang-btn--primary" onClick={handleAddMore}>
                {t.addMoreBtn}
              </button>
              <a href="/reserve" className="evang-link-secondary">
                {t.backToReserve}
              </a>
            </div>
          </section>
        ) : (
          <>
            {/* Step 1: Multi-Select Outreach Schedule */}
            <section className="evang-card" aria-label="Evangelism outreach schedule">
              <div className="evang-section-head">
                <div>
                  <h2 className="evang-section-title">{t.step1Title}</h2>
                  <p className="evang-section-hint">{t.step1Hint}</p>
                </div>
                {selectedIds.length > 0 && (
                  <div className="evang-selected-bar">
                    <span className="evang-selected-pill">{t.selectedLabel(selectedIds.length)}</span>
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
                  {groupedDays.map((group) => (
                    <div key={group.dayDate} className="evang-day-group">
                      <h3 className="evang-day-heading">{group.dayLabel}</h3>
                      <div className="evang-slots-grid">
                        {group.slots.map((slot) => {
                          const selected = selectedIds.includes(slot.id);
                          const locTbc = isPlaceholderText(slot.location);
                          const leaderTbc = isPlaceholderText(slot.leaderName);
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              className={`evang-slot-btn${selected ? ' evang-slot-btn--selected' : ''}`}
                              aria-pressed={selected}
                              onClick={() => toggleSlot(slot.id)}
                            >
                              <span className="evang-slot-check" aria-hidden="true">
                                {selected ? '✓' : ''}
                              </span>
                              <div className="evang-slot-body">
                                <div className="evang-slot-top">
                                  <strong className="evang-slot-location">
                                    {slot.location}
                                  </strong>
                                  <span className="evang-slot-time">{slot.timeLabel}</span>
                                </div>
                                <div className="evang-slot-meta">
                                  <span className={leaderTbc ? 'evang-slot-leader evang-slot-leader--tbc' : 'evang-slot-leader'}>
                                    {t.ledBy} {slot.leaderName}
                                  </span>
                                  <div className="evang-slot-tags">
                                    {locTbc && <span className="evang-tbc-tag">{t.tbcBadge}</span>}
                                    {slot.volunteerCount > 0 && (
                                      <span className="evang-joined-tag">
                                        {t.joinedCount(slot.volunteerCount)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Step 2: Member Details Form */}
            <form
              ref={formSectionRef}
              className="evang-card evang-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <h2 className="evang-section-title">{t.step2Title}</h2>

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
                className="evang-btn evang-btn--primary evang-btn--lg"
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

            {/* Floating Mobile Quick-Jump Bar when slots are selected */}
            {selectedIds.length > 0 && (
              <div className="evang-sticky-bar">
                <span className="evang-sticky-bar__count">
                  ✓ {t.selectedLabel(selectedIds.length)}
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
