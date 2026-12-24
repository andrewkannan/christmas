import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ACTIVE_ARCADE_GAMES,
  type ActiveGameId,
  type EventSettings,
  type GameLeaderboard,
  type PublicClaimResult,
  type RunFinishResult,
  type TeamSessionUser,
  type TrackedPagePath,
} from './types.ts';
import type { PlayfieldProps } from './games/playfield.ts';
import {
  checkTeamSession,
  fetchLeaderboards,
  fetchPublicConfig,
  fetchSavedPass,
  patchBoothWinnerPublic,
  recordPageVisit,
} from './lib/api.ts';
import {
  clearLocalBests,
  clearSavedPassLocally,
  getOrCreateVisitorId,
  loadSavedPass,
  resetVisitorIdForNewFriend,
  savePassLocally,
  trackArcadeEvent,
} from './lib/playerSession.ts';
import { isSoundMuted, playArcadeTone, setMusicScene, toggleSoundMuted } from './lib/sound.ts';
import {
  TicketPassIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './components/Icons.tsx';
import { ArcadeLobby } from './components/ArcadeLobby.tsx';
import { GameShell } from './components/games/GameShell.tsx';
import { GiftBreakerGame } from './components/games/GiftBreakerGame.tsx';
import { SantaStreetDash } from './components/games/SantaStreetDash.tsx';
import { PresentDropGame } from './components/games/PresentDropGame.tsx';
import { FruitSlashGame } from './components/games/FruitSlashGame.tsx';
import { CandyMatchGame } from './components/games/CandyMatchGame.tsx';
import { ClaimForm } from './components/ClaimForm.tsx';
import { WinnerPass } from './components/WinnerPass.tsx';
import { TeamLogin } from './team/TeamLogin.tsx';
import { TeamDashboard } from './team/TeamDashboard.tsx';
import { PromoStoryboard } from './storyboard/PromoStoryboard.tsx';
import { ChurchBoothPage } from './winners/ChurchBoothPage.tsx';
import { GuestSignupPage } from './register/GuestSignupPage.tsx';
import { PresentCrownPage } from './present/PresentCrownPage.tsx';
import { PresentMemberPage } from './present/PresentMemberPage.tsx';
import { AdminConsolePage } from './admin/AdminConsolePage.tsx';
import { ChristmasCastleMagic } from './components/ChristmasCastleMagic.tsx';
import { OpeningLabPage } from './opening/OpeningLabPage.tsx';
import { MemberReservePage } from './reserve/MemberReservePage.tsx';
import { ChristmasPosterPage } from './poster/ChristmasPosterPage.tsx';
import { EvangelismPage } from './evangelism/EvangelismPage.tsx';
import { HomeChurchSelesaJayaPage } from './homechurch/HomeChurchSelesaJayaPage.tsx';
import { HomeChurchPosterPage } from './homechurch/HomeChurchPosterPage.tsx';
import { PersonalInvitePage } from './invite/PersonalInvitePage.tsx';
import { ComeCheckInPage } from './come/ComeCheckInPage.tsx';
import { ShaneArcadePage } from './shane/ShaneArcadePage.tsx';
import { ShanePresentPage } from './shane/ShanePresentPage.tsx';
import { ShaneAdminPage } from './shane/ShaneAdminPage.tsx';

type RouteMode =
  | 'player'
  | 'shane'
  | 'shane-present'
  | 'shane-admin'
  | 'sggame'
  | 'sggame-poster'
  | 'sgregister'
  | 'sgregister-poster'
  | 'invite'
  | 'team'
  | 'storyboard'
  | 'winners'
  | 'register'
  | 'reserve'
  | 'evangelism'
  | 'homechurchselesajaya'
  | 'homechurchselesajaya-poster'
  | 'opening'
  | 'present'
  | 'presentmember'
  | 'poster'
  | 'come'
  | 'admin';

function resolveRouteMode(pathname: string): RouteMode {
  const normalized = pathname.toLowerCase();
  if (normalized.startsWith('/shanechristmasadmin')) return 'shane-admin';
  if (normalized.startsWith('/shanechristmaspresent')) return 'shane-present';
  if (normalized.startsWith('/shanechristmas')) return 'shane';
  if (normalized.startsWith('/invite/')) return 'invite';
  if (normalized.startsWith('/sggame/poster')) return 'sggame-poster';
  if (normalized.startsWith('/sggame')) return 'sggame';
  if (normalized.startsWith('/sgregister/poster')) return 'sgregister-poster';
  if (normalized.startsWith('/sgregister')) return 'sgregister';
  if (normalized.startsWith('/homechurchselesajaya/poster')) return 'homechurchselesajaya-poster';
  if (normalized.startsWith('/homechurchselesajaya')) return 'homechurchselesajaya';
  if (pathname.startsWith('/team')) return 'team';
  if (pathname.startsWith('/storyboard')) return 'storyboard';
  if (pathname.startsWith('/winners')) return 'winners';
  if (pathname.startsWith('/register')) return 'register';
  if (pathname.startsWith('/reserve')) return 'reserve';
  if (pathname.startsWith('/evangelism')) return 'evangelism';
  if (pathname.startsWith('/opening')) return 'opening';
  if (normalized.startsWith('/presentmember')) return 'presentmember';
  if (pathname.startsWith('/present')) return 'present';
  if (pathname.startsWith('/poster')) return 'poster';
  if (normalized.startsWith('/come')) return 'come';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'player';
}

const ROUTE_TO_TRACKED_PATH: Partial<Record<RouteMode, TrackedPagePath>> = {
  player: '/',
  register: '/register',
  reserve: '/reserve',
  sggame: '/sggame',
  sgregister: '/sgregister',
};

const PLAYFIELDS: Record<ActiveGameId, ComponentType<PlayfieldProps>> = {
  'gift-breaker': GiftBreakerGame,
  'santa-dash': SantaStreetDash,
  'present-drop': PresentDropGame,
  'gift-slash': FruitSlashGame,
  'candy-match': CandyMatchGame,
};

import {
  VENUE_ADDRESS_LABEL,
  VENUE_FULL_LABEL,
  VENUE_NAV_LINKS,
} from './invite/kingOfGloryInvite.ts';
import {
  SINGAPORE_ARCADE_SETTINGS,
  buildSgGoogleCalendarUrl,
} from './invite/singaporeInvite.ts';

const FALLBACK_SETTINGS: EventSettings = {
  churchName: 'CCC JB Bilingual',
  eventTitle: 'Jesus, the King of Glory · Christmas Celebration',
  eventSubtitle: 'You’re warmly invited to a Christmas Celebration evening with us.',
  eventDateIso: '2026-12-24T19:30',
  timezoneOffset: '+08:00',
  durationMinutes: 120,
  venueName: VENUE_FULL_LABEL,
  venueAddress: VENUE_ADDRESS_LABEL,
  mapsUrl: VENUE_NAV_LINKS.googleMaps,
  wazeUrl: VENUE_NAV_LINKS.waze,
  defaultCountryCode: '60',
  giftDescription: 'Christmas Blessing Gift',
  whatsappTemplate:
    'Hey {name}! 🎄 So fun playing the Christmas Arcade with you earlier ({volunteer} here!).\n\nHere is your personal invite to *{eventTitle}*:\n📅 {eventDate} (Please arrive by 7:15 PM)\n📍 {venueName}\n{venueAddress}\n\n🎟 Open your VIP Invitation & Menara Zurich route guide anytime: {inviteUrl}\n\nBring your loved ones along—we would love to host you! ✨',
};

type PlayerStep =
  | { kind: 'lobby' }
  | { kind: 'playing'; game: ActiveGameId }
  | {
      kind: 'claim';
      game: ActiveGameId;
      score: number;
      projectedRank: number | null;
      rivalVolunteerName?: string;
    }
  | { kind: 'winner'; claim: PublicClaimResult; justUnlocked?: boolean };

export function App() {
  const [routeMode, setRouteMode] = useState<RouteMode>(() =>
    resolveRouteMode(window.location.pathname)
  );
  const [teamAuthed, setTeamAuthed] = useState<boolean | null>(null);
  const [teamUser, setTeamUser] = useState<TeamSessionUser | null>(null);
  const [settings, setSettings] = useState<EventSettings>(FALLBACK_SETTINGS);
  const [googleCalendarUrl, setGoogleCalendarUrl] = useState(
    'https://calendar.google.com/calendar/render?action=TEMPLATE'
  );
  const [soundMuted, setSoundMuted] = useState(() => isSoundMuted());
  const arcadeCampus: 'jb' | 'sg' = routeMode === 'sggame' ? 'sg' : 'jb';
  const [savedPass, setSavedPass] = useState<PublicClaimResult | null>(() =>
    loadSavedPass(resolveRouteMode(window.location.pathname) === 'sggame' ? 'sg' : 'jb')
  );
  const [step, setStep] = useState<PlayerStep>({ kind: 'lobby' });
  const [boards, setBoards] = useState<GameLeaderboard[] | null>(null);
  const initialViewLoggedRef = useRef(false);
  const lastTrackedVisitRef = useRef<{ path: string; ts: number }>({ path: '', ts: 0 });

  useEffect(() => {
    if (routeMode === 'player' || routeMode === 'sggame') {
      setSavedPass(loadSavedPass(arcadeCampus));
    }
  }, [routeMode, arcadeCampus]);

  useEffect(() => {
    const canonicalPath = ROUTE_TO_TRACKED_PATH[routeMode];
    if (!canonicalPath) return;
    const now = Date.now();
    if (
      lastTrackedVisitRef.current.path === canonicalPath &&
      now - lastTrackedVisitRef.current.ts < 800
    ) {
      return;
    }
    lastTrackedVisitRef.current = { path: canonicalPath, ts: now };
    recordPageVisit(canonicalPath, getOrCreateVisitorId());
  }, [routeMode]);

  const {
    volunteerName,
    challengerName,
    targetScore,
    urlPassToken,
    invitedByMember,
    vipFriendName,
    boothVoucherCode,
  } = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const vs = (params.get('vs') || params.get('challenger') || '').trim().slice(0, 40);
    const friend = (params.get('friend') || '').trim().slice(0, 40);
    const invitedBy = (params.get('invitedBy') || '').trim().slice(0, 60);
    const vip = (params.get('vip') || '').trim().slice(0, 60);
    const booth = (params.get('booth') || '').trim().slice(0, 24);
    const rawTarget = Number(params.get('target'));
    const validTarget =
      Number.isFinite(rawTarget) && rawTarget >= 5 && rawTarget <= 999 ? Math.round(rawTarget) : 18;
    const passToken = (params.get('pass') || '').trim();
    return {
      volunteerName: vs || invitedBy,
      challengerName: vs || friend || invitedBy,
      targetScore: validTarget,
      urlPassToken: passToken,
      invitedByMember: invitedBy,
      vipFriendName: vip,
      boothVoucherCode: booth,
    };
  }, []);

  useEffect(() => {
    fetchPublicConfig()
      .then((res) => {
        setSettings(res.settings);
        setGoogleCalendarUrl(res.googleCalendarUrl);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const initialMode = resolveRouteMode(window.location.pathname);
    if (initialMode !== 'player' && initialMode !== 'sggame') {
      return;
    }
    const scope: 'jb' | 'sg' = initialMode === 'sggame' ? 'sg' : 'jb';

    if (boothVoucherCode) {
      void patchBoothWinnerPublic(boothVoucherCode, { friendOpened: true }).catch(() => {});
    }

    const existingLocal = loadSavedPass(scope);
    const tokenToSync = urlPassToken || existingLocal?.claimToken || '';
    const isReturnPlayer = Boolean(urlPassToken || existingLocal);

    if (!initialViewLoggedRef.current) {
      initialViewLoggedRef.current = true;
      void trackArcadeEvent(
        {
          eventType: 'page_view',
          claimToken: tokenToSync || undefined,
          isPostInteraction: isReturnPlayer,
          volunteerName:
            volunteerName ||
            existingLocal?.volunteerName ||
            (scope === 'sg' ? 'Singapore' : undefined),
        },
        undefined,
        scope
      );
    }

    if (tokenToSync) {
      fetchSavedPass(tokenToSync)
        .then(({ claim }) => {
          savePassLocally(claim, scope);
          setSavedPass(claim);
          if (urlPassToken) {
            void trackArcadeEvent(
              {
                eventType: 'e_invite_view',
                claimToken: claim.claimToken,
                isPostInteraction: true,
                volunteerName: claim.volunteerName,
              },
              undefined,
              scope
            );
            setStep({ kind: 'winner', claim, justUnlocked: false });
          }
        })
        .catch(() => {
          if (!urlPassToken && existingLocal) {
            clearSavedPassLocally(scope);
            setSavedPass(null);
          }
        });
    }
  }, [urlPassToken, volunteerName, boothVoucherCode]);

  useEffect(() => {
    if (
      routeMode === 'team' ||
      routeMode === 'admin' ||
      routeMode === 'come' ||
      routeMode === 'shane-admin'
    ) {
      checkTeamSession()
        .then((res) => {
          setTeamAuthed(res.authenticated);
          setTeamUser(res.authenticated ? (res.user ?? null) : null);
        })
        .catch(() => {
          setTeamAuthed(false);
          setTeamUser(null);
        });
    }
  }, [routeMode]);

  useEffect(() => {
    const onPopState = () => {
      setRouteMode(resolveRouteMode(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (routeMode === 'shane') {
      document.title = 'Christmas @ Shane Home · Party Arcade';
      return;
    }
    if (routeMode === 'shane-present') {
      document.title = 'Live Arcade Rankings · Christmas @ Shane Home';
      return;
    }
    if (routeMode === 'shane-admin') {
      document.title = 'Host Admin · Christmas @ Shane Home';
      return;
    }
    const isSgRoute =
      routeMode === 'sggame' ||
      routeMode === 'sggame-poster' ||
      routeMode === 'sgregister' ||
      routeMode === 'sgregister-poster';
    document.title = isSgRoute
      ? 'A Christmas Celebration · Singapore | Jesus, the King of Glory'
      : 'Jesus, the King of Glory · A Bilingual Christmas Celebration | CCCJB Bilingual';
  }, [routeMode, step]);

  // Background Christmas music on Lobby, Claim, VIP Invitation & Church Booth
  useEffect(() => {
    if (routeMode === 'shane') return;
    if (
      routeMode === 'shane-present' ||
      routeMode === 'shane-admin' ||
      routeMode === 'team' ||
      routeMode === 'admin' ||
      routeMode === 'come' ||
      routeMode === 'storyboard' ||
      routeMode === 'register' ||
      routeMode === 'sgregister' ||
      routeMode === 'invite' ||
      routeMode === 'reserve' ||
      routeMode === 'evangelism' ||
      routeMode === 'poster' ||
      routeMode === 'sggame-poster' ||
      routeMode === 'sgregister-poster' ||
      routeMode === 'present' ||
      routeMode === 'presentmember'
    ) {
      setMusicScene('none');
      return;
    }
    if (routeMode === 'winners') {
      setMusicScene('christmas-bg');
      return;
    }
    if (step.kind !== 'playing') {
      setMusicScene('christmas-bg');
    }
  }, [routeMode, step.kind]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [routeMode, step.kind]);

  const navigateMode = (nextMode: RouteMode) => {
    const targetPath =
      nextMode === 'team'
        ? '/team'
        : nextMode === 'admin'
          ? '/admin'
          : nextMode === 'register'
            ? '/register'
            : nextMode === 'sgregister'
              ? '/sgregister'
              : nextMode === 'sgregister-poster'
                ? '/sgregister/poster'
                : nextMode === 'sggame'
                ? `/sggame${window.location.search}`
                : nextMode === 'sggame-poster'
                  ? '/sggame/poster'
                  : nextMode === 'reserve'
                    ? '/reserve'
                    : nextMode === 'evangelism'
                      ? '/evangelism'
                      : nextMode === 'homechurchselesajaya'
                        ? '/homechurchselesajaya'
                        : nextMode === 'homechurchselesajaya-poster'
                          ? '/homechurchselesajaya/poster'
                          : nextMode === 'opening'
                            ? '/opening'
                            : nextMode === 'present'
                              ? '/present'
                              : nextMode === 'poster'
                                ? '/poster'
                                : nextMode === 'storyboard'
                                  ? '/storyboard'
                                  : nextMode === 'winners'
                                    ? '/winners'
                                    : `/${window.location.search}`;
    window.history.pushState({}, '', targetPath);
    setRouteMode(nextMode);
  };

  // Refresh the all-time boards whenever the guest is back on the game shelf.
  useEffect(() => {
    if ((routeMode !== 'player' && routeMode !== 'sggame') || step.kind !== 'lobby') return;
    let active = true;
    fetchLeaderboards(savedPass?.claimToken)
      .then((res) => {
        if (active) setBoards(res.games);
      })
      .catch(() => {
        // Lobby still works without leaderboard data (e.g. offline).
      });
    return () => {
      active = false;
    };
  }, [routeMode, step.kind, savedPass?.claimToken]);

  const handleSelectGame = (game: ActiveGameId) => {
    setStep({ kind: 'playing', game });
  };

  const handleRoundRecorded = useCallback(
    (result: RunFinishResult) => {
      if (result.claim) {
        savePassLocally(result.claim, arcadeCampus);
        setSavedPass(result.claim);
      }
    },
    [arcadeCampus]
  );

  const handleOpenSavedInvite = () => {
    if (!savedPass) return;
    void trackArcadeEvent(
      {
        eventType: 'e_invite_view',
        claimToken: savedPass.claimToken,
        isPostInteraction: true,
        volunteerName: savedPass.volunteerName || volunteerName || undefined,
      },
      (updated) => setSavedPass(updated),
      arcadeCampus
    );
    setStep({ kind: 'winner', claim: savedPass, justUnlocked: false });
  };

  const handleStartFreshFriend = () => {
    clearSavedPassLocally(arcadeCampus);
    clearLocalBests();
    resetVisitorIdForNewFriend();
    setSavedPass(null);
    const params = new URLSearchParams(window.location.search);
    params.delete('pass');
    const qs = params.toString();
    const basePath = arcadeCampus === 'sg' ? '/sggame' : '/';
    window.history.replaceState({}, '', qs ? `${basePath}?${qs}` : basePath);
    void trackArcadeEvent(
      {
        eventType: 'page_view',
        isPostInteraction: false,
        volunteerName: volunteerName || (arcadeCampus === 'sg' ? 'Singapore' : undefined),
      },
      undefined,
      arcadeCampus
    );
    setStep({ kind: 'lobby' });
  };

  const playingGame =
    step.kind === 'playing' ? ACTIVE_ARCADE_GAMES.find((g) => g.id === step.game) : undefined;

  const isArcadePlayerRoute = routeMode === 'player' || routeMode === 'sggame';
  const activeArcadeSettings =
    routeMode === 'sggame' ? SINGAPORE_ARCADE_SETTINGS : settings;
  const activeArcadeGoogleCalendarUrl =
    routeMode === 'sggame' ? buildSgGoogleCalendarUrl() : googleCalendarUrl;

  const isWideRoute =
    routeMode === 'team' ||
    routeMode === 'admin' ||
    routeMode === 'come' ||
    routeMode === 'storyboard' ||
    routeMode === 'winners' ||
    routeMode === 'register' ||
    routeMode === 'sgregister' ||
    routeMode === 'invite' ||
    routeMode === 'reserve' ||
    routeMode === 'evangelism' ||
    routeMode === 'homechurchselesajaya' ||
    routeMode === 'homechurchselesajaya-poster' ||
    routeMode === 'opening' ||
    routeMode === 'present' ||
    routeMode === 'presentmember' ||
    routeMode === 'poster' ||
    routeMode === 'sggame-poster' ||
    routeMode === 'sgregister-poster';

  const isGuestInviteRoute =
    routeMode === 'register' ||
    routeMode === 'sgregister' ||
    routeMode === 'invite' ||
    routeMode === 'reserve' ||
    routeMode === 'evangelism' ||
    routeMode === 'homechurchselesajaya' ||
    routeMode === 'homechurchselesajaya-poster' ||
    routeMode === 'opening' ||
    routeMode === 'poster' ||
    routeMode === 'sggame-poster' ||
    routeMode === 'sgregister-poster';

  if (routeMode === 'shane') {
    return <ShaneArcadePage />;
  }
  if (routeMode === 'shane-present') {
    return <ShanePresentPage />;
  }
  if (routeMode === 'shane-admin') {
    if (teamAuthed === true) {
      return (
        <ShaneAdminPage
          currentUser={teamUser}
          onLoggedOut={() => {
            setTeamUser(null);
            setTeamAuthed(false);
          }}
        />
      );
    }
    return (
      <div className="shane-shell">
        <main id="main-content" tabIndex={-1} className="shane-admin-wrap">
          {teamAuthed === null ? (
            <div className="card-panel">Checking session…</div>
          ) : (
            <TeamLogin
              onAuthenticated={(user) => {
                setTeamUser(user);
                setTeamAuthed(true);
              }}
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${isWideRoute ? 'app-shell--wide' : ''} ${
        routeMode === 'present' || routeMode === 'presentmember' ? 'app-shell--present' : ''
      } ${isGuestInviteRoute ? 'app-shell--invite' : ''} ${
        routeMode === 'sggame' ? 'app-shell--sg-arcade' : ''
      }`}
    >
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {/* /register, /reserve, /poster, /present, /presentmember, /come, and /admin own their full-bleed header/chrome. */}
      {!isGuestInviteRoute && routeMode !== 'present' && routeMode !== 'presentmember' && routeMode !== 'admin' && routeMode !== 'come' && (
      <header className="top-bar no-print">
        <a
          href={`${routeMode === 'sggame' ? '/sggame' : '/'}${window.location.search}`}
          className="brand-mark"
          onClick={(e) => {
            e.preventDefault();
            navigateMode(routeMode === 'sggame' ? 'sggame' : 'player');
            setStep({ kind: 'lobby' });
          }}
        >
          <span className="brand-badge" aria-hidden="true">
            <img src="/favicon.svg" alt="" width="34" height="34" />
          </span>
          <span className="brand-copy">
            <span className="brand-copy__name">{activeArcadeSettings.churchName}</span>
            <span className="brand-copy__sub">
              {routeMode === 'storyboard'
                ? 'Promo Storyboard'
                : routeMode === 'winners'
                  ? 'Church Booth · Win a Seat'
                  : routeMode === 'sggame'
                    ? 'Singapore Christmas Arcade'
                    : 'Christmas Arcade'}
            </span>
          </span>
        </a>

        <nav aria-label="Controls" className="top-bar__controls">
          {isArcadePlayerRoute && savedPass && step.kind !== 'winner' && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={handleOpenSavedInvite}
            >
              <TicketPassIcon size={15} />
              <span>VIP Invite</span>
            </button>
          )}
          {(isArcadePlayerRoute || routeMode === 'winners') && (
            <button
              type="button"
              className={`icon-round-btn${soundMuted ? '' : ' icon-round-btn--music-on'}`}
              aria-pressed={soundMuted}
              aria-label={soundMuted ? 'Unmute music and sound' : 'Mute music and sound'}
              onClick={() => setSoundMuted(toggleSoundMuted())}
            >
              {soundMuted ? <VolumeOffIcon size={18} /> : <VolumeOnIcon size={18} />}
            </button>
          )}
          {routeMode === 'storyboard' && (
            <>
              <button
                type="button"
                className="btn btn--subtle btn--sm"
                onClick={() => navigateMode('team')}
              >
                Team Console
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('player')}
              >
                Live Arcade
              </button>
            </>
          )}
          {routeMode === 'team' && (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('present')}
              >
                /present
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('register')}
              >
                /register
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('reserve')}
              >
                /reserve
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('evangelism')}
              >
                /evangelism
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('poster')}
              >
                A4 Poster
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => navigateMode('player')}
              >
                Arcade
              </button>
            </>
          )}
        </nav>
      </header>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="app-main"
      >
        {routeMode === 'storyboard' ? (
          <PromoStoryboard
            settings={settings}
            onOpenArcade={() => {
              navigateMode('player');
              setStep({ kind: 'lobby' });
            }}
            onOpenTeamQr={() => navigateMode('team')}
          />
        ) : routeMode === 'winners' ? (
          <ChurchBoothPage
            settings={settings}
            onOpenGuestArcade={() => {
              navigateMode('player');
              setStep({ kind: 'lobby' });
            }}
          />
        ) : routeMode === 'register' ? (
          <GuestSignupPage campus="jb" />
        ) : routeMode === 'sgregister' ? (
          <GuestSignupPage campus="sg" />
        ) : routeMode === 'invite' ? (
          <PersonalInvitePage
            code={decodeURIComponent(
              window.location.pathname.replace(/^\/invite\//i, '').replace(/\/+$/, '')
            )}
          />
        ) : routeMode === 'reserve' ? (
          <MemberReservePage settings={settings} />
        ) : routeMode === 'evangelism' ? (
          <EvangelismPage />
        ) : routeMode === 'homechurchselesajaya' ? (
          <HomeChurchSelesaJayaPage
            onOpenPoster={() => navigateMode('homechurchselesajaya-poster')}
          />
        ) : routeMode === 'homechurchselesajaya-poster' ? (
          <HomeChurchPosterPage
            onBackToForm={() => navigateMode('homechurchselesajaya')}
          />
        ) : routeMode === 'opening' ? (
          <OpeningLabPage />
        ) : routeMode === 'poster' ? (
          <ChristmasPosterPage
            initialPreset="arcade"
            onBackHome={() => navigateMode('player')}
            onOpenAdmin={() => navigateMode('admin')}
          />
        ) : routeMode === 'sggame-poster' ? (
          <ChristmasPosterPage
            initialPreset="sg-arcade"
            onBackHome={() => navigateMode('sggame')}
            onOpenAdmin={() => navigateMode('admin')}
          />
        ) : routeMode === 'sgregister-poster' ? (
          <ChristmasPosterPage
            initialPreset="sg-register"
            onBackHome={() => navigateMode('sgregister')}
            onOpenAdmin={() => navigateMode('admin')}
          />
        ) : routeMode === 'presentmember' ? (
          <PresentMemberPage />
        ) : routeMode === 'present' ? (
          <PresentCrownPage
            settings={settings}
            onOpenReserve={() => navigateMode('reserve')}
            onOpenRegister={() => navigateMode('register')}
            onOpenAdmin={() => navigateMode('admin')}
          />
        ) : routeMode === 'come' ? (
          teamAuthed === null ? (
            <div className="card-panel">Checking session…</div>
          ) : teamAuthed ? (
            <ComeCheckInPage
              currentUser={teamUser}
              onLoggedOut={() => {
                setTeamUser(null);
                setTeamAuthed(false);
              }}
            />
          ) : (
            <TeamLogin
              onAuthenticated={(user) => {
                setTeamUser(user);
                setTeamAuthed(true);
              }}
            />
          )
        ) : routeMode === 'admin' ? (
          teamAuthed === null ? (
            <div className="card-panel">Checking session…</div>
          ) : teamAuthed ? (
            <AdminConsolePage
              currentUser={teamUser}
              settings={settings}
              onSettingsUpdated={(next) => {
                setSettings(next);
              }}
              onOpenPresent={() => navigateMode('present')}
              onOpenRegister={() => navigateMode('register')}
              onOpenTeamConsole={() => navigateMode('team')}
              onLoggedOut={() => {
                setTeamUser(null);
                setTeamAuthed(false);
              }}
            />
          ) : (
            <TeamLogin
              onAuthenticated={(user) => {
                setTeamUser(user);
                setTeamAuthed(true);
              }}
            />
          )
        ) : routeMode === 'team' ? (
          teamAuthed === null ? (
            <div className="card-panel">Checking session…</div>
          ) : teamAuthed &&
            (teamUser?.role === 'sg_admin' || teamUser?.role === 'followup') ? (
            <AdminConsolePage
              currentUser={teamUser}
              settings={settings}
              onSettingsUpdated={(next) => {
                setSettings(next);
              }}
              onOpenPresent={() => navigateMode('present')}
              onOpenRegister={() => navigateMode('register')}
              onOpenTeamConsole={() => navigateMode('admin')}
              onLoggedOut={() => {
                setTeamUser(null);
                setTeamAuthed(false);
              }}
            />
          ) : teamAuthed ? (
            <TeamDashboard
              currentUser={teamUser}
              settings={settings}
              onSettingsUpdated={(next) => {
                setSettings(next);
                fetchPublicConfig()
                  .then((r) => setGoogleCalendarUrl(r.googleCalendarUrl))
                  .catch(() => {});
              }}
              onLoggedOut={() => {
                setTeamUser(null);
                setTeamAuthed(false);
              }}
            />
          ) : (
            <TeamLogin
              onAuthenticated={(user) => {
                setTeamUser(user);
                setTeamAuthed(true);
              }}
            />
          )
        ) : (
          <>
            <ChristmasCastleMagic variant="arcade" />
            {step.kind === 'lobby' && (
              <ArcadeLobby
                volunteerName={challengerName}
                targetScore={targetScore}
                settings={activeArcadeSettings}
                savedPass={savedPass}
                boards={boards}
                invitedByMember={invitedByMember}
                vipFriendName={vipFriendName}
                boothVoucherCode={boothVoucherCode}
                onOpenSavedPass={handleOpenSavedInvite}
                onSelectGame={handleSelectGame}
              />
            )}

            {step.kind === 'playing' && playingGame && (
              <GameShell
                key={playingGame.id}
                game={playingGame}
                Playfield={PLAYFIELDS[playingGame.id]}
                claimToken={savedPass?.claimToken}
                guestName={savedPass?.name}
                passBest={savedPass?.bestScores?.[playingGame.id] ?? 0}
                volunteerName={volunteerName || (arcadeCampus === 'sg' ? 'Singapore' : '')}
                challengerName={challengerName}
                targetScore={targetScore}
                onExit={() => setStep({ kind: 'lobby' })}
                onSelectGame={handleSelectGame}
                onClaim={(sessionBest, projectedRank, rivalVolunteerName) =>
                  setStep({
                    kind: 'claim',
                    game: playingGame.id,
                    score: sessionBest,
                    projectedRank,
                    rivalVolunteerName,
                  })
                }
                onOpenPass={handleOpenSavedInvite}
                onRoundRecorded={handleRoundRecorded}
              />
            )}

            {step.kind === 'claim' && (
              <ClaimForm
                gamePlayed={step.game}
                score={step.score}
                projectedRank={step.projectedRank}
                targetScore={targetScore}
                volunteerName={volunteerName || step.rivalVolunteerName || ''}
                settings={activeArcadeSettings}
                campus={arcadeCampus}
                onClaimed={(claim) => {
                  savePassLocally(claim, arcadeCampus);
                  setSavedPass(claim);
                  playArcadeTone('fanfare');
                  void trackArcadeEvent(
                    {
                      eventType: 'e_invite_view',
                      claimToken: claim.claimToken,
                      isPostInteraction: false,
                      volunteerName:
                        claim.volunteerName || volunteerName || step.rivalVolunteerName || undefined,
                    },
                    undefined,
                    arcadeCampus
                  );
                  setStep({ kind: 'winner', claim, justUnlocked: true });
                }}
                onReplay={() => setStep({ kind: 'lobby' })}
              />
            )}

            {step.kind === 'winner' && (
              <WinnerPass
                claim={step.claim}
                justUnlocked={Boolean(step.justUnlocked)}
                settings={activeArcadeSettings}
                googleCalendarUrl={activeArcadeGoogleCalendarUrl}
                campus={arcadeCampus}
                onPassUpdated={(next) => {
                  setSavedPass(next);
                  setStep((curr) => (curr.kind === 'winner' ? { ...curr, claim: next } : curr));
                }}
                onSelectGame={handleSelectGame}
                onKeepPlayingSamePlayer={() => setStep({ kind: 'lobby' })}
                onStartFreshFriend={handleStartFreshFriend}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
