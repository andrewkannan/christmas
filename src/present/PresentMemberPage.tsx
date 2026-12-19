import { useCallback, useEffect, useMemo, useState } from 'react';

const EVENT_TARGET_ISO = '2026-12-24T19:30:00+08:00';
const SLIDE_DURATION_MS = 10000;

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

function computeCountdown(nowMs: number): CountdownParts {
  const targetMs = Date.parse(EVENT_TARGET_ISO);
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSecs = Math.floor(diff / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  return { days, hours, minutes, seconds, started: false };
}

type SlideTheme = 'crimson' | 'gold' | 'prayer' | 'emerald' | 'mission' | 'finale';

interface SlideMeta {
  id: string;
  label: string;
  theme: SlideTheme;
}

const SLIDES: ReadonlyArray<SlideMeta> = [
  { id: 'countdown', label: 'Countdown', theme: 'crimson' },
  { id: 'invite', label: 'Invite One More', theme: 'gold' },
  { id: 'pray', label: 'Pray Together', theme: 'prayer' },
  { id: 'experience', label: 'Highlights', theme: 'emerald' },
  { id: 'mission', label: 'This Week', theme: 'mission' },
  { id: 'finale', label: 'Bring Them Home', theme: 'finale' },
];

const PM_SNOW = [
  { left: 5, size: 12, dur: 18, delay: -2 },
  { left: 16, size: 9, dur: 22, delay: -9 },
  { left: 28, size: 13, dur: 17, delay: -5 },
  { left: 42, size: 10, dur: 21, delay: -12 },
  { left: 56, size: 12, dur: 19, delay: -4 },
  { left: 70, size: 9, dur: 23, delay: -10 },
  { left: 83, size: 13, dur: 17, delay: -6 },
  { left: 94, size: 10, dur: 20, delay: -8 },
] as const;

const PM_STARS = [
  { left: 8, top: 18, size: 18, delay: 0.2 },
  { left: 22, top: 76, size: 13, delay: 1.1 },
  { left: 37, top: 24, size: 11, delay: 0.7 },
  { left: 64, top: 19, size: 15, delay: 1.6 },
  { left: 79, top: 78, size: 14, delay: 0.5 },
  { left: 91, top: 28, size: 17, delay: 1.3 },
] as const;

export function PresentMemberPage() {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [slideIdx, setSlideIdx] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const goNext = useCallback(() => {
    setSlideIdx((i) => (i + 1) % SLIDES.length);
  }, []);

  const goPrev = useCallback(() => {
    setSlideIdx((i) => (i - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, slideIdx]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, toggleFullscreen]);

  const countdown = useMemo(() => computeCountdown(nowMs), [nowMs]);
  const currentSlide = SLIDES[slideIdx];

  return (
    <div
      className={`pms-screen pms-theme--${currentSlide.theme}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Christmas Final Week Church Encouragement Slideshow"
    >
      {/* Ambient twinkling stars & gentle snowfall */}
      <div className="pms-atmosphere" aria-hidden="true">
        <div className="pms-halo pms-halo--left" />
        <div className="pms-halo pms-halo--right" />
        {PM_STARS.map((st, idx) => (
          <span
            key={`star-${idx}`}
            className="pms-star"
            style={{
              left: `${st.left}%`,
              top: `${st.top}%`,
              fontSize: `${st.size}px`,
              animationDelay: `${st.delay}s`,
            }}
          >
            ✦
          </span>
        ))}
        {PM_SNOW.map((s, idx) => (
          <span
            key={`snow-${idx}`}
            className="pms-snow"
            style={{
              left: `${s.left}%`,
              fontSize: `${s.size}px`,
              animationDuration: `${s.dur}s`,
              animationDelay: `${s.delay}s`,
            }}
          >
            {idx % 2 === 0 ? '❄' : '•'}
          </span>
        ))}
      </div>

      <div className="pms-shell">
        {/* Sleek Top Cinema Bar: Church Identity + Always-On Live Countdown */}
        <header className="pms-topbar">
          <div className="pms-brand">
            <span className="pms-logo-ring" aria-hidden="true">
              <img src="/favicon.svg" alt="" width="40" height="40" />
            </span>
            <div>
              <span className="pms-brand__eyebrow">CCCJB BILINGUAL · FINAL COUNTDOWN WEEK</span>
              <span className="pms-brand__title">
                Jesus, the King of Glory · Thu, 24 Dec · 7:30 PM · Menara Zurich Lvl 8
              </span>
            </div>
          </div>

          <div className="pms-mini-cd" aria-label="Countdown to Christmas Celebration">
            {countdown.started ? (
              <strong className="pms-mini-cd__live">🎄 CELEBRATING TONIGHT!</strong>
            ) : (
              <>
                <span className="pms-mini-cd__tag">COUNTDOWN</span>
                <div className="pms-mini-cd__grid">
                  <div className="pms-mini-cd__unit">
                    <strong>{countdown.days}</strong>
                    <span>{countdown.days === 1 ? 'DAY' : 'DAYS'}</span>
                  </div>
                  <i>:</i>
                  <div className="pms-mini-cd__unit">
                    <strong>{String(countdown.hours).padStart(2, '0')}</strong>
                    <span>HRS</span>
                  </div>
                  <i>:</i>
                  <div className="pms-mini-cd__unit">
                    <strong>{String(countdown.minutes).padStart(2, '0')}</strong>
                    <span>MIN</span>
                  </div>
                  <i>:</i>
                  <div className="pms-mini-cd__unit">
                    <strong>{String(countdown.seconds).padStart(2, '0')}</strong>
                    <span>SEC</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Full-Width Center Cinema Stage */}
        <main className="pms-stage" aria-live="polite">
          {slideIdx === 0 && (
            <section className="pms-slide pms-slide--hero" key="slide-0">
              <span className="pms-pill-badge">🔥 FINAL WEEK · CHRISTMAS EVE 2026</span>
              <h1 className="pms-display-title">
                This Thursday, Let’s Fill Every Seat for the{' '}
                <span className="pms-gold-text">King of Glory!</span>
              </h1>
              <p className="pms-tamil-lead">
                இந்த வியாழன், மகிமையின் ராஜாவிற்காக ஒவ்வொரு இருக்கையையும் நிரப்புவோம்!
              </p>

              {/* Giant Centerpiece Countdown */}
              <div className="pms-big-cd" aria-label="Live countdown clock">
                {countdown.started ? (
                  <div className="pms-big-cd__celebrate">🎄 TONIGHT IS THE NIGHT! WELCOME HOME!</div>
                ) : (
                  <>
                    <div className="pms-big-cd__box">
                      <strong>{countdown.days}</strong>
                      <span>{countdown.days === 1 ? 'DAY' : 'DAYS'}</span>
                    </div>
                    <span className="pms-big-cd__colon" aria-hidden="true">:</span>
                    <div className="pms-big-cd__box">
                      <strong>{String(countdown.hours).padStart(2, '0')}</strong>
                      <span>HOURS</span>
                    </div>
                    <span className="pms-big-cd__colon" aria-hidden="true">:</span>
                    <div className="pms-big-cd__box">
                      <strong>{String(countdown.minutes).padStart(2, '0')}</strong>
                      <span>MINUTES</span>
                    </div>
                    <span className="pms-big-cd__colon" aria-hidden="true">:</span>
                    <div className="pms-big-cd__box pms-big-cd__box--sec">
                      <strong>{String(countdown.seconds).padStart(2, '0')}</strong>
                      <span>SECONDS</span>
                    </div>
                  </>
                )}
              </div>

              <div className="pms-event-ribbon">
                <span>📅 Thu, 24 December 2026</span>
                <span>•</span>
                <span>⏰ 7:30 PM (Doors Open 7:15 PM)</span>
                <span>•</span>
                <span>📍 Menara Zurich, Level 8 · Auditorium 3</span>
              </div>
            </section>
          )}

          {slideIdx === 1 && (
            <section className="pms-slide" key="slide-1">
              <span className="pms-pill-badge">✨ ONE INVITE CAN CHANGE A LIFE FOREVER</span>
              <h1 className="pms-display-title">
                Who’s Sitting Beside You{' '}
                <span className="pms-gold-text">This Thursday?</span>
              </h1>
              <p className="pms-tamil-lead">
                இந்த வியாழன் உங்கள் அருகில் யார் அமரப்போகிறார்கள்? உங்கள் ஒரு அன்பான அழைப்பு ஒரு வாழ்வை மாற்றும்!
              </p>

              <div className="pms-cards-3">
                <article className="pms-card">
                  <span className="pms-card__icon" aria-hidden="true">🤝</span>
                  <h2>A Friend or Colleague</h2>
                  <p>
                    People are more open to a Christmas invitation than any other week of the year.
                    Send that warm personal message today!
                  </p>
                  <span className="pms-card__ta">உங்கள் நண்பர் அல்லது சக ஊழியருக்கு இன்று செய்தி அனுப்புங்கள்</span>
                </article>

                <article className="pms-card pms-card--highlight">
                  <span className="pms-card__icon" aria-hidden="true">🏠</span>
                  <h2>Family &amp; Neighbours</h2>
                  <p>
                    Don’t just invite them — offer to pick them up or meet them at the lobby so
                    they walk in feeling loved and welcomed.
                  </p>
                  <span className="pms-card__ta">குடும்பத்தினர் &amp; அண்டை வீட்டாரை உங்களோடு அழைத்து வாருங்கள்</span>
                </article>

                <article className="pms-card">
                  <span className="pms-card__icon" aria-hidden="true">🎁</span>
                  <h2>Everything Is Ready</h2>
                  <p>
                    Free entry, free festive dinner, inspiring drama &amp; dance, and exciting lucky
                    draw — just bring them, God will do the rest!
                  </p>
                  <span className="pms-card__ta">இலவச அனுமதி · இலவச உணவு · நாடகம் · நடனம் · அதிர்ஷ்டக் குலுக்கல்</span>
                </article>
              </div>
            </section>
          )}

          {slideIdx === 2 && (
            <section className="pms-slide pms-slide--prayer" key="slide-2">
              <span className="pms-pill-badge pms-pill-badge--prayer">🙏 CHURCH-WIDE CALL TO PRAYER</span>
              <h1 className="pms-display-title">
                Pray Before You Invite.{' '}
                <span className="pms-gold-text">Pray Until They Arrive.</span>
              </h1>
              <p className="pms-tamil-lead">
                அழைப்பதற்கு முன் ஜெபியுங்கள். அவர்கள் வரும் வரை ஜெபியுங்கள்.
              </p>

              <div className="pms-cards-3">
                <article className="pms-card pms-card--prayer">
                  <span className="pms-card__icon" aria-hidden="true">❤️</span>
                  <h2>1. Open &amp; Receptive Hearts</h2>
                  <p>
                    Pray by name for every friend, family member, and outreach guest — that God
                    stirs their hearts to say <strong>YES</strong> this week.
                  </p>
                  <span className="pms-card__ta">ஒவ்வொரு விருந்தினரின் உள்ளமும் இயேசுவின் அன்பிற்குத் திறக்கப்பட ஜெபியுங்கள்</span>
                </article>

                <article className="pms-card pms-card--prayer">
                  <span className="pms-card__icon" aria-hidden="true">🛡️</span>
                  <h2>2. Clear Road &amp; Protection</h2>
                  <p>
                    Pray against heavy rain, traffic delays, sickness, or last-minute excuses — let
                    every invited guest arrive safely and joyfully.
                  </p>
                  <span className="pms-card__ta">மழை, தடைகள் நீங்கி அனைவரும் பாதுகாப்பாக வந்து சேர ஜெபியுங்கள்</span>
                </article>

                <article className="pms-card pms-card--prayer">
                  <span className="pms-card__icon" aria-hidden="true">🔥</span>
                  <h2>3. Glory of Jesus in the Room</h2>
                  <p>
                    Pray for our worship, drama, dance, hospitality, and Word — that every person
                    encounters Jesus, the King of Glory.
                  </p>
                  <span className="pms-card__ta">மகிமையின் ராஜா இயேசுவின் பிரசன்னம் அன்று இரவு நிரம்ப ஜெபியுங்கள்</span>
                </article>
              </div>

              <blockquote className="pms-verse-bar">
                “Who is this King of glory? The Lord of hosts, He is the King of glory.”
                <cite>— Psalm 24:10</cite>
              </blockquote>
            </section>
          )}

          {slideIdx === 3 && (
            <section className="pms-slide" key="slide-3">
              <span className="pms-pill-badge">🎄 AN UNFORGETTABLE CHRISTMAS EVE</span>
              <h1 className="pms-display-title">
                Bring Them Ready for{' '}
                <span className="pms-gold-text">Joy, Wonder &amp; Grace!</span>
              </h1>
              <p className="pms-tamil-lead">
                மகிழ்ச்சி, அற்புதம் மற்றும் கிருபை நிறைந்த மறக்க முடியாத கிறிஸ்துமஸ் கொண்டாட்டம்!
              </p>

              <div className="pms-cards-4">
                <article className="pms-feature-tile">
                  <span className="pms-feature-tile__icon" aria-hidden="true">🍽️</span>
                  <h2>Free Festive Food</h2>
                  <p>Delicious Christmas fellowship meal prepared with love for every guest.</p>
                </article>
                <article className="pms-feature-tile">
                  <span className="pms-feature-tile__icon" aria-hidden="true">🎭</span>
                  <h2>Drama &amp; Dance</h2>
                  <p>Vibrant live creative performances celebrating the true story of Christmas.</p>
                </article>
                <article className="pms-feature-tile">
                  <span className="pms-feature-tile__icon" aria-hidden="true">🎉</span>
                  <h2>Exciting Lucky Draw</h2>
                  <p>Fun Christmas surprises and special gifts waiting to bless our guests.</p>
                </article>
                <article className="pms-feature-tile pms-feature-tile--gold">
                  <span className="pms-feature-tile__icon" aria-hidden="true">👑</span>
                  <h2>Worship &amp; Word</h2>
                  <p>Lifting up Jesus, the King of Glory — hope, peace, and joy for every home.</p>
                </article>
              </div>

              <div className="pms-free-banner">
                ✨ FREE ENTRY FOR ALL · ENGLISH &amp; தமிழ் · EVERYONE IS WELCOME! ✨
              </div>
            </section>
          )}

          {slideIdx === 4 && (
            <section className="pms-slide" key="slide-4">
              <span className="pms-pill-badge">🚀 YOUR FINAL WEEK MISSION</span>
              <h1 className="pms-display-title">
                Text Today. Remind Wednesday.{' '}
                <span className="pms-gold-text">Bring Them Thursday!</span>
              </h1>
              <p className="pms-tamil-lead">
                இன்று தொடர்பு கொள்ளுங்கள். புதன் நினைவூட்டுங்கள். வியாழன் ஒன்றாக அழைத்து வாருங்கள்!
              </p>

              <div className="pms-timeline">
                <article className="pms-step-card">
                  <div className="pms-step-card__day">STEP 1 · TODAY</div>
                  <h2>💌 Reach Out Personally</h2>
                  <p>
                    Message or call the friend, family member, or colleague on your heart. A warm
                    personal invite beats a forwarded poster every time!
                  </p>
                </article>

                <article className="pms-step-card pms-step-card--mid">
                  <div className="pms-step-card__day">STEP 2 · WED, 23 DEC</div>
                  <h2>🙏 Confirm, Offer a Ride &amp; Pray</h2>
                  <p>
                    Send a friendly reminder: <em>“Can’t wait to see you tomorrow at 7:15 PM!”</em>{' '}
                    Check if they need transport and lift them up in prayer.
                  </p>
                </article>

                <article className="pms-step-card pms-step-card--final">
                  <div className="pms-step-card__day">STEP 3 · THU, 24 DEC</div>
                  <h2>🎄 Walk In Together · 7:15 PM</h2>
                  <p>
                    Arrive early at Menara Zurich (Park Level 4+ → Lift to Level 8, Auditorium 3)
                    and welcome them like VIPs!
                  </p>
                </article>
              </div>
            </section>
          )}

          {slideIdx === 5 && (
            <section className="pms-slide pms-slide--finale" key="slide-5">
              <span className="pms-pill-badge">👑 CCCJB BILINGUAL · ONE CHURCH, ONE HEART</span>
              <h1 className="pms-display-title pms-display-title--xl">
                Let’s Bring Them <span className="pms-gold-text">ALL Home</span> for Christmas!
              </h1>
              <p className="pms-tamil-lead">
                அனைவரையும் கிறிஸ்துமஸ் கொண்டாட்டத்திற்கு அன்புடன் அழைத்து வருவோம்!
              </p>

              <div className="pms-scripture-hero">
                <p>
                  “Go out to the highways and hedges and compel people to come in, that{' '}
                  <span>My house may be filled.</span>”
                </p>
                <cite>— LUKE 14:23</cite>
              </div>

              <div className="pms-finale-pillars">
                <span>🙏 PRAY BOLDLY</span>
                <span>💌 INVITE WARMLY</span>
                <span>🤝 BRING THEM TOGETHER</span>
                <span>👑 CELEBRATE JESUS</span>
              </div>
            </section>
          )}
        </main>

        {/* Subtle Bottom TV Progress & Navigation Controls */}
        <footer className="pms-footer">
          <div className="pms-progress-track" aria-hidden="true">
            <div
              key={`prog-${slideIdx}-${paused ? 'p' : 'r'}`}
              className={`pms-progress-fill${paused ? ' is-paused' : ''}`}
              style={{ animationDuration: `${SLIDE_DURATION_MS}ms` }}
            />
          </div>

          <div className="pms-controls">
            <div className="pms-dots" role="tablist" aria-label="Choose slideshow slide">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === slideIdx}
                  className={`pms-dot${idx === slideIdx ? ' is-active' : ''}`}
                  onClick={() => setSlideIdx(idx)}
                >
                  <span className="pms-dot__num">{idx + 1}</span>
                  <span className="pms-dot__label">{s.label}</span>
                </button>
              ))}
            </div>

            <div className="pms-nav-btns">
              <button
                type="button"
                className="pms-ctrl-btn"
                aria-label="Previous slide"
                onClick={goPrev}
              >
                ‹ Prev
              </button>
              <button
                type="button"
                className="pms-ctrl-btn pms-ctrl-btn--primary"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? '▶ Play' : '⏸ Pause'}
              </button>
              <button
                type="button"
                className="pms-ctrl-btn"
                aria-label="Next slide"
                onClick={goNext}
              >
                Next ›
              </button>
              <button
                type="button"
                className="pms-ctrl-btn"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? '⤢ Exit' : '⛶ Fullscreen'}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
