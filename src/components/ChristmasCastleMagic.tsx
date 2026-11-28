import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { playPalaceDoorSound, triggerHaptic } from '../lib/sound.ts';

interface ChristmasCastleMagicProps {
  /** 'arcade' for the main page (/), 'register' for the invitation sign-up page (/register). */
  variant?: 'arcade' | 'register';
}

type DoorPhase = 'closed' | 'opening' | 'white-fade' | 'opened';

function DoorCornerFiligree({ className }: { className: string }) {
  return (
    <svg
      className={`royal-door__filigree ${className}`}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 60 C4 30 12 14 34 6" />
        <path d="M4 60 C30 60 48 52 58 30" />
        <path d="M14 46 c-6 -6 -2 -16 7 -14 c6 1 6 9 1 10 c-3 1 -5 -2 -3 -4" />
        <path d="M24 38 c4 -10 16 -12 20 -4" />
      </g>
      <circle cx="4" cy="60" r="2.8" fill="currentColor" />
    </svg>
  );
}

/**
 * Renders the entrance reveal:
 * - For `variant="arcade"` (/): Clean, wordless Full-Screen 3D Royal Palace Double Doors with
 *   continuously shining 24k Gold Door Knobs that swing open in 3D perspective into pure clean white.
 * - For `variant="register"` (/register): A mysterious, zero-spoiler 3D Royal Velvet & Gold-Foiled
 *   Sealed Envelope tied with 24k Gold Satin Ribbons and a glowing Wax Seal, with warm light leaking
 *   from inside the seams. When clicked:
 *     1. The gold satin ribbons untie and the wax seal breaks in a starburst.
 *     2. The 3D top envelope flap hinges open (`rotateX(180deg)`).
 *     3. A glowing golden-white card rises out of the envelope pocket and shines pure clean white (#ffffff).
 *     4. The clean white light smoothly fades out to reveal the `/register` invitation details for the first time.
 */
export function ChristmasCastleMagic({ variant = 'arcade' }: ChristmasCastleMagicProps) {
  const [phase, setPhase] = useState<DoorPhase>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'opened';
    }
    return 'closed';
  });

  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const phaseRef = useRef<DoorPhase>(phase);
  phaseRef.current = phase;

  const handleOpen = useCallback(() => {
    if (phaseRef.current !== 'closed') return;
    setPhase('opening');
    playPalaceDoorSound();
    triggerHaptic([20, 60, 35]);
  }, []);

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'closed') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 12).toFixed(2)),
      ry: Number((nx * 14).toFixed(2)),
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0 });
  }, []);

  const openingDurationMs = variant === 'register' ? 1580 : 2050;

  useEffect(() => {
    if (phase === 'opening') {
      const t = window.setTimeout(() => {
        setPhase('white-fade');
      }, openingDurationMs);
      return () => window.clearTimeout(t);
    }
    if (phase === 'white-fade') {
      const t = window.setTimeout(() => {
        setPhase('opened');
      }, 550);
      return () => window.clearTimeout(t);
    }
  }, [phase, openingDurationMs]);

  // Allow Enter / Space / Escape keyboard users to open
  useEffect(() => {
    if (phase !== 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        handleOpen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleOpen]);

  if (phase === 'opened') {
    return null;
  }

  /* ==========================================================================
     /register: Mysterious 3D Royal Wax-Sealed & Ribbon-Tied Envelope (Zero Spoilers)
     ========================================================================== */
  if (variant === 'register') {
    return (
      <div
        className={`royal-envelope-overlay royal-envelope-overlay--${phase} no-print`}
        role="button"
        tabIndex={0}
        aria-label="You have a special invitation — Tap the gold seal to open"
        onClick={handleOpen}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Pure Clean White (#ffffff) Light Bloom that fills the screen as the inner card rises */}
        <div className="royal-envelope-overlay__white-shine" aria-hidden="true" />

        {/* Ambient Floating Starlight Orbs & God-Rays behind the Envelope */}
        <div className="royal-envelope-overlay__rays" aria-hidden="true" />
        <div className="royal-envelope-overlay__stars" aria-hidden="true">
          <span className="env-star env-star--1" />
          <span className="env-star env-star--2" />
          <span className="env-star env-star--3" />
          <span className="env-star env-star--4" />
          <span className="env-star env-star--5" />
          <span className="env-star env-star--6" />
        </div>

        <div className="royal-envelope-stage" aria-hidden="true">
          {/* Top Intrigue Headline — Zero Event Spoilers! */}
          <div className="royal-envelope-header">
            <span className="royal-envelope-header__badge">✨ Personal Delivery For You</span>
            <h2 className="royal-envelope-header__title">You have a special invitation</h2>
          </div>

          {/* 3D Interactive Royal Velvet & 24k Gold Sealed Envelope */}
          <div
            className="royal-envelope-3d"
            style={
              phase === 'closed'
                ? {
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                  }
                : undefined
            }
          >
            {/* Warm Golden Sanctuary Light Leaking from Inside the Envelope */}
            <div className="royal-envelope__inner-aura" />

            {/* Back Pocket of the Envelope */}
            <div className="royal-envelope__back" />

            {/* The Glowing Golden-White Invitation Card Tucked Inside (Rises Out on Click!) */}
            <div className="royal-envelope__rising-card">
              <div className="royal-envelope__rising-card-inner">
                <div className="royal-envelope__rising-burst" />
                <img
                  src="/favicon.svg"
                  alt=""
                  width="54"
                  height="54"
                  className="royal-envelope__rising-crest"
                />
                <span className="royal-envelope__rising-label">Christmas Eve Invitation</span>
              </div>
            </div>

            {/* Front Left, Right & Bottom Folded Envelope Flaps (Pocket Front) */}
            <div className="royal-envelope__pocket">
              <DoorCornerFiligree className="royal-door__filigree--bl" />
              <DoorCornerFiligree className="royal-door__filigree--br" />
              <div className="rg-foil-sheen" />

              {/* Crossed 24k Gold Satin Ribbons (Untie & Retract on Click!) */}
              <div className="royal-envelope__ribbon-h" />
              <div className="royal-envelope__ribbon-v" />
            </div>

            {/* 3D Top Triangular Envelope Flap (Hinges Open 180deg on Click!) */}
            <div className="royal-envelope__top-flap">
              <div className="royal-envelope__top-flap-face">
                <DoorCornerFiligree className="royal-door__filigree--tl" />
                <DoorCornerFiligree className="royal-door__filigree--tr" />
              </div>
            </div>

            {/* Center 3D 24k Gold Wax Seal & Rotating Starlight Ring */}
            <div className="royal-envelope__seal-hub">
              <div className="royal-door__knob-halo" />
              <div className="royal-envelope__orbit-ring" />
              <div className="royal-envelope__wax-seal">
                <div className="royal-envelope__wax-inner">
                  <img src="/favicon.svg" alt="" width="58" height="58" />
                  <span className="royal-door__knob-glint" />
                </div>
                <svg className="royal-door__knob-spark" viewBox="0 0 32 32">
                  <path
                    d="M16 1 L18.2 12.2 L29.5 14.5 L18.2 16.8 L16 28 L13.8 16.8 L2.5 14.5 L13.8 12.2 Z"
                    fill="#ffffff"
                  />
                </svg>
                <svg className="royal-door__knob-spark royal-door__knob-spark--delayed" viewBox="0 0 32 32">
                  <path
                    d="M16 1 L18.2 12.2 L29.5 14.5 L18.2 16.8 L16 28 L13.8 16.8 L2.5 14.5 L13.8 12.2 Z"
                    fill="#ffffff"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Pulsing Call-to-Action Below the Envelope */}
          <div className="royal-envelope-footer">
            <span className="royal-envelope-footer__cta">
              <span className="royal-envelope-footer__pulse-dot" />
              <span>Tap the Gold Seal to Open</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  /* ==========================================================================
     / (Main Arcade): Clean, Wordless Full-Screen 3D Royal Palace Double Doors
     ========================================================================== */
  return (
    <div
      className={`royal-door-overlay royal-door-overlay--${phase} no-print`}
      role="button"
      tabIndex={0}
      aria-label="Open palace doors"
      onClick={handleOpen}
    >
      {/* Pure Clean White (#ffffff) Light Behind the Doors (z-index: 1, NEVER in front of the doors) */}
      <div className="royal-door-overlay__white-shine" aria-hidden="true" />

      {/* Outer Palace Doorway Frame & 3D Perspective Stage */}
      <div className="royal-door-frame" aria-hidden="true">
        <div className="royal-door-stage">
          {/* ==================== LEFT FULL-HEIGHT PALACE DOOR ==================== */}
          <div className="royal-door royal-door--left">
            <div className="royal-door__thickness royal-door__thickness--left" />
            <div className="royal-door__depth-shade" />

            <span className="royal-door__hinge royal-door__hinge--top" />
            <span className="royal-door__hinge royal-door__hinge--mid" />
            <span className="royal-door__hinge royal-door__hinge--bot" />

            <div className="royal-door__inner-frame">
              <div className="royal-door__panel royal-door__panel--upper">
                <DoorCornerFiligree className="royal-door__filigree--tl" />
                <DoorCornerFiligree className="royal-door__filigree--tr" />
                <DoorCornerFiligree className="royal-door__filigree--bl" />
                <DoorCornerFiligree className="royal-door__filigree--br" />
                <div className="royal-door__medallion-ring" />
              </div>

              <div className="royal-door__rail" />

              <div className="royal-door__panel royal-door__panel--lower">
                <DoorCornerFiligree className="royal-door__filigree--tl" />
                <DoorCornerFiligree className="royal-door__filigree--tr" />
                <DoorCornerFiligree className="royal-door__filigree--bl" />
                <DoorCornerFiligree className="royal-door__filigree--br" />
              </div>
            </div>

            {/* Left Shining 24k Gold Door Knob & Backplate */}
            <div className="royal-door__knob-assembly royal-door__knob-assembly--left">
              <div className="royal-door__knob-halo" />
              <div className="royal-door__backplate">
                <span className="royal-door__screw royal-door__screw--top" />
                <div className="royal-door__knob">
                  <div className="royal-door__knob-cap">
                    <span className="royal-door__knob-glint" />
                  </div>
                  <svg className="royal-door__knob-spark" viewBox="0 0 32 32">
                    <path
                      d="M16 1 L18.2 12.2 L29.5 14.5 L18.2 16.8 L16 28 L13.8 16.8 L2.5 14.5 L13.8 12.2 Z"
                      fill="#ffffff"
                    />
                  </svg>
                </div>
                <span className="royal-door__keyhole" />
                <span className="royal-door__screw royal-door__screw--bot" />
              </div>
            </div>
          </div>

          {/* ==================== RIGHT FULL-HEIGHT PALACE DOOR ==================== */}
          <div className="royal-door royal-door--right">
            <div className="royal-door__thickness royal-door__thickness--right" />
            <div className="royal-door__depth-shade" />

            <span className="royal-door__hinge royal-door__hinge--top" />
            <span className="royal-door__hinge royal-door__hinge--mid" />
            <span className="royal-door__hinge royal-door__hinge--bot" />

            <div className="royal-door__inner-frame">
              <div className="royal-door__panel royal-door__panel--upper">
                <DoorCornerFiligree className="royal-door__filigree--tl" />
                <DoorCornerFiligree className="royal-door__filigree--tr" />
                <DoorCornerFiligree className="royal-door__filigree--bl" />
                <DoorCornerFiligree className="royal-door__filigree--br" />
                <div className="royal-door__medallion-ring" />
              </div>

              <div className="royal-door__rail" />

              <div className="royal-door__panel royal-door__panel--lower">
                <DoorCornerFiligree className="royal-door__filigree--tl" />
                <DoorCornerFiligree className="royal-door__filigree--tr" />
                <DoorCornerFiligree className="royal-door__filigree--bl" />
                <DoorCornerFiligree className="royal-door__filigree--br" />
              </div>
            </div>

            {/* Right Shining 24k Gold Door Knob & Backplate */}
            <div className="royal-door__knob-assembly royal-door__knob-assembly--right">
              <div className="royal-door__knob-halo" />
              <div className="royal-door__backplate">
                <span className="royal-door__screw royal-door__screw--top" />
                <div className="royal-door__knob">
                  <div className="royal-door__knob-cap">
                    <span className="royal-door__knob-glint" />
                  </div>
                  <svg className="royal-door__knob-spark royal-door__knob-spark--delayed" viewBox="0 0 32 32">
                    <path
                      d="M16 1 L18.2 12.2 L29.5 14.5 L18.2 16.8 L16 28 L13.8 16.8 L2.5 14.5 L13.8 12.2 Z"
                      fill="#ffffff"
                    />
                  </svg>
                </div>
                <span className="royal-door__keyhole" />
                <span className="royal-door__screw royal-door__screw--bot" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
