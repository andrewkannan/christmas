import { useEffect, useState, type FormEvent } from 'react';
import type { HomeChurchSignupResult } from '../types.ts';
import { fetchHomeChurchSummary, submitHomeChurchNewcomer } from '../lib/api.ts';

type Lang = 'en' | 'ta';

const GROUP_SLUG = 'selesajaya';
const ADDRESS_QUERY = encodeURIComponent(
  'No 1, Jalan Mutiara Jaya 5, Taman Mutiara Jaya, 81300 Skudai, Johor'
);
const GOOGLE_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${ADDRESS_QUERY}`;
const WAZE_URL = `https://waze.com/ul?q=${ADDRESS_QUERY}&navigate=yes`;

const SNOW_FLAKES = [
  { left: 7, size: 12, dur: 15, delay: -3 },
  { left: 19, size: 8, dur: 20, delay: -9 },
  { left: 33, size: 13, dur: 17, delay: -5 },
  { left: 49, size: 9, dur: 22, delay: -12 },
  { left: 64, size: 11, dur: 16, delay: -4 },
  { left: 79, size: 14, dur: 19, delay: -8 },
  { left: 91, size: 9, dur: 18, delay: -11 },
] as const;

const COPY = {
  en: {
    churchTop: 'CCC JB BILINGUAL',
    groupTag: 'SELESA JAYA HOME CHURCH',
    titleMain: 'CHRISTMAS',
    titleScript: '@ Home Church',
    dateText: 'Saturday, 12 December 2026',
    timeText: '6.00 pm',
    hostText: "Bro Mahendran & Sis Jessica's place",
    addressText: 'No 1, Jalan Mutiara Jaya 5, Taman Mutiara Jaya, 81300 Skudai, Johor',
    googleMaps: 'Google Maps',
    waze: 'Waze',
    formEyebrow: 'NEWCOMER WELCOME',
    formTitle: 'Sign Up & Join Us Tonight!',
    formSub: 'Takes 15 seconds — we’re so glad you’re celebrating Christmas with us!',
    nameLabel: 'Full Name',
    namePlaceholder: 'Enter your name',
    phoneLabel: 'Phone / WhatsApp Number',
    phonePlaceholder: 'e.g. 012-345 6789',
    invitedByLabel: 'Brought by Who?',
    invitedByPlaceholder: 'e.g. Name of friend / member',
    submitBtn: 'Register Now →',
    submittingBtn: 'Registering…',
    errName: 'Please enter your name.',
    errPhone: 'Please enter a valid mobile / WhatsApp number.',
    errInvitedBy: 'Please enter who brought or invited you.',
    welcomeBadge: 'WARM WELCOME!',
    welcomeTitle: (name: string) => `Welcome, ${name}!`,
    welcomeSub:
      'Thank you for joining Christmas @ Home Church! We’re thrilled to celebrate this joyous evening with you.',
    detailName: 'Name',
    detailPhone: 'Number',
    detailBroughtBy: 'Brought by',
    registerAnother: '+ Register Another Newcomer',
    showQrLink: 'Member QR Code Poster',
    celebrationLink: 'Also join our main Christmas Celebration (24 Dec) →',
    joinedBadge: (n: number) => `${n} ${n === 1 ? 'Newcomer' : 'Newcomers'} Welcomed`,
  },
  ta: {
    churchTop: 'CCC JB BILINGUAL',
    groupTag: 'செலெசா ஜெயா இல்ல சபை',
    titleMain: 'CHRISTMAS',
    titleScript: '@ Home Church',
    dateText: 'சனிக்கிழமை, 12 டிசம்பர் 2026',
    timeText: 'மாலை 6.00 மணி',
    hostText: 'சகோ. மகேந்திரன் & சகோ. ஜெசிகா இல்லம்',
    addressText: 'No 1, Jalan Mutiara Jaya 5, Taman Mutiara Jaya, 81300 Skudai, Johor',
    googleMaps: 'Google Maps',
    waze: 'Waze',
    formEyebrow: 'புதிய விருந்தினர் பதிவு',
    formTitle: 'இன்றைய கொண்டாட்டத்தில் இணையுங்கள்!',
    formSub: 'வெறும் 15 வினாடிகள் — உங்களை அன்புடன் வரவேற்கிறோம்!',
    nameLabel: 'முழுப் பெயர்',
    namePlaceholder: 'உங்கள் பெயரை உள்ளிடவும்',
    phoneLabel: 'கைபேசி / WhatsApp எண்',
    phonePlaceholder: 'எ.கா. 012-345 6789',
    invitedByLabel: 'யாரால் அழைத்து வரப்பட்டீர்கள்?',
    invitedByPlaceholder: 'உங்களை அழைத்த நண்பர் / சபை உறுப்பினர் பெயர்',
    submitBtn: 'பதிவு செய் →',
    submittingBtn: 'பதிவு செய்யப்படுகிறது…',
    errName: 'தயவுசெய்து உங்கள் பெயரை உள்ளிடவும்.',
    errPhone: 'தயவுசெய்து சரியான கைபேசி எண்ணை உள்ளிடவும்.',
    errInvitedBy: 'உங்களை அழைத்தவரின் பெயரை உள்ளிடவும்.',
    welcomeBadge: 'அன்பான வரவேற்பு!',
    welcomeTitle: (name: string) => `வரவேற்கிறோம், ${name}!`,
    welcomeSub:
      'Christmas @ Home Church கொண்டாட்டத்தில் இணைந்தமைக்கு மிக்க நன்றி! உங்களுடன் கொண்டாடுவதில் மகிழ்ச்சி.',
    detailName: 'பெயர்',
    detailPhone: 'கைபேசி எண்',
    detailBroughtBy: 'அழைத்து வந்தவர்',
    registerAnother: '+ மற்றொரு புதிய விருந்தினரைப் பதிவு செய்',
    showQrLink: 'QR Code போஸ்டர்',
    celebrationLink: 'டிசம்பர் 24 கிறிஸ்துமஸ் கொண்டாட்டத்திற்கும் பதிவு செய்க →',
    joinedBadge: (n: number) => `${n} புதிய விருந்தினர்கள் பதிவு`,
  },
} as const;

export function HomeChurchSelesaJayaPage({
  onOpenPoster,
}: {
  onOpenPoster?: () => void;
}) {
  const [lang, setLang] = useState<Lang>('en');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [invitedBy, setInvitedBy] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<HomeChurchSignupResult | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);

  const t = COPY[lang];

  useEffect(() => {
    fetchHomeChurchSummary(GROUP_SLUG)
      .then((res) => setTotalCount(res.totalCount))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError(t.errName);
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setError(t.errPhone);
      return;
    }
    if (invitedBy.trim().length < 2) {
      setError(t.errInvitedBy);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitHomeChurchNewcomer(
        {
          name: name.trim(),
          phone: phone.trim(),
          invitedBy: invitedBy.trim(),
          countryCode: '60',
        },
        GROUP_SLUG
      );
      setResult(res.result);
      setTotalCount(res.totalCount);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterAnother = () => {
    setResult(null);
    setName('');
    setPhone('');
    // Keep invitedBy cleared or let next person type cleanly
    setInvitedBy('');
    setError('');
  };

  return (
    <div className="hc-page">
      <div className="hc-atmosphere" aria-hidden="true">
        {SNOW_FLAKES.map((s, idx) => (
          <span
            key={idx}
            className="hc-snow"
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
        <svg className="hc-corner-flake hc-corner-flake--tl" viewBox="0 0 120 120" fill="none">
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
            <line x1="60" y1="8" x2="60" y2="112" />
            <line x1="8" y1="60" x2="112" y2="60" />
            <line x1="22" y1="22" x2="98" y2="98" />
            <line x1="98" y1="22" x2="22" y2="98" />
            <path d="M48 22 L60 34 L72 22 M48 98 L60 86 L72 98 M22 48 L34 60 L22 72 M98 48 L86 60 L98 72" />
          </g>
        </svg>
        <svg className="hc-corner-flake hc-corner-flake--br" viewBox="0 0 120 120" fill="none">
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
            <line x1="60" y1="8" x2="60" y2="112" />
            <line x1="8" y1="60" x2="112" y2="60" />
            <line x1="22" y1="22" x2="98" y2="98" />
            <line x1="98" y1="22" x2="22" y2="98" />
            <path d="M48 22 L60 34 L72 22 M48 98 L60 86 L72 98 M22 48 L34 60 L22 72 M98 48 L86 60 L98 72" />
          </g>
        </svg>
      </div>

      <div className="hc-shell">
        {/* Top Brand + Language Bar */}
        <div className="hc-topbar">
          <div className="hc-brand">
            <span className="hc-brand__ring">
              <img src="/favicon.svg" alt="" width="34" height="34" />
            </span>
            <div className="hc-brand__text">
              <span className="hc-brand__church">{t.churchTop}</span>
              <span className="hc-brand__group">{t.groupTag}</span>
            </div>
          </div>

          <div className="hc-lang" role="group" aria-label="Language">
            <button
              type="button"
              className={lang === 'en' ? 'hc-lang__btn hc-lang__btn--active' : 'hc-lang__btn'}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={lang === 'ta' ? 'hc-lang__btn hc-lang__btn--active' : 'hc-lang__btn'}
              onClick={() => setLang('ta')}
            >
              தமிழ்
            </button>
          </div>
        </div>

        {/* Hero Matching the Uploaded "CHRISTMAS @ Home Church" Poster */}
        <header className="hc-hero">
          <div className="hc-flourish" aria-hidden="true">
            ✦ ─── ❄ ─── ✦
          </div>
          <h1 className="hc-title">
            <span className="hc-title__main">{t.titleMain}</span>
            <span className="hc-title__script">{t.titleScript}</span>
          </h1>

          <div className="hc-event-card">
            <div className="hc-event-row">
              <span className="hc-event-pill">
                <span aria-hidden="true">📅</span> {t.dateText}
              </span>
              <span className="hc-event-pill hc-event-pill--gold">
                <span aria-hidden="true">🕕</span> {t.timeText}
              </span>
            </div>

            <div className="hc-event-place">
              <span className="hc-event-place__host">
                <span aria-hidden="true">📍</span> {t.hostText}
              </span>
              <span className="hc-event-place__addr">{t.addressText}</span>
            </div>

            <div className="hc-event-nav">
              <a
                href={GOOGLE_MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hc-nav-chip"
              >
                🗺️ {t.googleMaps}
              </a>
              <a
                href={WAZE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hc-nav-chip"
              >
                🚗 {t.waze}
              </a>
              {totalCount > 0 && (
                <span className="hc-count-chip">✨ {t.joinedBadge(totalCount)}</span>
              )}
            </div>
          </div>
        </header>

        {/* Form OR Warm Welcome Confirmation Pass */}
        {result ? (
          <section className="hc-card hc-done" aria-live="polite">
            <div className="hc-done__crest">
              <span className="hc-done__badge">✦ {t.welcomeBadge} ✦</span>
              <h2 className="hc-done__title">{t.welcomeTitle(result.name)}</h2>
              <p className="hc-done__sub">{t.welcomeSub}</p>
            </div>

            <div className="hc-done__summary">
              <div className="hc-done__row">
                <span>{t.detailName}</span>
                <strong>{result.name}</strong>
              </div>
              <div className="hc-done__row">
                <span>{t.detailPhone}</span>
                <strong>{result.phone}</strong>
              </div>
              <div className="hc-done__row">
                <span>{t.detailBroughtBy}</span>
                <strong>{result.invitedBy}</strong>
              </div>
            </div>

            <div className="hc-done__actions">
              <button
                type="button"
                className="hc-btn hc-btn--gold"
                onClick={handleRegisterAnother}
              >
                {t.registerAnother}
              </button>
              <a href="/register" className="hc-link-muted">
                {t.celebrationLink}
              </a>
            </div>
          </section>
        ) : (
          <form className="hc-card hc-form" onSubmit={handleSubmit} noValidate>
            <div className="hc-form__head">
              <span className="hc-eyebrow">{t.formEyebrow}</span>
              <h2 className="hc-form__title">{t.formTitle}</h2>
              <p className="hc-form__sub">{t.formSub}</p>
            </div>

            <div className="hc-field">
              <label htmlFor="hc-name" className="hc-label">
                {t.nameLabel} <span className="hc-req">*</span>
              </label>
              <input
                id="hc-name"
                type="text"
                autoComplete="name"
                className="hc-input"
                placeholder={t.namePlaceholder}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                maxLength={80}
                required
              />
            </div>

            <div className="hc-field">
              <label htmlFor="hc-phone" className="hc-label">
                {t.phoneLabel} <span className="hc-req">*</span>
              </label>
              <input
                id="hc-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="hc-input"
                placeholder={t.phonePlaceholder}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setError('');
                }}
                maxLength={32}
                required
              />
            </div>

            <div className="hc-field">
              <label htmlFor="hc-invited-by" className="hc-label">
                {t.invitedByLabel} <span className="hc-req">*</span>
              </label>
              <input
                id="hc-invited-by"
                type="text"
                className="hc-input"
                placeholder={t.invitedByPlaceholder}
                value={invitedBy}
                onChange={(e) => {
                  setInvitedBy(e.target.value);
                  setError('');
                }}
                maxLength={80}
                required
              />
            </div>

            {error && (
              <div className="hc-error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="hc-btn hc-btn--gold" disabled={submitting}>
              {submitting ? t.submittingBtn : t.submitBtn}
            </button>
          </form>
        )}

        <footer className="hc-footer">
          <a
            href="/homechurchselesajaya/poster"
            className="hc-footer__poster-link"
            onClick={(e) => {
              if (onOpenPoster) {
                e.preventDefault();
                onOpenPoster();
              }
            }}
          >
            📲 {t.showQrLink}
          </a>
        </footer>
      </div>
    </div>
  );
}
