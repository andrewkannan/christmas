import { useCallback, useEffect, useState } from 'react';
import type { HomeChurchAdminResponse } from '../types.ts';
import {
  deleteHomeChurchNewcomer,
  fetchHomeChurchAdminOverview,
} from '../lib/api.ts';

function sanitizeCsvValue(val: string): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminHomeChurchPanel({ isAdminUser }: { isAdminUser: boolean }) {
  const [data, setData] = useState<HomeChurchAdminResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const res = await fetchHomeChurchAdminOverview('selesajaya');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Home Church newcomers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDelete = async (id: number, guestName: string) => {
    if (!window.confirm(`Remove newcomer "${guestName}" from Selesa Jaya Home Church list?`)) {
      return;
    }
    setBusyId(id);
    setError('');
    try {
      const res = await deleteHomeChurchNewcomer(id);
      setData(res.overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove entry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (!data || data.newcomers.length === 0) return;
    const headers = ['No', 'Newcomer Name', 'Phone', 'Brought By', 'Registered At'];
    const rows = data.newcomers.map((n, idx) => [
      String(idx + 1),
      sanitizeCsvValue(n.name),
      sanitizeCsvValue(n.phone),
      sanitizeCsvValue(n.invitedBy),
      sanitizeCsvValue(new Date(n.createdAt).toLocaleString()),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'christmas-homechurch-selesajaya-newcomers.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card-panel admin-evang-panel">
      <div className="admin-evang-head">
        <div>
          <span className="eyebrow">Christmas @ Home Church · Selesa Jaya</span>
          <h2 className="section-title">🏠 Home Church Newcomers ({data?.totalCount ?? 0})</h2>
          <p className="muted-copy">
            Saturday, 12 Dec · 6.00 pm · Bro Mahendran &amp; Sis Jessica&apos;s place · Live list from{' '}
            <a href="/homechurchselesajaya" target="_blank" rel="noopener noreferrer">
              /homechurchselesajaya
            </a>
          </p>
        </div>
        <div className="admin-evang-actions">
          <a
            href="/homechurchselesajaya/poster"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--subtle btn--sm"
          >
            📲 QR Poster
          </a>
          <button
            type="button"
            className="btn btn--subtle btn--sm"
            onClick={handleExportCsv}
            disabled={!data || data.newcomers.length === 0}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => void loadData()}
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="muted-copy">Loading Selesa Jaya Home Church newcomers…</p>
      ) : !data || data.newcomers.length === 0 ? (
        <p className="muted-copy">
          No newcomers registered yet. Share the QR poster so Home Church members can sign in their guests tonight!
        </p>
      ) : (
        <div className="admin-evang-table-wrap">
          <table className="admin-evang-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Newcomer Name</th>
                <th>Phone</th>
                <th>Brought By</th>
                <th>Time</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.newcomers.map((n, idx) => (
                <tr key={n.id}>
                  <td>{idx + 1}</td>
                  <td>
                    <strong>{n.name}</strong>
                  </td>
                  <td>{n.phone}</td>
                  <td>{n.invitedBy}</td>
                  <td>{new Date(n.createdAt).toLocaleString()}</td>
                  <td>
                    <div className="admin-row-actions">
                      <a
                        href={n.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--primary btn--sm"
                      >
                        WhatsApp
                      </a>
                      {isAdminUser && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={busyId === n.id}
                          onClick={() => void handleDelete(n.id, n.name)}
                        >
                          {busyId === n.id ? '…' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
