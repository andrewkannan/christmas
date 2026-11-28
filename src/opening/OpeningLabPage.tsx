import { useEffect, useRef, useState } from 'react';
import {
  playChristmasTrainSound,
  playCinematicConfirmationSound,
  playPalaceDoorSound,
  setMusicScene,
} from '../lib/sound.ts';
import { GuestSignupPage } from '../register/GuestSignupPage.tsx';

export type OpeningConceptId =
  | 'christmas-train'
  | 'star-of-bethlehem'
  | 'royal-gift-box'
  | 'golden-vip-ticket'
  | 'enchanted-snowglobe'
  | 'cathedral-bell';

export interface OpeningConceptMeta {
  id: OpeningConceptId;
  number: number;
  shortTitle: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  badge: string;
  whyItWorks: string;
}

export const OPENING_CONCEPTS: readonly OpeningConceptMeta[] = [
  {
    id: 'christmas-train',
    number: 1,
    shortTitle: '1. Christmas Gift Train',
    badge: 'ROYAL CHRISTMAS EXPRESS · NOW BOARDING',
    headline: 'Catch Your Christmas Train Now',
    subheadline:
      'A running steam locomotive pulling three carriages piled high with glowing Christmas gifts. Tap the train or golden ticket before it departs!',
    ctaLabel: 'Catch Your Christmas Train Now',
    whyItWorks:
      'Continuous motion + urgency (“Catch your train now!”) + visible gifts in the carriages creates immediate curiosity and playful excitement.',
  },
  {
    id: 'star-of-bethlehem',
    number: 2,
    shortTitle: '2. Star of Bethlehem',
    badge: 'A LIGHT SHINES IN THE DARKNESS',
    headline: 'Touch the Star to Light Christmas',
    subheadline:
      'An 8-pointed crystal & 24k gold Star of Bethlehem suspended in the midnight sky. One touch ignites a blinding golden-white supernova.',
    ctaLabel: 'Tap to Ignite the Star',
    whyItWorks:
      'Deeply meaningful for a church Christmas Celebration (“Jesus, the King of Glory”) while delivering a dramatic dark-to-blinding-light visual payoff.',
  },
  {
    id: 'royal-gift-box',
    number: 3,
    shortTitle: '3. 3D Royal Gift Box',
    badge: 'A SPECIAL GIFT FOR YOU',
    headline: 'A Christmas Gift Is Waiting For You',
    subheadline:
      'A luxurious 3D crimson velvet gift box tied with a breathing 24k gold satin bow. Tap the bow to untie the ribbon and pop open the lid.',
    ctaLabel: 'Tap the Gold Bow to Unwrap',
    whyItWorks:
      'Everyone loves unwrapping a present — hiding the invitation inside a physical 3D gift box makes tapping irresistible.',
  },
  {
    id: 'golden-vip-ticket',
    number: 4,
    shortTitle: '4. Golden Polar Ticket',
    badge: 'FIRST CLASS · ADMIT ONE',
    headline: 'Punch Your Golden Christmas Ticket',
    subheadline:
      'A floating 3D metallic 24k gold foil VIP ticket with holographic shimmer. Tap to punch your ticket with the royal crown seal.',
    ctaLabel: 'Tap to Punch Your Golden Ticket',
    whyItWorks:
      'Pairs naturally with the Christmas Express theme and gives guests a tangible “VIP admission” feeling in a single tap.',
  },
  {
    id: 'enchanted-snowglobe',
    number: 5,
    shortTitle: '5. Enchanted Snow Globe',
    badge: 'STEP INSIDE THE WONDER',
    headline: 'Tap the Snow Globe to Enter',
    subheadline:
      'A crystal glass dome swirling with golden snowflakes around a glowing miniature sanctuary. Tap to swirl the snow and zoom inside.',
    ctaLabel: 'Tap the Snow Globe to Enter',
    whyItWorks:
      'Nostalgic, magical, and cinematic — zooming straight through the swirling glass dome into the glowing hall feels like a movie transition.',
  },
  {
    id: 'cathedral-bell',
    number: 6,
    shortTitle: '6. Royal Cathedral Bell',
    badge: 'HEAR THE KING OF GLORY',
    headline: 'Ring In the Christmas Celebration',
    subheadline:
      'An ornate cast-gold cathedral bell hung from pine garland and warm fairy lights. Tap to swing the bell and unleash golden soundwave rings.',
    ctaLabel: 'Tap to Ring the Christmas Bell',
    whyItWorks:
      'Combines visual shockwave rings with our cathedral acoustic reverb sound engine for an unforgettable sensory moment.',
  },
];

type StagePhase = 'waiting' | 'opening' | 'fading' | 'revealed';

export function OpeningLabPage() {
  const [activeConcept, setActiveConcept] = useState<OpeningConceptId>('christmas-train');
  const [phase, setPhase] = useState<StagePhase>('waiting');
  const timersRef = useRef<number[]>([]);

  const currentMeta =
    OPENING_CONCEPTS.find((c) => c.id === activeConcept) ?? OPENING_CONCEPTS[0];

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    setMusicScene('none');
    return () => clearTimers();
  }, []);

  const selectConcept = (id: OpeningConceptId) => {
    clearTimers();
    setActiveConcept(id);
    setPhase('waiting');
  };

  const replayCurrent = () => {
    clearTimers();
    setPhase('waiting');
  };

  const handleTriggerOpening = () => {
    if (phase !== 'waiting') return;
    setPhase('opening');

    if (activeConcept === 'christmas-train' || activeConcept === 'golden-vip-ticket') {
      playChristmasTrainSound();
    } else if (activeConcept === 'cathedral-bell') {
      playPalaceDoorSound();
      playCinematicConfirmationSound();
    } else {
      playPalaceDoorSound();
    }

    const t1 = window.setTimeout(() => {
      setPhase('fading');
    }, 2350);

    const t2 = window.setTimeout(() => {
      setPhase('revealed');
    }, 2900);

    timersRef.current.push(t1, t2);
  };

  return (
    <div className="oplab-page">
      {/* Persistent Top Studio Switcher Bar so you can test all 6 opening concepts & replay */}
      <nav className="oplab-bar" aria-label="Opening Concept Switcher">
        <div className="oplab-bar__head">
          <div className="oplab-bar__title-group">
            <span className="oplab-bar__pill">OPENING LAB · /opening</span>
            <strong className="oplab-bar__title">
              Test &amp; Compare 6 Interactive Page Opening Ideas
            </strong>
          </div>
          <div className="oplab-bar__actions">
            <button
              type="button"
              className="oplab-bar__replay-btn"
              onClick={replayCurrent}
            >
              ↻ Replay Current Opening
            </button>
            <a href="/register" className="oplab-bar__link">
              View Live /register →
            </a>
          </div>
        </div>

        <div className="oplab-tabs" role="tablist" aria-label="Choose an opening concept">
          {OPENING_CONCEPTS.map((concept) => {
            const isSelected = concept.id === activeConcept;
            return (
              <button
                key={concept.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`oplab-tab ${isSelected ? 'oplab-tab--active' : ''}`}
                onClick={() => selectConcept(concept.id)}
              >
                <span className="oplab-tab__label">{concept.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live Preview of the Invitation Page Underneath (Revealed when the opening finishes) */}
      <div className="oplab-underlay">
        {phase === 'revealed' && (
          <div className="oplab-revealed-banner">
            <div className="oplab-revealed-banner__inner">
              <div>
                <span className="oplab-revealed-banner__tag">
                  OPENING COMPLETE · {currentMeta.shortTitle.toUpperCase()}
                </span>
                <p className="oplab-revealed-banner__note">
                  <strong>Why this works:</strong> {currentMeta.whyItWorks}
                </p>
              </div>
              <div className="oplab-revealed-banner__btns">
                <button
                  type="button"
                  className="oplab-bar__replay-btn"
                  onClick={replayCurrent}
                >
                  ↻ Replay “{currentMeta.shortTitle}”
                </button>
              </div>
            </div>
          </div>
        )}
        <GuestSignupPage skipOpeningOverlay />
      </div>

      {/* Full-Screen Interactive Opening Stage Overlay */}
      {phase !== 'revealed' && (
        <div
          className={`oplab-overlay oplab-overlay--${activeConcept} ${
            phase === 'opening' ? 'is-opening' : ''
          } ${phase === 'fading' ? 'is-opening is-fading' : ''}`}
          onClick={handleTriggerOpening}
          role="button"
          tabIndex={0}
          aria-label={`${currentMeta.headline} — ${currentMeta.ctaLabel}`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTriggerOpening();
            }
          }}
        >
          {/* Ambient Snow & Starlight Particles */}
          <div className="oplab-stars" aria-hidden="true">
            {Array.from({ length: 24 }).map((_, i) => (
              <span
                key={i}
                className="oplab-star"
                style={{
                  left: `${(i * 37) % 100}%`,
                  top: `${(i * 23) % 72}%`,
                  animationDelay: `${(i % 7) * 0.4}s`,
                }}
              />
            ))}
          </div>

          <div className="oplab-stage">
            <span className="oplab-stage__badge">{currentMeta.badge}</span>
            <h1 className="oplab-stage__headline">{currentMeta.headline}</h1>
            <p className="oplab-stage__sub">{currentMeta.subheadline}</p>

            {/* ==============================================================
                CONCEPT 1: RUNNING CHRISTMAS GIFT TRAIN ("Catch Your Christmas Train Now")
                ============================================================== */}
            {activeConcept === 'christmas-train' && (
              <div className="oplab-train-scene" aria-hidden="true">
                {/* Glowing Full Moon & Distant Skyline */}
                <div className="oplab-train-moon" />

                {/* Running Train Assembly on the Viaduct Track */}
                <div className="oplab-train-viewport">
                  <div className="oplab-train-consist">
                    {/* Volumetric Golden Headlamp Beam */}
                    <div className="oplab-train-headbeam" />

                    {/* Rising Golden Steam Puffs */}
                    <div className="oplab-train-steam">
                      <span className="oplab-steam-puff oplab-steam-puff--1" />
                      <span className="oplab-steam-puff oplab-steam-puff--2" />
                      <span className="oplab-steam-puff oplab-steam-puff--3" />
                      <span className="oplab-steam-puff oplab-steam-puff--4" />
                    </div>

                    {/* Detailed SVG Royal Christmas Locomotive + 3 Gift Carriages */}
                    <svg
                      className="oplab-train-svg"
                      viewBox="0 0 880 230"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <defs>
                        <linearGradient id="trainCrimson" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#b91c1c" />
                          <stop offset="55%" stopColor="#7f1d1d" />
                          <stop offset="100%" stopColor="#450a0a" />
                        </linearGradient>
                        <linearGradient id="trainGold" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#fff7d6" />
                          <stop offset="35%" stopColor="#f5d27b" />
                          <stop offset="70%" stopColor="#c9962c" />
                          <stop offset="100%" stopColor="#784f08" />
                        </linearGradient>
                        <linearGradient id="trainEmerald" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" />
                          <stop offset="100%" stopColor="#065f46" />
                        </linearGradient>
                        <linearGradient id="trainSapphire" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3b82f6" />
                          <stop offset="100%" stopColor="#1e3a8a" />
                        </linearGradient>
                        <linearGradient id="windowGlow" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fffbeb" />
                          <stop offset="100%" stopColor="#f59e0b" />
                        </linearGradient>
                      </defs>

                      {/* --- CARRIAGE 3 (REAR GIFT CAR) --- */}
                      <g className="oplab-car oplab-car--3" transform="translate(20, 74)">
                        {/* Stacked Gifts in Carriage 3 */}
                        {/* Emerald Gift */}
                        <rect x="16" y="-26" width="38" height="34" rx="4" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="32" y="-26" width="6" height="34" fill="url(#trainGold)" />
                        <rect x="16" y="-12" width="38" height="6" fill="url(#trainGold)" />
                        <path d="M35 -26 C26 -36, 22 -28, 35 -26 C48 -28, 44 -36, 35 -26 Z" fill="url(#trainGold)" />

                        {/* Tall Crimson Gift */}
                        <rect x="58" y="-38" width="42" height="46" rx="4" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="76" y="-38" width="6" height="46" fill="url(#trainGold)" />
                        <rect x="58" y="-18" width="42" height="6" fill="url(#trainGold)" />
                        <path d="M79 -38 C68 -50, 62 -40, 79 -38 C96 -40, 90 -50, 79 -38 Z" fill="url(#trainGold)" />

                        {/* Sapphire Gift */}
                        <rect x="104" y="-22" width="34" height="30" rx="4" fill="url(#trainSapphire)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="118" y="-22" width="6" height="30" fill="url(#trainGold)" />
                        <rect x="104" y="-10" width="34" height="5" fill="url(#trainGold)" />

                        {/* Carriage Body */}
                        <rect x="6" y="4" width="144" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        <rect x="14" y="14" width="128" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                        <text x="78" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                          JOY &amp; PEACE
                        </text>
                        {/* Coupler to Car 2 */}
                        <rect x="150" y="38" width="22" height="8" rx="3" fill="url(#trainGold)" />
                        {/* Wheels */}
                        <g className="oplab-wheel" transform="translate(38, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        <g className="oplab-wheel" transform="translate(118, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                      </g>

                      {/* --- CARRIAGE 2 (MIDDLE ROYAL GIFT CAR) --- */}
                      <g className="oplab-car oplab-car--2" transform="translate(192, 74)">
                        {/* Stacked Gifts in Carriage 2 */}
                        {/* Gold Foil Gift */}
                        <rect x="14" y="-32" width="40" height="40" rx="4" fill="url(#trainGold)" stroke="#fffbeb" strokeWidth="1.8" />
                        <rect x="31" y="-32" width="6" height="40" fill="#991b1b" />
                        <rect x="14" y="-15" width="40" height="6" fill="#991b1b" />
                        <path d="M34 -32 C23 -44, 18 -34, 34 -32 C50 -34, 45 -44, 34 -32 Z" fill="#dc2626" />

                        {/* Emerald Tall Gift */}
                        <rect x="58" y="-42" width="44" height="50" rx="5" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="77" y="-42" width="6" height="50" fill="url(#trainGold)" />
                        <rect x="58" y="-20" width="44" height="6" fill="url(#trainGold)" />
                        <path d="M80 -42 C68 -55, 62 -44, 80 -42 C98 -44, 92 -55, 80 -42 Z" fill="url(#trainGold)" />

                        {/* Crimson Gift */}
                        <rect x="106" y="-26" width="36" height="34" rx="4" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="121" y="-26" width="6" height="34" fill="url(#trainGold)" />
                        <rect x="106" y="-12" width="36" height="5" fill="url(#trainGold)" />

                        {/* Carriage Body */}
                        <rect x="6" y="4" width="146" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        <rect x="14" y="14" width="130" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                        <text x="79" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                          BLESSINGS
                        </text>
                        {/* Coupler to Car 1 */}
                        <rect x="152" y="38" width="22" height="8" rx="3" fill="url(#trainGold)" />
                        {/* Wheels */}
                        <g className="oplab-wheel" transform="translate(38, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        <g className="oplab-wheel" transform="translate(120, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                      </g>

                      {/* --- CARRIAGE 1 (FRONT VIP GIFT & CROWN CAR) --- */}
                      <g className="oplab-car oplab-car--1" transform="translate(366, 74)">
                        {/* Stacked Gifts in Carriage 1 */}
                        <rect x="16" y="-28" width="38" height="36" rx="4" fill="url(#trainSapphire)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="32" y="-28" width="6" height="36" fill="url(#trainGold)" />
                        <rect x="16" y="-13" width="38" height="5" fill="url(#trainGold)" />

                        <rect x="58" y="-40" width="46" height="48" rx="5" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2.2" />
                        <rect x="78" y="-40" width="6" height="48" fill="url(#trainGold)" />
                        <rect x="58" y="-19" width="46" height="6" fill="url(#trainGold)" />
                        <path d="M81 -40 C68 -54, 62 -42, 81 -40 C100 -42, 94 -54, 81 -40 Z" fill="url(#trainGold)" />

                        <rect x="108" y="-30" width="34" height="38" rx="4" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                        <rect x="122" y="-30" width="6" height="38" fill="url(#trainGold)" />
                        <rect x="108" y="-14" width="34" height="5" fill="url(#trainGold)" />

                        {/* Carriage Body */}
                        <rect x="6" y="4" width="146" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        <rect x="14" y="14" width="130" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                        <text x="79" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                          KING OF GLORY
                        </text>
                        {/* Coupler to Locomotive */}
                        <rect x="152" y="38" width="24" height="8" rx="3" fill="url(#trainGold)" />
                        {/* Wheels */}
                        <g className="oplab-wheel" transform="translate(38, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        <g className="oplab-wheel" transform="translate(120, 66)">
                          <circle r="18" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-14" x2="0" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                      </g>

                      {/* --- ROYAL STEAM LOCOMOTIVE (FRONT RIGHT) --- */}
                      <g className="oplab-loco" transform="translate(542, 34)">
                        {/* Cabin */}
                        <rect x="0" y="22" width="88" height="74" rx="6" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        {/* Cabin Roof */}
                        <path d="M-8 22 L96 22 L88 12 L0 12 Z" fill="url(#trainGold)" />
                        {/* Glowing Warm Cabin Window */}
                        <rect x="18" y="36" width="52" height="32" rx="6" fill="url(#windowGlow)" stroke="url(#trainGold)" strokeWidth="2.5" />

                        {/* Boiler Cylinder */}
                        <rect x="88" y="42" width="142" height="54" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        {/* 24k Gold Boiler Bands */}
                        <rect x="115" y="42" width="7" height="54" fill="url(#trainGold)" />
                        <rect x="155" y="42" width="7" height="54" fill="url(#trainGold)" />
                        <rect x="195" y="42" width="7" height="54" fill="url(#trainGold)" />

                        {/* Steam Dome & Whistle */}
                        <path d="M132 42 C132 22, 156 22, 156 42 Z" fill="url(#trainGold)" />
                        <rect x="102" y="26" width="8" height="16" rx="3" fill="url(#trainGold)" />

                        {/* Smokestack / Chimney */}
                        <path d="M196 42 L188 4 L222 4 L214 42 Z" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                        <rect x="185" y="0" width="40" height="8" rx="4" fill="url(#trainGold)" />

                        {/* Front Headlamp */}
                        <rect x="230" y="48" width="16" height="22" rx="4" fill="url(#trainGold)" />
                        <circle cx="246" cy="59" r="9" fill="#fffbeb" />

                        {/* Golden Cowcatcher (Pilot) */}
                        <path d="M230 96 L268 114 L230 114 Z" fill="url(#trainGold)" stroke="#784f08" strokeWidth="2" />

                        {/* Base Frame */}
                        <rect x="-4" y="94" width="242" height="12" rx="4" fill="url(#trainGold)" />

                        {/* Big Driving Wheels */}
                        <g className="oplab-wheel" transform="translate(46, 114)">
                          <circle r="24" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4.5" />
                          <circle r="7" fill="url(#trainGold)" />
                          <line x1="-20" y1="0" x2="20" y2="0" stroke="url(#trainGold)" strokeWidth="2.5" />
                          <line x1="0" y1="-20" x2="0" y2="20" stroke="url(#trainGold)" strokeWidth="2.5" />
                          <line x1="-14" y1="-14" x2="14" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="-14" y1="14" x2="14" y2="-14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        <g className="oplab-wheel" transform="translate(116, 114)">
                          <circle r="24" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4.5" />
                          <circle r="7" fill="url(#trainGold)" />
                          <line x1="-20" y1="0" x2="20" y2="0" stroke="url(#trainGold)" strokeWidth="2.5" />
                          <line x1="0" y1="-20" x2="0" y2="20" stroke="url(#trainGold)" strokeWidth="2.5" />
                          <line x1="-14" y1="-14" x2="14" y2="14" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="-14" y1="14" x2="14" y2="-14" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        {/* Front Pilot Wheels */}
                        <g className="oplab-wheel" transform="translate(178, 120)">
                          <circle r="17" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="3.5" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-13" y1="0" x2="13" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-13" x2="0" y2="13" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        <g className="oplab-wheel" transform="translate(218, 120)">
                          <circle r="17" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="3.5" />
                          <circle r="5" fill="url(#trainGold)" />
                          <line x1="-13" y1="0" x2="13" y2="0" stroke="url(#trainGold)" strokeWidth="2" />
                          <line x1="0" y1="-13" x2="0" y2="13" stroke="url(#trainGold)" strokeWidth="2" />
                        </g>
                        {/* Animated Connecting Rod */}
                        <rect
                          className="oplab-piston-rod"
                          x="42"
                          y="111"
                          width="84"
                          height="6"
                          rx="3"
                          fill="#fff7d6"
                          stroke="#784f08"
                          strokeWidth="1.5"
                        />
                      </g>
                    </svg>
                  </div>
                </div>

                {/* Illuminated Golden Railway Track & Tie Sleepers */}
                <div className="oplab-railway">
                  <div className="oplab-railway__rail" />
                  <div className="oplab-railway__ties" />
                </div>
              </div>
            )}

            {/* ==============================================================
                CONCEPT 2: STAR OF BETHLEHEM ("Touch the Star to Light Christmas")
                ============================================================== */}
            {activeConcept === 'star-of-bethlehem' && (
              <div className="oplab-star-scene" aria-hidden="true">
                <div className="oplab-bethlehem-star">
                  <div className="oplab-bethlehem-star__halo" />
                  <div className="oplab-bethlehem-star__ray oplab-bethlehem-star__ray--v" />
                  <div className="oplab-bethlehem-star__ray oplab-bethlehem-star__ray--h" />
                  <div className="oplab-bethlehem-star__ray oplab-bethlehem-star__ray--d1" />
                  <div className="oplab-bethlehem-star__ray oplab-bethlehem-star__ray--d2" />
                  <div className="oplab-bethlehem-star__core">✦</div>
                </div>
              </div>
            )}

            {/* ==============================================================
                CONCEPT 3: 3D ROYAL GIFT BOX ("Tap the Gold Bow to Unwrap")
                ============================================================== */}
            {activeConcept === 'royal-gift-box' && (
              <div className="oplab-gift-scene" aria-hidden="true">
                <div className="oplab-gift-box">
                  <div className="oplab-gift-box__beam" />
                  <div className="oplab-gift-box__lid">
                    <div className="oplab-gift-box__bow">
                      <span className="oplab-gift-box__loop oplab-gift-box__loop--l" />
                      <span className="oplab-gift-box__loop oplab-gift-box__loop--r" />
                      <span className="oplab-gift-box__knot" />
                    </div>
                  </div>
                  <div className="oplab-gift-box__body">
                    <div className="oplab-gift-box__ribbon-v" />
                    <div className="oplab-gift-box__ribbon-h" />
                    <span className="oplab-gift-box__crest">👑</span>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                CONCEPT 4: GOLDEN POLAR VIP TICKET ("Punch Your Golden Ticket")
                ============================================================== */}
            {activeConcept === 'golden-vip-ticket' && (
              <div className="oplab-ticket-scene" aria-hidden="true">
                <div className="oplab-gold-ticket">
                  <div className="oplab-gold-ticket__sheen" />
                  <div className="oplab-gold-ticket__border">
                    <div className="oplab-gold-ticket__left">
                      <span className="oplab-gold-ticket__eyebrow">CCCJB BILINGUAL · ROYAL EXPRESS</span>
                      <strong className="oplab-gold-ticket__title">CHRISTMAS CELEBRATION</strong>
                      <span className="oplab-gold-ticket__meta">ADMIT ONE · VIP GOLDEN PASS</span>
                    </div>
                    <div className="oplab-gold-ticket__punch-zone">
                      <div className="oplab-gold-ticket__punch-hole">
                        <span>VIP</span>
                      </div>
                      <span className="oplab-gold-ticket__tap-hint">PUNCH HERE</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                CONCEPT 5: ENCHANTED SNOW GLOBE ("Tap the Snow Globe to Enter")
                ============================================================== */}
            {activeConcept === 'enchanted-snowglobe' && (
              <div className="oplab-globe-scene" aria-hidden="true">
                <div className="oplab-globe">
                  <div className="oplab-globe__dome">
                    <div className="oplab-globe__glare" />
                    <div className="oplab-globe__flakes">
                      {Array.from({ length: 18 }).map((_, i) => (
                        <span
                          key={i}
                          className="oplab-globe__flake"
                          style={{
                            left: `${12 + ((i * 29) % 76)}%`,
                            top: `${14 + ((i * 19) % 68)}%`,
                            animationDelay: `${(i % 5) * 0.25}s`,
                          }}
                        />
                      ))}
                    </div>
                    <div className="oplab-globe__sanctuary">
                      <div className="oplab-globe__spire">✦</div>
                      <div className="oplab-globe__hall">
                        <div className="oplab-globe__door-glow" />
                      </div>
                    </div>
                  </div>
                  <div className="oplab-globe__base">
                    <span>KING OF GLORY</span>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                CONCEPT 6: ROYAL CATHEDRAL BELL ("Ring In the Christmas Celebration")
                ============================================================== */}
            {activeConcept === 'cathedral-bell' && (
              <div className="oplab-bell-scene" aria-hidden="true">
                <div className="oplab-bell-stage">
                  <div className="oplab-bell-ring oplab-bell-ring--1" />
                  <div className="oplab-bell-ring oplab-bell-ring--2" />
                  <div className="oplab-bell-ring oplab-bell-ring--3" />
                  <div className="oplab-bell">
                    <div className="oplab-bell__crown" />
                    <div className="oplab-bell__dome">
                      <span className="oplab-bell__inscript">👑</span>
                    </div>
                    <div className="oplab-bell__clapper" />
                  </div>
                </div>
              </div>
            )}

            {/* Glowing Interactive Call-to-Action Button */}
            <div className="oplab-stage__cta-wrap">
              <span className="oplab-stage__cta">
                <span className="oplab-stage__cta-sparkle" aria-hidden="true">
                  ✦
                </span>
                <span>{currentMeta.ctaLabel}</span>
                <span className="oplab-stage__cta-sparkle" aria-hidden="true">
                  ✦
                </span>
              </span>
            </div>
          </div>

          {/* Pure Clean White Flash Layer Behind/Around the Stage */}
          <div className="oplab-white-flash" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
