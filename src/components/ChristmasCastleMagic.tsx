import { useCallback, useEffect, useRef, useState } from 'react';
import { KING_OF_GLORY_INVITE } from '../invite/kingOfGloryInvite.ts';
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
 * - For `variant="register"` (/register): "You have a special invitation" — a 3D Canva-themed
 *   Christmas Invitation Postcard in the middle of the screen ("Click to Open") that unfolds
 *   with the Royal Palace fanfare into pure clean white and smoothly fades into the registration page.
 */
export function ChristmasCastleMagic({ variant = 'arcade' }: ChristmasCastleMagicProps) {
  const [phase, setPhase] = useState<DoorPhase>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'opened';
    }
    return 'closed';
  });

  const phaseRef = useRef<DoorPhase>(phase);
  phaseRef.current = phase;

  const handleOpen = useCallback(() => {
    if (phaseRef.current !== 'closed') return;
    setPhase('opening');
    playPalaceDoorSound();
    triggerHaptic([20, 60, 35]);
  }, []);

  const openingDurationMs = variant === 'register' ? 1350 : 2050;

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
     /register: "You have a special invitation" — Postcard in the Middle — Click to Open
     ========================================================================== */
  if (variant === 'register') {
    return (
      <div
        className={`invite-postcard-overlay invite-postcard-overlay--${phase} no-print`}
        role="button"
        tabIndex={0}
        aria-label="You have a special invitation — Click to open"
        onClick={handleOpen}
      >
        {/* Pure Clean White (#ffffff) Light Bloom that shines as the postcard opens */}
        <div className="invite-postcard-overlay__white-shine" aria-hidden="true" />

        <div className="invite-postcard-stage" aria-hidden="true">
          {/* Top Heading: "You have a special invitation" */}
          <div className="invite-postcard-header">
            <span className="invite-postcard-header__eyebrow">
              {KING_OF_GLORY_INVITE.churchShortName} · {KING_OF_GLORY_INVITE.churchFullName}
            </span>
            <h2 className="invite-postcard-header__title">You have a special invitation</h2>
          </div>

          {/* Centered 3D Postage-Stamp Christmas Postcard */}
          <div className="invite-postcard">
            <div className="rg-stamp rg-stamp--cream invite-postcard__stamp-outer">
              <div className="rg-stamp__paper">
                <div className="invite-postcard__card">
                  <div className="rg-foil-sheen" />
                  <DoorCornerFiligree className="royal-door__filigree--tl" />
                  <DoorCornerFiligree className="royal-door__filigree--tr" />
                  <DoorCornerFiligree className="royal-door__filigree--bl" />
                  <DoorCornerFiligree className="royal-door__filigree--br" />

                  {/* Postcard Top Row: Tagline + Christmas Eve Postage Stamp & Postmark */}
                  <div className="invite-postcard__top">
                    <div className="invite-postcard__sender">
                      <span className="invite-postcard__tag">{KING_OF_GLORY_INVITE.tagline}</span>
                      <strong className="invite-postcard__event">{KING_OF_GLORY_INVITE.title}</strong>
                    </div>

                    <div className="invite-postcard__postage">
                      <div className="invite-postcard__postmark">
                        <span>CHRISTMAS EVE</span>
                        <strong>24 DEC</strong>
                      </div>
                      <div className="invite-postcard__mini-stamp">
                        <span>DEC 24</span>
                        <strong>7:30 PM</strong>
                      </div>
                    </div>
                  </div>

                  {/* Center Shining 24k Gold Wax Seal & Personal Invitation Message */}
                  <div className="invite-postcard__center">
                    <div className="invite-postcard__seal-wrap">
                      <div className="royal-door__knob-halo" />
                      <div className="invite-postcard__wax-seal">
                        <img src="/favicon.svg" alt="" width="62" height="62" />
                        <span className="royal-door__knob-glint" />
                      </div>
                      <svg className="royal-door__knob-spark" viewBox="0 0 32 32">
                        <path
                          d="M16 1 L18.2 12.2 L29.5 14.5 L18.2 16.8 L16 28 L13.8 16.8 L2.5 14.5 L13.8 12.2 Z"
                          fill="#ffffff"
                        />
                      </svg>
                    </div>

                    <p className="invite-postcard__lead">
                      You’re warmly invited to a Christmas Eve evening with us.
                    </p>
                    <p className="invite-postcard__venue">
                      {KING_OF_GLORY_INVITE.venue.building}, {KING_OF_GLORY_INVITE.venue.floor} ·{' '}
                      {KING_OF_GLORY_INVITE.venue.room}
                    </p>
                  </div>

                  {/* Bottom "Click to Open" Pill */}
                  <div className="invite-postcard__footer">
                    <span className="invite-postcard__cta">
                      <span className="invite-postcard__cta-spark">✨</span>
                      <span>Click to Open</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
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
