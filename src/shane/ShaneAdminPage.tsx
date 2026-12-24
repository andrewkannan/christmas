import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACTIVE_ARCADE_GAMES,
  GAME_LABELS_MAP,
  type ShaneAdminOverviewResponse,
  type ShanePlayerProfile,
  type TeamSessionUser,
} from '../types.ts';
import {
  deleteShaneAdminPlayer,
  fetchShaneAdminOverview,
  patchShaneAdminPlayer,
  resetShaneAdminData,
  logoutTeam,
} from '../lib/api.ts';
import { DownloadIcon, RefreshIcon, WhatsAppIcon } from '../components/Icons.tsx';
import { ShaneFestiveBackdrop } from './ShaneFestiveBackdrop.tsx';

interface ShaneAdminPageProps {
  currentUser: TeamSessionUser | null;
  onLoggedOut: () => void;
}

function buildShanePlayerWaUrl(player: ShanePlayerProfile): string {
  const digits = (player.normalizedPhone || player.phone || '').replace(/\D/g, '');
  const cleanDigits = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  const msg = encodeURIComponent(
    `Hi ${player.name}! 🎄✨\n\nThank you for celebrating Christmas @ Shane Home with us! It was awesome having you join the games (Total Score: ${player.totalBestScore} pts). Hope to catch up again soon! ❤️`
  );
  return cleanDigits ? `https://wa.me/${cleanDigits}?text=${msg}` : '';
}

export function ShaneAdminPage({ currentUser, onLoggedOut }: ShaneAdminPageProps) {
  const [overview, setOverview] = useState<ShaneAdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const next = await fetchShaneAdminOverview();
      setOverview(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Shane Christmas Admin data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = overview?.players ?? [];
    if (!q) return list;
    return list.filter((p) => {
      const hay = [p.name, p.phone, p.normalizedPhone, p.notes].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [overview?.players, search]);

  const handleSaveRow = async (p: ShanePlayerProfile) => {
    const nextName = (nameDrafts[p.id] ?? p.name).trim();
    const nextNotes = (noteDrafts[p.id] ?? p.notes).trim();
    if (nextName.length < 2) {
      setError('Player name must be at least 2 characters.');
      return;
    }
    setBusyId(p.id);
    setError('');
    setToast('');
    try {
      await patchShaneAdminPlayer(p.id, { name: nextName, notes: nextNotes });
      setNameDrafts((prev) => {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      });
      setNoteDrafts((prev) => {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      });
      await loadData();
      setToast(`Saved details for ${nextName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update player.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRow = async (p: ShanePlayerProfile) => {
    const ok = window.confirm(
      `Remove ${p.name} (${p.phone}) and all their scores from Christmas @ Shane Home?`
    );
    if (!ok) return;
    setBusyId(p.id);
    setError('');
    setToast('');
    try {
      await deleteShaneAdminPlayer(p.id);
      await loadData();
      setToast(`Removed ${p.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete player.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async (mode: 'scores_only' | 'all') => {
    const msg =
      mode === 'scores_only'
        ? 'Reset ALL leaderboard scores to 0 while keeping every guest name and phone number?'
        : 'Delete ALL Shane Home Christmas players, contacts, and scores? This cannot be undone.';
    if (!window.confirm(msg)) return;
    setResetBusy(true);
    setError('');
    setToast('');
    try {
      const res = await resetShaneAdminData(mode);
      setOverview(res.overview);
      setToast(
        mode === 'scores_only'
          ? 'Reset all game scores while keeping guest contacts.'
          : 'Cleared all Shane Home Christmas players and scores.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset Shane data.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleLogout = async () => {
    await logoutTeam().catch(() => {});
    onLoggedOut();
  };

  if (!isAdmin) {
    return (
      <div className="shane-shell">
        <ShaneFestiveBackdrop />
        <main className="shane-admin-wrap">
          <section className="card-panel shane-admin-panel">
            <h1 className="section-title">🔒 Host Admin Access Only</h1>
            <p className="muted-text">
              <code>/shanechristmasadmin</code> is restricted to main Admin access (`1225`) and kept completely separate from the Dec 24 church admin &amp; follow-up team list.
            </p>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => void handleLogout()}>
              Sign Out &amp; Enter Admin Passcode
            </button>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="shane-shell">
      <ShaneFestiveBackdrop />

      <main id="main-content" tabIndex={-1} className="shane-admin-wrap">
        <header className="shane-admin-hero">
          <div className="shane-admin-hero__top">
            <div>
              <span className="shane-pill shane-pill--gold">🎄 ISOLATED FROM DEC 24 CHURCH ADMIN</span>
              <h1 className="shane-admin-hero__title">Christmas @ Shane Home · Host Admin</h1>
              <p className="shane-admin-hero__sub">
                Private home party leaderboard, guest contact collector (names + phones), iPhone .vcf export &amp; live TV control.
              </p>
            </div>

            <div className="shane-admin-hero__actions">
              <a href="/shanechristmas" target="_blank" rel="noopener noreferrer" className="btn btn--subtle btn--sm">
                🎮 /shanechristmas
              </a>
              <a href="/shanechristmaspresent" target="_blank" rel="noopener noreferrer" className="btn btn--subtle btn--sm">
                📺 /shanechristmaspresent
              </a>
              <a href="/api/shane/admin/export.csv" className="btn btn--subtle btn--sm" download>
                <DownloadIcon size={14} />
                <span>CSV</span>
              </a>
              <a href="/api/shane/admin/export.vcf" className="btn btn--whatsapp btn--sm" download>
                <DownloadIcon size={14} />
                <span>iPhone .vcf</span>
              </a>
              <button type="button" className="btn btn--subtle btn--sm" onClick={() => void loadData()}>
                <RefreshIcon size={14} />
                <span>Refresh</span>
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void handleLogout()}>
                Sign Out
              </button>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="shane-admin-kpis">
            <div className="shane-admin-kpi">
              <span>Players &amp; Contacts</span>
              <strong>{overview?.stats.totalPlayers ?? 0}</strong>
            </div>
            <div className="shane-admin-kpi">
              <span>Games Played</span>
              <strong>{overview?.stats.totalRuns ?? 0}</strong>
            </div>
            <div className="shane-admin-kpi">
              <span>Overall #1 Leader</span>
              <strong>
                {overview?.stats.topPlayerName
                  ? `${overview.stats.topPlayerName} (${overview.stats.highestTotalScore})`
                  : '—'}
              </strong>
            </div>
            <div className="shane-admin-kpi">
              <span>Most Popular Game</span>
              <strong>
                {overview?.stats.mostPopularGameId
                  ? GAME_LABELS_MAP[overview.stats.mostPopularGameId]
                  : '—'}
              </strong>
            </div>
          </div>
        </header>

        {toast && (
          <div className="admin-save-feedback" role="status" aria-live="polite">
            {toast}
          </div>
        )}
        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        {/* Overall Leaderboard Snapshot */}
        {overview && overview.overallStandings.length > 0 && (
          <section className="card-panel shane-admin-panel">
            <h2 className="section-title">🏆 Live Overall Party Standings</h2>
            <div className="shane-admin-standings">
              {overview.overallStandings.slice(0, 10).map((entry) => (
                <div key={entry.playerId} className={`shane-admin-standing-chip is-rank-${entry.rank}`}>
                  <span>
                    {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`}
                  </span>
                  <strong>{entry.name}</strong>
                  <b>{entry.totalBestScore} pts</b>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Full Player Contacts & Score Breakdown Table */}
        <section className="card-panel shane-admin-panel" aria-labelledby="shane-players-heading">
          <div className="shane-admin-table-head">
            <div>
              <h2 id="shane-players-heading" className="section-title">
                👥 Home Party Guests &amp; Contacts ({filteredPlayers.length})
              </h2>
              <p className="muted-text">
                Every friend who enters their name and mobile number before playing appears here with their best scores across all 5 games.
              </p>
            </div>
            <input
              type="search"
              className="form-input adm-tr-search"
              placeholder="Search guest name, phone, or notes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="admin-empty-state" role="status">Loading Shane Home Christmas contacts…</div>
          ) : filteredPlayers.length === 0 ? (
            <div className="admin-empty-state" role="status">
              <strong>No players yet.</strong>
              <span>Put `/shanechristmaspresent` on the TV or share `/shanechristmas` to get guests started!</span>
            </div>
          ) : (
            <div className="adm-tr-table-wrap">
              <table className="adm-tr-table shane-admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Guest Name</th>
                    <th>Mobile / WhatsApp</th>
                    <th>Total Pts</th>
                    <th>Game High Scores</th>
                    <th>Remarks</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.map((p, idx) => {
                    const nameVal = nameDrafts[p.id] ?? p.name;
                    const noteVal = noteDrafts[p.id] ?? p.notes;
                    const isDirty = nameVal.trim() !== p.name || noteVal.trim() !== p.notes;
                    const isBusy = busyId === p.id;
                    const waUrl = buildShanePlayerWaUrl(p);
                    const telDigits = (p.normalizedPhone || p.phone).replace(/\D/g, '');

                    return (
                      <tr key={p.id} className={isDirty ? 'is-dirty' : ''}>
                        <td className="adm-tr-col-num">{idx + 1}</td>
                        <td>
                          <input
                            type="text"
                            className="form-input adm-tr-cell-input"
                            aria-label={`Name for player ${p.name}`}
                            value={nameVal}
                            disabled={isBusy}
                            onChange={(e) =>
                              setNameDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                          />
                        </td>
                        <td>
                          <div className="shane-admin-phone-cell">
                            <a href={telDigits ? `tel:+${telDigits}` : undefined} className="adm-tr-phone-link">
                              📞 +{p.normalizedPhone || p.phone}
                            </a>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn--whatsapp btn--sm shane-wa-mini"
                              >
                                <WhatsAppIcon size={13} />
                                <span>WA</span>
                              </a>
                            )}
                          </div>
                        </td>
                        <td>
                          <strong className="shane-total-badge">{p.totalBestScore} pts</strong>
                          <div className="muted-text" style={{ fontSize: '0.72rem' }}>
                            {p.gamesPlayedCount} {p.gamesPlayedCount === 1 ? 'run' : 'runs'}
                          </div>
                        </td>
                        <td>
                          <div className="shane-score-pills">
                            {ACTIVE_ARCADE_GAMES.map((g) => {
                              const sc = p.bestScores[g.id] ?? 0;
                              return (
                                <span
                                  key={g.id}
                                  className={`shane-score-pill${sc > 0 ? ' is-scored' : ''}`}
                                  title={g.title}
                                >
                                  {g.shortTag}: <b>{sc}</b>
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="form-input adm-tr-cell-input"
                            placeholder="Add note / prize…"
                            value={noteVal}
                            disabled={isBusy}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                          />
                        </td>
                        <td>
                          <div className="adm-tr-row-actions">
                            <button
                              type="button"
                              disabled={isBusy || !isDirty}
                              className={`btn btn--sm ${isDirty ? 'btn--primary' : 'btn--subtle'}`}
                              onClick={() => void handleSaveRow(p)}
                            >
                              {isDirty ? '💾 Save' : '✓ Saved'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn--ghost btn--sm adm-tr-remove-btn"
                              onClick={() => void handleDeleteRow(p)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Host Reset Controls */}
          <div className="shane-admin-reset-row">
            <button
              type="button"
              disabled={resetBusy}
              className="btn btn--subtle btn--sm"
              onClick={() => void handleReset('scores_only')}
            >
              🔄 Reset Scores Only (Keep Guests)
            </button>
            <button
              type="button"
              disabled={resetBusy}
              className="btn btn--ghost btn--sm adm-tr-remove-btn"
              onClick={() => void handleReset('all')}
            >
              🗑 Reset All Guests &amp; Scores
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
