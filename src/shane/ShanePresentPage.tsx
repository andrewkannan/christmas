import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ACTIVE_ARCADE_GAMES,
  GAME_LABELS_MAP,
  type ActiveGameId,
  type ShanePresentResponse,
} from '../types.ts';
import { fetchShanePresent } from '../lib/api.ts';
import { isSoundMuted, playArcadeTone, toggleSoundMuted } from '../lib/sound.ts';
import { ConfettiBurst } from '../components/ConfettiBurst.tsx';
import { GameEmblem, VolumeOffIcon, VolumeOnIcon } from '../components/Icons.tsx';
import { ShaneFestiveBackdrop } from './ShaneFestiveBackdrop.tsx';

const SHANE_GAME_GLOW: Record<ActiveGameId, string> = {
  'gift-breaker': '#f43f5e',
  'santa-dash': '#10b981',
  'present-drop': '#f59e0b',
  'gift-slash': '#a855f7',
  'candy-match': '#14b8a6',
};

interface TvCelebrationBanner {
  key: string;
  isNewLeader: boolean;
  headline: string;
  subline: string;
}

/** Custom rounded-dot Festive QR SVG with golden Christmas Starlight Tree centerpiece */
function HomePartyQrSvg({ url }: { url: string }) {
  const qrData = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const isDark = (r: number, c: number) => Boolean(data[r * size + c]);
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

    const center = (size - 1) / 2;
    const clearRadius = size * 0.17;
    const inCenterMedallion = (r: number, c: number) =>
      Math.hypot(r - center, c - center) <= clearRadius;

    const dots: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDark(r, c) || inFinder(r, c) || inCenterMedallion(r, c)) continue;
        dots.push({ x: c, y: r });
      }
    }
    return { size, dots };
  }, [url]);

  const quiet = 2.0;
  const total = qrData.size + quiet * 2;
  const finders: Array<[number, number]> = [
    [0, 0],
    [qrData.size - 7, 0],
    [0, qrData.size - 7],
  ];
  const mid = total / 2;
  const medallionR = qrData.size * 0.18;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="shane-tv-qr-img shane-tv-qr-svg"
      role="img"
      aria-label={`QR code linking to ${url}`}
    >
      <defs>
        <linearGradient id="shaneQrGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9f1239" />
          <stop offset="55%" stopColor="#7c2d12" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={total} height={total} rx={2.2} fill="#fffaf3" />

      <g transform={`translate(${quiet}, ${quiet})`}>
        {finders.map(([fx, fy], idx) => (
          <g key={idx} transform={`translate(${fx}, ${fy})`}>
            <rect
              x={0.45}
              y={0.45}
              width={6.1}
              height={6.1}
              rx={1.7}
              fill="none"
              stroke="#881337"
              strokeWidth={0.95}
            />
            <rect x={1.95} y={1.95} width={3.1} height={3.1} rx={0.95} fill="#b45309" />
          </g>
        ))}

        {qrData.dots.map((d, i) => (
          <circle key={i} cx={d.x + 0.5} cy={d.y + 0.5} r={0.42} fill="url(#shaneQrGrad)" />
        ))}
      </g>

      {/* Festive Golden Christmas Tree Medallion in center */}
      <circle cx={mid} cy={mid} r={medallionR} fill="#fffaf3" stroke="#f59e0b" strokeWidth={0.55} />
      <g
        transform={`translate(${mid - medallionR * 0.62}, ${mid - medallionR * 0.68}) scale(${
          (medallionR * 1.24) / 100
        })`}
      >
        <polygon points="50,6 54,18 66,18 56,25 60,37 50,29 40,37 44,25 34,18 46,18" fill="#f59e0b" />
        <polygon points="50,28 24,56 76,56" fill="#047857" />
        <polygon points="50,44 18,76 82,76" fill="#065f46" />
        <polygon points="50,62 12,92 88,92" fill="#047857" />
        <rect x="44" y="92" width="12" height="10" rx="2" fill="#92400e" />
        <circle cx="42" cy="52" r="3.5" fill="#fb7185" />
        <circle cx="59" cy="68" r="3.5" fill="#fde047" />
        <circle cx="36" cy="82" r="3.5" fill="#38bdf8" />
        <circle cx="66" cy="85" r="3.5" fill="#fb7185" />
      </g>
    </svg>
  );
}

export function ShanePresentPage() {
  const [data, setData] = useState<ShanePresentResponse | null>(null);
  const [syncOk, setSyncOk] = useState(true);
  const [soundMuted, setSoundMuted] = useState(() => isSoundMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [celebration, setCelebration] = useState<TvCelebrationBanner | null>(null);
  const [updatedGameId, setUpdatedGameId] = useState<ActiveGameId | null>(null);

  const baselineLoadedRef = useRef(false);
  const lastRunIdRef = useRef<string | null>(null);
  const lastLeaderIdRef = useRef<number | null>(null);

  const fallbackPlayUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/shanechristmas` : '';
  const playUrl = data?.shaneUrl || fallbackPlayUrl;

  const loadBoard = useCallback(async () => {
    try {
      const next = await fetchShanePresent();
      setData(next);
      setSyncOk(true);

      const newestRun = next.recentRuns[0] ?? null;
      const topLeader = next.overallTop[0] ?? null;

      if (!baselineLoadedRef.current) {
        baselineLoadedRef.current = true;
        lastRunIdRef.current = newestRun?.id ?? null;
        lastLeaderIdRef.current = topLeader?.playerId ?? null;
        return;
      }

      const leaderChanged =
        topLeader !== null &&
        lastLeaderIdRef.current !== null &&
        topLeader.playerId !== lastLeaderIdRef.current;

      if (newestRun && newestRun.id !== lastRunIdRef.current) {
        lastRunIdRef.current = newestRun.id;
        lastLeaderIdRef.current = topLeader?.playerId ?? lastLeaderIdRef.current;
        setUpdatedGameId(newestRun.gameId);

        if (leaderChanged && topLeader) {
          setCelebration({
            key: `lead-${newestRun.id}`,
            isNewLeader: true,
            headline: `👑 NEW #1 GRAND CHAMPION: ${topLeader.name}!`,
            subline: `Just surged to ${topLeader.totalBestScore} total pts via ${GAME_LABELS_MAP[newestRun.gameId] || newestRun.gameId}!`,
          });
        } else {
          setCelebration({
            key: `run-${newestRun.id}`,
            isNewLeader: false,
            headline: `🔥 ${newestRun.playerName} scored ${newestRun.score} pts!`,
            subline: `Fresh run on ${GAME_LABELS_MAP[newestRun.gameId] || newestRun.gameId}`,
          });
        }
        playArcadeTone('fanfare');
      } else if (leaderChanged && topLeader) {
        lastLeaderIdRef.current = topLeader.playerId;
      }
    } catch {
      setSyncOk(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
    const timer = window.setInterval(() => {
      void loadBoard();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loadBoard]);

  useEffect(() => {
    if (!celebration) return undefined;
    const t = window.setTimeout(() => {
      setCelebration(null);
      setUpdatedGameId(null);
    }, 5200);
    return () => window.clearTimeout(t);
  }, [celebration]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const overallTop = data?.overallTop ?? [];
  const podiumTop = overallTop.slice(0, 3);
  // Olympic arrangement on TV when 3+ leaders exist: [#2 Silver Left, #1 Gold Center Elevated, #3 Bronze Right]
  const podiumDisplay =
    podiumTop.length === 3 ? [podiumTop[1], podiumTop[0], podiumTop[2]] : podiumTop;
  const runnersUp = overallTop.slice(3, 8);
  const recentRuns = data?.recentRuns ?? [];

  return (
    <div className="shane-tv-shell">
      <ShaneFestiveBackdrop />

      {/* Celebratory Confetti & Sparkle Fireworks when a new score or #1 lands live */}
      {celebration && <ConfettiBurst key={celebration.key} intensity="high" />}

      {celebration && (
        <div
          className={`shane-tv-toast${celebration.isNewLeader ? ' is-crown' : ''}`}
          role="status"
          aria-live="polite"
        >
          <span className="shane-tv-toast__shine" aria-hidden="true" />
          <strong>{celebration.headline}</strong>
          <span>{celebration.subline}</span>
        </div>
      )}

      <div className="shane-tv-container">
        {/* Top TV Broadcast Bar */}
        <header className="shane-tv-header">
          <div className="shane-tv-brand">
            <span className="shane-tv-brand__tree" aria-hidden="true">
              🎄
            </span>
            <div>
              <span className="shane-tv-brand__eyebrow">
                ✨ MERRY CHRISTMAS · LIVE LIVING-ROOM PARTY
              </span>
              <h1 className="shane-tv-brand__title">
                Christmas @ Shane Home · Arcade Rankings
              </h1>
            </div>
          </div>

          <div className="shane-tv-stats">
            <div className="shane-tv-stat-pill">
              <span>Players Joined</span>
              <strong>{data?.totalPlayers ?? 0}</strong>
            </div>
            <div className="shane-tv-stat-pill">
              <span>Games Played</span>
              <strong>{data?.totalRuns ?? 0}</strong>
            </div>
            <button
              type="button"
              className="shane-tv-ctl-btn"
              aria-pressed={soundMuted}
              title={soundMuted ? 'Unmute live score chimes' : 'Mute live score chimes'}
              onClick={() => setSoundMuted(toggleSoundMuted())}
            >
              {soundMuted ? <VolumeOffIcon size={16} /> : <VolumeOnIcon size={16} />}
            </button>
            <button
              type="button"
              className="shane-tv-ctl-btn"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen TV mode'}
              onClick={toggleFullscreen}
            >
              <span>{isFullscreen ? '⤓' : '⛶'}</span>
            </button>
            <div className={`shane-tv-live-pill${syncOk ? ' is-live' : ' is-warn'}`}>
              <span className="shane-tv-live-dot" />
              <span>{syncOk ? 'LIVE · Auto-Sync' : 'Reconnecting…'}</span>
            </div>
          </div>
        </header>

        {/* Main 2-Column TV Layout: Left Luminous QR Portal + Right Live Magic Rankings */}
        <div className="shane-tv-grid">
          <aside className="shane-tv-qr-panel" aria-label="Scan QR code to join and play">
            <div className="shane-tv-qr-kicker">📱 JOIN ON YOUR PHONE</div>
            <h2 className="shane-tv-qr-heading">Scan to Play!</h2>

            <div className="shane-tv-qr-halo">
              <div className="shane-tv-qr-frame">
                {playUrl ? (
                  <HomePartyQrSvg url={playUrl} />
                ) : (
                  <div className="shane-tv-qr-loading">Generating QR…</div>
                )}
              </div>
            </div>

            <div className="shane-tv-steps">
              <div>
                <span>1</span>
                <strong>Scan this QR</strong>
              </div>
              <div>
                <span>2</span>
                <strong>Enter Name &amp; Phone</strong>
              </div>
              <div>
                <span>3</span>
                <strong>Play All 5 Games &amp; Win!</strong>
              </div>
            </div>

            <div className="shane-tv-url-pill">{playUrl.replace(/^https?:\/\//i, '')}</div>
          </aside>

          <section className="shane-tv-boards-col" aria-label="Live home party arcade leaderboards">
            {/* Overall Grand Champions Podium */}
            <div className="shane-tv-overall-card">
              <div className="shane-tv-section-head">
                <h2>👑 Overall Grand Champions (Combined 5-Game Total)</h2>
                <span>Highest total score takes the night!</span>
              </div>

              {overallTop.length === 0 ? (
                <div className="shane-tv-empty">
                  Scan the QR code to be the <strong>#1 Champion</strong> of Christmas @ Shane Home!
                </div>
              ) : (
                <>
                  <div
                    className={`shane-tv-podium${
                      podiumTop.length === 3 ? ' is-olympic' : ''
                    }`}
                  >
                    {podiumDisplay.map((entry) => (
                      <div
                        key={entry.playerId}
                        className={`shane-tv-podium-tile is-rank-${entry.rank}`}
                      >
                        <div className="shane-tv-podium-tile__shine" aria-hidden="true" />
                        {entry.rank === 1 && (
                          <div className="shane-tv-float-crown" aria-hidden="true">
                            👑
                          </div>
                        )}
                        <div className="shane-tv-podium-tile__badge">
                          {entry.rank === 1 ? '🥇 #1 CHAMPION' : entry.rank === 2 ? '🥈 #2' : '🥉 #3'}
                        </div>
                        <strong className="shane-tv-podium-tile__name">{entry.name}</strong>
                        <div className="shane-tv-podium-tile__score">
                          <b>{entry.totalBestScore}</b>
                          <small>
                            pts ({entry.gamesPlayed} {entry.gamesPlayed === 1 ? 'play' : 'plays'})
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>

                  {runnersUp.length > 0 && (
                    <div className="shane-tv-runners">
                      {runnersUp.map((entry) => (
                        <span key={entry.playerId} className="shane-tv-runner-chip">
                          <b>#{entry.rank}</b> {entry.name} · <strong>{entry.totalBestScore}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Individual Frosted Glass Top-3 Boards for All 5 Games */}
            <div className="shane-tv-games-grid">
              {ACTIVE_ARCADE_GAMES.map((game) => {
                const board = data?.games.find((b) => b.gameId === game.id);
                const topEntries = board?.top.slice(0, 3) ?? [];
                const glowHex = SHANE_GAME_GLOW[game.id];
                const isFresh = updatedGameId === game.id;

                return (
                  <article
                    key={game.id}
                    className={`shane-tv-game-card${isFresh ? ' is-fresh' : ''}`}
                    style={{ '--card-glow': glowHex } as React.CSSProperties}
                  >
                    <header className="shane-tv-game-card__head">
                      <span
                        className="shane-tv-game-card__icon"
                        style={{ background: game.accentBg, color: game.accentFg }}
                      >
                        <GameEmblem gameId={game.id} size={24} />
                      </span>
                      <div>
                        <h3>{game.title}</h3>
                        <small>{board?.totalPlayers ?? 0} ranked</small>
                      </div>
                    </header>

                    {topEntries.length === 0 ? (
                      <div className="shane-tv-game-empty">✨ Top spot open — play now!</div>
                    ) : (
                      <ol className="shane-tv-game-list">
                        {topEntries.map((item) => (
                          <li key={`${game.id}-${item.rank}`} className={`is-rank-${item.rank}`}>
                            <span className="shane-tv-game-rank">
                              {item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : '🥉'}
                            </span>
                            <span className="shane-tv-game-name">{item.name}</span>
                            <strong className="shane-tv-game-score">{item.score}</strong>
                          </li>
                        ))}
                      </ol>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Live Latest Plays Feed Bar */}
        <footer className="shane-tv-ticker" aria-label="Latest scores">
          <span className="shane-tv-ticker__label">⚡ LATEST SCORES</span>
          <div className="shane-tv-ticker__track">
            {recentRuns.length === 0 ? (
              <span className="shane-tv-ticker__item">
                Waiting for the first game run — scan the QR to start!
              </span>
            ) : (
              recentRuns.slice(0, 6).map((run) => (
                <span key={run.id} className="shane-tv-ticker__item">
                  🔥 <b>{run.playerName}</b> scored <strong>{run.score}</strong> in{' '}
                  {GAME_LABELS_MAP[run.gameId] || run.gameId}
                </span>
              ))
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
