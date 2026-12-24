import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from 'react';
import {
  ACTIVE_ARCADE_GAMES,
  type ActiveGameId,
  type RunFinishResult,
  type ShanePlayerProfile,
  type ShanePresentResponse,
} from '../types.ts';
import type { PlayfieldProps } from '../games/playfield.ts';
import type { RoundEndReason } from '../games/rules.ts';
import {
  fetchShanePlayer,
  fetchShanePresent,
  finishShaneGameRun,
  registerOrResumeShanePlayer,
  startShaneGameRun,
} from '../lib/api.ts';
import { isSoundMuted, playArcadeTone, setMusicScene, toggleSoundMuted } from '../lib/sound.ts';
import {
  CrownIcon,
  GameEmblem,
  PlayTriangleIcon,
  SparkleIcon,
  TrophyBoardIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../components/Icons.tsx';
import { ConfettiBurst } from '../components/ConfettiBurst.tsx';
import { FullLeaderboardModal } from '../components/FullLeaderboardModal.tsx';
import { GameShell } from '../components/games/GameShell.tsx';
import { GiftBreakerGame } from '../components/games/GiftBreakerGame.tsx';
import { SantaStreetDash } from '../components/games/SantaStreetDash.tsx';
import { PresentDropGame } from '../components/games/PresentDropGame.tsx';
import { FruitSlashGame } from '../components/games/FruitSlashGame.tsx';
import { CandyMatchGame } from '../components/games/CandyMatchGame.tsx';
import { ShaneFestiveBackdrop } from './ShaneFestiveBackdrop.tsx';
import {
  clearShanePlayerLocal,
  loadShanePlayerLocal,
  saveShanePlayerLocal,
} from './shaneSession.ts';

const PLAYFIELDS: Record<ActiveGameId, ComponentType<PlayfieldProps>> = {
  'gift-breaker': GiftBreakerGame,
  'santa-dash': SantaStreetDash,
  'present-drop': PresentDropGame,
  'gift-slash': FruitSlashGame,
  'candy-match': CandyMatchGame,
};

const SHANE_GAME_ACCENTS: Record<
  ActiveGameId,
  { bg: string; fg: string; badge: string; glow: string }
> = {
  'gift-breaker': {
    bg: 'linear-gradient(135deg, #be123c, #f43f5e)',
    fg: '#fffbeb',
    badge: 'Bounce & Pop',
    glow: '#f43f5e',
  },
  'santa-dash': {
    bg: 'linear-gradient(135deg, #047857, #10b981)',
    fg: '#fffbeb',
    badge: 'Fast Reflex',
    glow: '#10b981',
  },
  'present-drop': {
    bg: 'linear-gradient(135deg, #b45309, #f59e0b)',
    fg: '#1e1b4b',
    badge: 'Precision Drop',
    glow: '#f59e0b',
  },
  'gift-slash': {
    bg: 'linear-gradient(135deg, #7c3aed, #a855f7)',
    fg: '#fffbeb',
    badge: 'Arcade Swipe',
    glow: '#a855f7',
  },
  'candy-match': {
    bg: 'linear-gradient(135deg, #0f766e, #14b8a6)',
    fg: '#fffbeb',
    badge: '3-Match Rush',
    glow: '#14b8a6',
  },
};

export function ShaneArcadePage() {
  const [player, setPlayer] = useState<ShanePlayerProfile | null>(() => loadShanePlayerLocal());
  const [presentData, setPresentData] = useState<ShanePresentResponse | null>(null);
  const [activeGameId, setActiveGameId] = useState<ActiveGameId | null>(null);
  const [fullBoardGame, setFullBoardGame] = useState<ActiveGameId | null>(null);
  const [soundMuted, setSoundMuted] = useState(() => isSoundMuted());

  // Check-In Form State (Required before playing!)
  const [nameDraft, setNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState('');
  const [justJoinedKey, setJustJoinedKey] = useState<string | null>(null);

  const refreshPresent = useCallback(
    async (tokenOverride?: string) => {
      try {
        const res = await fetchShanePresent(tokenOverride ?? player?.playerToken);
        setPresentData(res);
      } catch {
        // Offline-friendly: keep existing snapshot
      }
    },
    [player?.playerToken]
  );

  // Sync saved local player session cleanly on mount
  useEffect(() => {
    const existing = loadShanePlayerLocal();
    if (!existing) {
      void refreshPresent();
      return;
    }
    let active = true;
    fetchShanePlayer(existing.playerToken)
      .then(({ player: fresh }) => {
        if (!active) return;
        saveShanePlayerLocal(fresh);
        setPlayer(fresh);
        void refreshPresent(fresh.playerToken);
      })
      .catch(() => {
        if (!active) return;
        // Player token no longer exists (e.g. host reset event) -> send back to check-in gate
        clearShanePlayerLocal();
        setPlayer(null);
        void refreshPresent();
      });
    return () => {
      active = false;
    };
  }, [refreshPresent]);

  useEffect(() => {
    if (!activeGameId) {
      setMusicScene('christmas-bg');
    }
  }, [activeGameId]);

  // Periodically keep live leaderboard fresh while in check-in/lobby
  useEffect(() => {
    if (activeGameId) return undefined;
    const timer = window.setInterval(() => {
      void refreshPresent();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [activeGameId, refreshPresent]);

  const handleCheckInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRegError('');
    setRegBusy(true);
    try {
      const { player: registered } = await registerOrResumeShanePlayer({
        name: nameDraft,
        phone: phoneDraft,
      });
      saveShanePlayerLocal(registered);
      setPlayer(registered);
      setJustJoinedKey(`joined-${Date.now()}`);
      playArcadeTone('fanfare');
      void refreshPresent(registered.playerToken);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Unable to check in right now.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleSwitchFriend = () => {
    clearShanePlayerLocal();
    setPlayer(null);
    setActiveGameId(null);
    setNameDraft('');
    setPhoneDraft('');
    setRegError('');
    void refreshPresent();
  };

  const handleStartShaneRun = useCallback(
    async (gameId: ActiveGameId) => {
      if (!player) throw new Error('Please enter your name and phone number first.');
      return startShaneGameRun({ gameId, playerToken: player.playerToken });
    },
    [player]
  );

  const handleFinishShaneRun = useCallback(
    async (runId: string, score: number, endReason: RoundEndReason): Promise<RunFinishResult> => {
      if (!player) throw new Error('Player session missing.');
      const res = await finishShaneGameRun(runId, {
        playerToken: player.playerToken,
        score,
        endReason,
      });
      if (res.player) {
        saveShanePlayerLocal(res.player);
        setPlayer(res.player);
      }
      void refreshPresent(res.player?.playerToken ?? player.playerToken);
      return res;
    },
    [player, refreshPresent]
  );

  const playingGame = activeGameId
    ? ACTIVE_ARCADE_GAMES.find((g) => g.id === activeGameId) ?? null
    : null;

  const myOverall = presentData?.meOverall ?? null;
  const overallTop = presentData?.overallTop ?? [];

  return (
    <div className="shane-shell">
      <ShaneFestiveBackdrop />
      {justJoinedKey && <ConfettiBurst key={justJoinedKey} intensity="medium" />}

      {/* Warm Living-Room Top Header */}
      <header className="shane-topbar">
        <a
          href="/shanechristmas"
          className="shane-brand"
          onClick={(e) => {
            e.preventDefault();
            setActiveGameId(null);
          }}
        >
          <span className="shane-brand__emblem" aria-hidden="true">
            🎄
          </span>
          <span className="shane-brand__text">
            <strong>Christmas @ Shane Home</strong>
            <span>Home Party Arcade · 2026</span>
          </span>
        </a>

        <div className="shane-topbar__actions">
          {player && (
            <button
              type="button"
              className="shane-chip-btn"
              onClick={handleSwitchFriend}
              title="Let another friend enter their name & phone on this device"
            >
              <span>🔄 Switch Player</span>
            </button>
          )}
          <button
            type="button"
            className={`icon-round-btn shane-sound-btn${soundMuted ? '' : ' is-on'}`}
            aria-pressed={soundMuted}
            aria-label={soundMuted ? 'Unmute music and sound' : 'Mute music and sound'}
            onClick={() => setSoundMuted(toggleSoundMuted())}
          >
            {soundMuted ? <VolumeOffIcon size={18} /> : <VolumeOnIcon size={18} />}
          </button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="shane-main">
        {/* STEP 1: Name & Phone Registration Gate (Required Before Playing!) */}
        {!player ? (
          <section className="shane-gate-wrap stage-enter" aria-labelledby="shane-gate-heading">
            <div className="shane-hero-banner">
              <div className="shane-pill shane-pill--gold">
                <SparkleIcon size={13} />
                <span>Shane&apos;s Living Room Christmas Party</span>
              </div>
              <h1 id="shane-gate-heading" className="shane-hero-title">
                Christmas @ Shane Home
              </h1>
              <p className="shane-hero-sub">
                Enter your name &amp; mobile number below to unlock all 5 Christmas games, post scores onto the living-room TV leaderboard &amp; win #1!
              </p>

              {presentData && (
                <div className="shane-live-pills">
                  <span>👥 <b>{presentData.totalPlayers}</b> Players Joined</span>
                  <span>🎮 <b>{presentData.totalRuns}</b> Games Played</span>
                  {overallTop[0] && (
                    <span className="is-leader">
                      👑 Leading: <b>{overallTop[0].name}</b> ({overallTop[0].totalBestScore} pts)
                    </span>
                  )}
                </div>
              )}
            </div>

            <form className="shane-checkin-card" onSubmit={handleCheckInSubmit}>
              <h2 className="shane-checkin-card__title">✨ Player Check-In</h2>
              <p className="shane-checkin-card__hint">
                Takes 5 seconds — same number automatically loads your best scores anytime.
              </p>

              {regError && (
                <div className="alert-error" role="alert">
                  {regError}
                </div>
              )}

              <div className="shane-field">
                <label htmlFor="shane-name">Your Name</label>
                <input
                  id="shane-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  className="form-input shane-input"
                  placeholder="e.g. Sarah Lim"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                />
              </div>

              <div className="shane-field">
                <label htmlFor="shane-phone">Mobile / WhatsApp Number</label>
                <input
                  id="shane-phone"
                  type="tel"
                  required
                  minLength={5}
                  maxLength={30}
                  inputMode="tel"
                  autoComplete="tel"
                  className="form-input shane-input"
                  placeholder="e.g. 012-345 6789 or 8123 4567"
                  value={phoneDraft}
                  onChange={(e) => setPhoneDraft(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={regBusy}
                className="btn btn--primary btn--shimmer shane-enter-btn"
              >
                <span>{regBusy ? 'Checking In…' : '🎮 Enter & Play Now!'}</span>
              </button>
            </form>

            {overallTop.length > 0 && (
              <div className="shane-mini-standings">
                <div className="shane-mini-standings__head">
                  <strong>🏆 Current TV Top 3 Overall</strong>
                  <span>Beat them to take #1!</span>
                </div>
                <div className="shane-podium-list">
                  {overallTop.slice(0, 3).map((entry) => (
                    <div key={entry.playerId} className={`shane-podium-item is-rank-${entry.rank}`}>
                      <span className="shane-podium-item__rank">
                        {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : '🥉'}
                      </span>
                      <strong className="shane-podium-item__name">{entry.name}</strong>
                      <span className="shane-podium-item__score">{entry.totalBestScore} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : playingGame ? (
          /* STEP 3: Playing a Game inside Home Party GameShell */
          <div className="shane-game-wrap">
            <GameShell
              key={playingGame.id}
              game={playingGame}
              Playfield={PLAYFIELDS[playingGame.id]}
              claimToken={player.playerToken}
              guestName={player.name}
              passBest={player.bestScores?.[playingGame.id] ?? 0}
              volunteerName=""
              targetScore={18}
              homePartyMode={{
                playerToken: player.playerToken,
                startRun: handleStartShaneRun,
                finishRun: handleFinishShaneRun,
              }}
              onExit={() => {
                setActiveGameId(null);
                void refreshPresent();
              }}
              onSelectGame={(nextId) => setActiveGameId(nextId)}
              onClaim={() => {}}
              onOpenPass={() => setActiveGameId(null)}
              onRoundRecorded={() => {}}
            />
          </div>
        ) : (
          /* STEP 2: Cozy Home Arcade Lobby */
          <section className="shane-lobby stage-enter" aria-label="Shane Home Christmas Arcade">
            <div className="shane-player-hero">
              <div className="shane-player-hero__top">
                <span className="shane-pill shane-pill--gold">
                  <CrownIcon size={13} />
                  <span>Welcome, {player.name}!</span>
                </span>
                <button
                  type="button"
                  className="shane-board-trigger"
                  onClick={() => setFullBoardGame(ACTIVE_ARCADE_GAMES[0].id)}
                >
                  <TrophyBoardIcon size={14} />
                  <span>All Rankings</span>
                </button>
              </div>

              <h1 className="shane-player-hero__title">Pick a Game &amp; Climb the TV Board</h1>
              <p className="shane-player-hero__sub">
                Your highest score in each of the 5 games adds into your <strong>Total Overall Points</strong> on the living-room TV!
              </p>

              <div className="shane-scorecard">
                <div className="shane-scorecard__cell">
                  <span>Total Score</span>
                  <strong>{player.totalBestScore} pts</strong>
                </div>
                <div className="shane-scorecard__cell">
                  <span>TV Overall Rank</span>
                  <strong>{myOverall ? `#${myOverall.rank}` : 'Unranked'}</strong>
                </div>
                <div className="shane-scorecard__cell">
                  <span>Games Scored</span>
                  <strong>
                    {ACTIVE_ARCADE_GAMES.filter((g) => (player.bestScores?.[g.id] ?? 0) > 0).length}/
                    {ACTIVE_ARCADE_GAMES.length}
                  </strong>
                </div>
              </div>
            </div>

            {overallTop.length > 0 && (
              <div className="shane-mini-standings">
                <div className="shane-mini-standings__head">
                  <strong>👑 Grand Champions · Living Room TV</strong>
                  <span>{presentData?.totalPlayers ?? 0} friends joined</span>
                </div>
                <div className="shane-podium-list">
                  {overallTop.slice(0, 3).map((entry) => (
                    <div
                      key={entry.playerId}
                      className={`shane-podium-item is-rank-${entry.rank}${entry.isMe ? ' is-me' : ''}`}
                    >
                      <span className="shane-podium-item__rank">
                        {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : '🥉'}
                      </span>
                      <strong className="shane-podium-item__name">
                        {entry.isMe ? `${entry.name} (You)` : entry.name}
                      </strong>
                      <span className="shane-podium-item__score">{entry.totalBestScore} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <ul role="list" className="shane-game-grid">
              {ACTIVE_ARCADE_GAMES.map((game) => {
                const best = player.bestScores?.[game.id] ?? 0;
                const board = presentData?.games.find((b) => b.gameId === game.id);
                const leader = board?.top[0];
                const myRank = board?.me?.rank ?? null;
                const accent = SHANE_GAME_ACCENTS[game.id];

                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      className={`shane-game-card${myRank !== null && myRank <= 3 ? ` is-top-${myRank}` : ''}`}
                      style={{ '--card-glow': accent.glow } as React.CSSProperties}
                      onClick={() => setActiveGameId(game.id)}
                    >
                      <div
                        className="shane-game-card__icon"
                        style={{ background: accent.bg, color: accent.fg }}
                      >
                        <GameEmblem gameId={game.id} size={34} />
                      </div>

                      <div className="shane-game-card__body">
                        <div className="shane-game-card__title-row">
                          <h2>{game.title}</h2>
                          {myRank !== null && myRank <= 3 ? (
                            <span className={`podium-tier-tag podium-tier-tag--${myRank}`}>
                              <CrownIcon size={10} />
                              <span>#{myRank} HELD</span>
                            </span>
                          ) : (
                            <span className="shane-game-card__tag">
                              {accent.badge} · {game.durationLabel}
                            </span>
                          )}
                        </div>

                        <div className="shane-game-card__meta">
                          {leader ? (
                            <span className="shane-game-card__leader">
                              <CrownIcon size={12} />
                              <span>
                                #1 {leader.isMe ? 'You' : leader.name} · {leader.score} pts
                              </span>
                            </span>
                          ) : (
                            <span className="shane-game-card__open">✨ #1 Spot Open — Be First!</span>
                          )}
                          {best > 0 && (
                            <span className="shane-game-card__best">Your Best: {best}</span>
                          )}
                        </div>
                      </div>

                      <span className="shane-game-card__cta">
                        <span>{myRank === 1 ? 'Defend' : 'Play'}</span>
                        <PlayTriangleIcon size={11} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>

      <FullLeaderboardModal
        open={fullBoardGame !== null}
        initialGameId={fullBoardGame ?? ACTIVE_ARCADE_GAMES[0].id}
        claimToken={player?.playerToken}
        leaderboardScope="shane"
        summaryBoards={presentData?.games ?? null}
        onClose={() => setFullBoardGame(null)}
        onPlayGame={(nextId) => {
          setFullBoardGame(null);
          if (player) setActiveGameId(nextId);
        }}
      />
    </div>
  );
}
