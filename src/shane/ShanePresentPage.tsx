import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ACTIVE_ARCADE_GAMES,
  GAME_LABELS_MAP,
  type ShanePresentResponse,
} from '../types.ts';
import { fetchShanePresent } from '../lib/api.ts';
import { GameEmblem } from '../components/Icons.tsx';
import { ShaneFestiveBackdrop } from './ShaneFestiveBackdrop.tsx';

export function ShanePresentPage() {
  const [data, setData] = useState<ShanePresentResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [syncOk, setSyncOk] = useState(true);

  const fallbackPlayUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/shanechristmas` : '';
  const playUrl = data?.shaneUrl || fallbackPlayUrl;

  const loadBoard = useCallback(async () => {
    try {
      const next = await fetchShanePresent();
      setData(next);
      setSyncOk(true);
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
    if (!playUrl) return;
    let active = true;
    QRCode.toDataURL(playUrl, {
      width: 440,
      margin: 2,
      color: {
        dark: '#1c1218',
        light: '#fffaf0',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [playUrl]);

  const overallTop = data?.overallTop ?? [];
  const podiumTop = overallTop.slice(0, 3);
  const runnersUp = overallTop.slice(3, 8);
  const recentRuns = data?.recentRuns ?? [];

  return (
    <div className="shane-tv-shell">
      <ShaneFestiveBackdrop />

      <div className="shane-tv-container">
        {/* Top TV Broadcast Bar */}
        <header className="shane-tv-header">
          <div className="shane-tv-brand">
            <span className="shane-tv-brand__tree" aria-hidden="true">
              🎄
            </span>
            <div>
              <span className="shane-tv-brand__eyebrow">MERRY CHRISTMAS · LIVE LIVING-ROOM PARTY</span>
              <h1 className="shane-tv-brand__title">Christmas @ Shane Home · Arcade Rankings</h1>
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
            <div className={`shane-tv-live-pill${syncOk ? ' is-live' : ' is-warn'}`}>
              <span className="shane-tv-live-dot" />
              <span>{syncOk ? 'LIVE · Auto-Sync' : 'Reconnecting…'}</span>
            </div>
          </div>
        </header>

        {/* Main 2-Column TV Layout: Left QR Scanner + Right Live Rankings */}
        <div className="shane-tv-grid">
          <aside className="shane-tv-qr-panel" aria-label="Scan QR code to join and play">
            <div className="shane-tv-qr-kicker">📱 JOIN ON YOUR PHONE</div>
            <h2 className="shane-tv-qr-heading">Scan to Play!</h2>

            <div className="shane-tv-qr-frame">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code linking to ${playUrl}`}
                  className="shane-tv-qr-img"
                />
              ) : (
                <div className="shane-tv-qr-loading">Generating QR…</div>
              )}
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
            {/* Overall Grand Champions Leaderboard */}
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
                  <div className="shane-tv-podium">
                    {podiumTop.map((entry) => (
                      <div
                        key={entry.playerId}
                        className={`shane-tv-podium-tile is-rank-${entry.rank}`}
                      >
                        <div className="shane-tv-podium-tile__badge">
                          {entry.rank === 1 ? '🥇 #1' : entry.rank === 2 ? '🥈 #2' : '🥉 #3'}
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

            {/* Individual Top 3 Boards for All 5 Games */}
            <div className="shane-tv-games-grid">
              {ACTIVE_ARCADE_GAMES.map((game) => {
                const board = data?.games.find((b) => b.gameId === game.id);
                const topEntries = board?.top.slice(0, 3) ?? [];

                return (
                  <article key={game.id} className="shane-tv-game-card">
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
                      <div className="shane-tv-game-empty">Top spot open!</div>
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
