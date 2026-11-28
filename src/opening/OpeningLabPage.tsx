import { useEffect, useRef, useState } from 'react';
import {
  playChristmasTrainSound,
  playCinematicConfirmationSound,
  playPalaceDoorSound,
  setMusicScene,
} from '../lib/sound.ts';
import { GuestSignupPage } from '../register/GuestSignupPage.tsx';
import {
  TrainTourMapStage,
  type TrainTourCameraMode,
} from './TrainTourMapStage.tsx';

export type OpeningConceptId =
  | '3d-map-train-tour'
  | 'cockpit-drone-train'
  | 'christmas-train'
  | 'star-of-bethlehem'
  | 'royal-gift-box'
  | 'golden-vip-ticket';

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
    id: '3d-map-train-tour',
    number: 1,
    shortTitle: '1. 3D Map Train Tour (New!)',
    badge: 'JOHOR BAHRU 3D RAILWAY TOUR · LIVE EXPRESS',
    headline: 'Catch Your Christmas Train Now',
    subheadline:
      'A live 3D pitched map of Johor Bahru with a red-and-white railway track, numbered 01–04 station pins, 3D towers, and a moving Christmas Gift Train heading to Menara Zurich!',
    ctaLabel: 'Catch Your Christmas Train Now',
    whyItWorks:
      'Inspired by your reference tour map — guests watch the Christmas Gift Train physically travel through 3D Johor Bahru stops (01 → 02 → 03 → 04 Menara Zurich) before boarding!',
  },
  {
    id: 'cockpit-drone-train',
    number: 2,
    shortTitle: '2. 3D Drone & Cockpit Ride',
    badge: 'FIRST-PERSON LOCOMOTIVE CHASE CAM',
    headline: 'Ride the Christmas Train Through 3D Johor Bahru',
    subheadline:
      'The 3D map camera locks onto the moving Christmas Gift Train as a low-angle drone & cockpit ride weaving past 3D buildings straight into the gold Menara Zurich tower.',
    ctaLabel: 'Pull the Golden Whistle & Arrive',
    whyItWorks:
      'Full theme-park ride immersion — the 3D city rotates and glides around the train in real time before diving into Menara Zurich Level 8.',
  },
  {
    id: 'christmas-train',
    number: 3,
    shortTitle: '3. Close-Up Gift Express',
    badge: 'ROYAL CHRISTMAS EXPRESS · NOW BOARDING',
    headline: 'Catch Your Christmas Train Now',
    subheadline:
      'Close-up side-profile steam locomotive pulling three open carriages piled high with glowing Christmas gifts under the full moon.',
    ctaLabel: 'Catch Your Christmas Train Now',
    whyItWorks:
      'Showcases the detailed spinning spoked wheels, piston rods, rising golden steam, and stacked Christmas presents up close.',
  },
  {
    id: 'star-of-bethlehem',
    number: 4,
    shortTitle: '4. Star of Bethlehem',
    badge: 'A LIGHT SHINES IN THE DARKNESS',
    headline: 'Touch the Star to Light Christmas',
    subheadline:
      'An 8-pointed crystal & 24k gold Star of Bethlehem suspended in the midnight sky. One touch ignites a blinding golden-white supernova.',
    ctaLabel: 'Tap to Ignite the Star',
    whyItWorks:
      'Deeply meaningful for “Jesus, the King of Glory” while delivering a dramatic dark-to-blinding-light visual payoff.',
  },
  {
    id: 'royal-gift-box',
    number: 5,
    shortTitle: '5. 3D Royal Gift Box',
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
    number: 6,
    shortTitle: '6. Golden Polar Ticket',
    badge: 'FIRST CLASS · ADMIT ONE',
    headline: 'Punch Your Golden Christmas Ticket',
    subheadline:
      'A floating 3D metallic 24k gold foil VIP ticket with holographic shimmer. Tap to punch your ticket with the royal crown seal.',
    ctaLabel: 'Tap to Punch Your Golden Ticket',
    whyItWorks:
      'Pairs naturally with the Christmas Express theme and gives guests a tangible “VIP admission” feeling in a single tap.',
  },
];

type StagePhase = 'waiting' | 'opening' | 'fading' | 'revealed';

export function OpeningLabPage() {
  const [activeConcept, setActiveConcept] = useState<OpeningConceptId>('3d-map-train-tour');
  const [tourCameraMode, setTourCameraMode] = useState<TrainTourCameraMode>('station-tour');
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
    if (id === '3d-map-train-tour') {
      setTourCameraMode('station-tour');
    } else if (id === 'cockpit-drone-train') {
      setTourCameraMode('drone-chase');
    }
    setPhase('waiting');
  };

  const replayCurrent = () => {
    clearTimers();
    setPhase('waiting');
  };

  const handleTriggerOpening = () => {
    if (phase !== 'waiting') return;
    setPhase('opening');

    if (
      activeConcept === '3d-map-train-tour' ||
      activeConcept === 'cockpit-drone-train' ||
      activeConcept === 'christmas-train' ||
      activeConcept === 'golden-vip-ticket'
    ) {
      playChristmasTrainSound();
    } else {
      playPalaceDoorSound();
      playCinematicConfirmationSound();
    }

    const t1 = window.setTimeout(() => {
      setPhase('fading');
    }, 2350);

    const t2 = window.setTimeout(() => {
      setPhase('revealed');
    }, 2900);

    timersRef.current.push(t1, t2);
  };

  const isMapTourConcept =
    activeConcept === '3d-map-train-tour' || activeConcept === 'cockpit-drone-train';

  return (
    <div className="oplab-page">
      {/* Persistent Top Studio Switcher Bar so you can test all 6 opening concepts & replay */}
      <nav className="oplab-bar" aria-label="Opening Concept Switcher">
        <div className="oplab-bar__head">
          <div className="oplab-bar__title-group">
            <span className="oplab-bar__pill">OPENING LAB · /opening</span>
            <strong className="oplab-bar__title">
              3D Johor Bahru Train Tour &amp; Interactive Opening Concepts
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
            isMapTourConcept ? 'oplab-overlay--map-mode' : ''
          } ${phase === 'opening' ? 'is-opening' : ''} ${
            phase === 'fading' ? 'is-opening is-fading' : ''
          }`}
          onClick={!isMapTourConcept ? handleTriggerOpening : undefined}
          role={!isMapTourConcept ? 'button' : undefined}
          tabIndex={!isMapTourConcept ? 0 : undefined}
          aria-label={!isMapTourConcept ? `${currentMeta.headline} — ${currentMeta.ctaLabel}` : undefined}
          onKeyDown={
            !isMapTourConcept
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTriggerOpening();
                  }
                }
              : undefined
          }
        >
          {/* ==============================================================
              CONCEPTS 1 & 2: FULL-SCREEN 3D MAPLIBRE JOHOR BAHRU TRAIN TOUR
              ============================================================== */}
          {isMapTourConcept ? (
            <TrainTourMapStage
              cameraMode={tourCameraMode}
              onCameraModeChange={setTourCameraMode}
              isBoarding={phase !== 'waiting'}
              onCatchTrain={handleTriggerOpening}
            />
          ) : (
            <>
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
                    CONCEPT 3: CLOSE-UP RUNNING CHRISTMAS GIFT TRAIN
                    ============================================================== */}
                {activeConcept === 'christmas-train' && (
                  <div className="oplab-train-scene" aria-hidden="true">
                    <div className="oplab-train-moon" />
                    <div className="oplab-train-viewport">
                      <div className="oplab-train-consist">
                        <div className="oplab-train-headbeam" />
                        <div className="oplab-train-steam">
                          <span className="oplab-steam-puff oplab-steam-puff--1" />
                          <span className="oplab-steam-puff oplab-steam-puff--2" />
                          <span className="oplab-steam-puff oplab-steam-puff--3" />
                          <span className="oplab-steam-puff oplab-steam-puff--4" />
                        </div>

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

                          {/* CARRIAGE 3 */}
                          <g className="oplab-car oplab-car--3" transform="translate(20, 74)">
                            <rect x="16" y="-26" width="38" height="34" rx="4" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="32" y="-26" width="6" height="34" fill="url(#trainGold)" />
                            <rect x="16" y="-12" width="38" height="6" fill="url(#trainGold)" />
                            <rect x="58" y="-38" width="42" height="46" rx="4" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="76" y="-38" width="6" height="46" fill="url(#trainGold)" />
                            <rect x="58" y="-18" width="42" height="6" fill="url(#trainGold)" />
                            <rect x="104" y="-22" width="34" height="30" rx="4" fill="url(#trainSapphire)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="118" y="-22" width="6" height="30" fill="url(#trainGold)" />
                            <rect x="6" y="4" width="144" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <rect x="14" y="14" width="128" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                            <text x="78" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                              JOY &amp; PEACE
                            </text>
                            <rect x="150" y="38" width="22" height="8" rx="3" fill="url(#trainGold)" />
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

                          {/* CARRIAGE 2 */}
                          <g className="oplab-car oplab-car--2" transform="translate(192, 74)">
                            <rect x="14" y="-32" width="40" height="40" rx="4" fill="url(#trainGold)" stroke="#fffbeb" strokeWidth="1.8" />
                            <rect x="31" y="-32" width="6" height="40" fill="#991b1b" />
                            <rect x="14" y="-15" width="40" height="6" fill="#991b1b" />
                            <rect x="58" y="-42" width="44" height="50" rx="5" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="77" y="-42" width="6" height="50" fill="url(#trainGold)" />
                            <rect x="58" y="-20" width="44" height="6" fill="url(#trainGold)" />
                            <rect x="106" y="-26" width="36" height="34" rx="4" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="121" y="-26" width="6" height="34" fill="url(#trainGold)" />
                            <rect x="6" y="4" width="146" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <rect x="14" y="14" width="130" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                            <text x="79" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                              BLESSINGS
                            </text>
                            <rect x="152" y="38" width="22" height="8" rx="3" fill="url(#trainGold)" />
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

                          {/* CARRIAGE 1 */}
                          <g className="oplab-car oplab-car--1" transform="translate(366, 74)">
                            <rect x="16" y="-28" width="38" height="36" rx="4" fill="url(#trainSapphire)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="32" y="-28" width="6" height="36" fill="url(#trainGold)" />
                            <rect x="58" y="-40" width="46" height="48" rx="5" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="2.2" />
                            <rect x="78" y="-40" width="6" height="48" fill="url(#trainGold)" />
                            <rect x="58" y="-19" width="46" height="6" fill="url(#trainGold)" />
                            <rect x="108" y="-30" width="34" height="38" rx="4" fill="url(#trainEmerald)" stroke="url(#trainGold)" strokeWidth="2" />
                            <rect x="122" y="-30" width="6" height="38" fill="url(#trainGold)" />
                            <rect x="6" y="4" width="146" height="52" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <rect x="14" y="14" width="130" height="32" rx="4" stroke="url(#trainGold)" strokeWidth="1.5" strokeDasharray="6 4" />
                            <text x="79" y="35" textAnchor="middle" fill="#fff7d6" fontSize="11" fontWeight="700" letterSpacing="2">
                              KING OF GLORY
                            </text>
                            <rect x="152" y="38" width="24" height="8" rx="3" fill="url(#trainGold)" />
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

                          {/* LOCOMOTIVE */}
                          <g className="oplab-loco" transform="translate(542, 34)">
                            <rect x="0" y="22" width="88" height="74" rx="6" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <path d="M-8 22 L96 22 L88 12 L0 12 Z" fill="url(#trainGold)" />
                            <rect x="18" y="36" width="52" height="32" rx="6" fill="url(#windowGlow)" stroke="url(#trainGold)" strokeWidth="2.5" />
                            <rect x="88" y="42" width="142" height="54" rx="8" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <rect x="115" y="42" width="7" height="54" fill="url(#trainGold)" />
                            <rect x="155" y="42" width="7" height="54" fill="url(#trainGold)" />
                            <rect x="195" y="42" width="7" height="54" fill="url(#trainGold)" />
                            <path d="M132 42 C132 22, 156 22, 156 42 Z" fill="url(#trainGold)" />
                            <rect x="102" y="26" width="8" height="16" rx="3" fill="url(#trainGold)" />
                            <path d="M196 42 L188 4 L222 4 L214 42 Z" fill="url(#trainCrimson)" stroke="url(#trainGold)" strokeWidth="3" />
                            <rect x="185" y="0" width="40" height="8" rx="4" fill="url(#trainGold)" />
                            <rect x="230" y="48" width="16" height="22" rx="4" fill="url(#trainGold)" />
                            <circle cx="246" cy="59" r="9" fill="#fffbeb" />
                            <path d="M230 96 L268 114 L230 114 Z" fill="url(#trainGold)" stroke="#784f08" strokeWidth="2" />
                            <rect x="-4" y="94" width="242" height="12" rx="4" fill="url(#trainGold)" />
                            <g className="oplab-wheel" transform="translate(46, 114)">
                              <circle r="24" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4.5" />
                              <circle r="7" fill="url(#trainGold)" />
                              <line x1="-20" y1="0" x2="20" y2="0" stroke="url(#trainGold)" strokeWidth="2.5" />
                              <line x1="0" y1="-20" x2="0" y2="20" stroke="url(#trainGold)" strokeWidth="2.5" />
                            </g>
                            <g className="oplab-wheel" transform="translate(116, 114)">
                              <circle r="24" fill="#2a0808" stroke="url(#trainGold)" strokeWidth="4.5" />
                              <circle r="7" fill="url(#trainGold)" />
                              <line x1="-20" y1="0" x2="20" y2="0" stroke="url(#trainGold)" strokeWidth="2.5" />
                              <line x1="0" y1="-20" x2="0" y2="20" stroke="url(#trainGold)" strokeWidth="2.5" />
                            </g>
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

                    <div className="oplab-railway">
                      <div className="oplab-railway__rail" />
                      <div className="oplab-railway__ties" />
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    CONCEPT 4: STAR OF BETHLEHEM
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
                    CONCEPT 5: 3D ROYAL GIFT BOX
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
                    CONCEPT 6: GOLDEN POLAR VIP TICKET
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
            </>
          )}

          {/* Pure Clean White Flash Layer Behind/Around the Stage */}
          <div className="oplab-white-flash" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
