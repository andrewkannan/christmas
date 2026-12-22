import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GUEST_AGE_CATEGORIES,
  parseGuestCategories,
  type ComeAttendeeRecord,
  type ComeOverviewResponse,
  type GuestAgeCategory,
  type TeamSessionUser,
} from '../types.ts';
import {
  fetchComeOverview,
  logoutTeam,
  patchComeRecord,
  submitComeWalkIn,
} from '../lib/api.ts';
import { formatPhoneWithPrefix, normalizeDialDigits } from '../lib/phoneFormat.ts';

interface ComeCheckInPageProps {
  currentUser: TeamSessionUser | null;
  onLoggedOut: () => void;
}

type ComeFilter =
  | 'all'
  | 'arriving'
  | 'checked_in'
  | 'untagged'
  | 'members'
  | 'guests'
  | 'walkins'
  | 'transport';

function formatTimeShort(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-MY', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

function getRoleMeta(record: ComeAttendeeRecord): { label: string; tone: string } {
  if (record.isWalkIn) return { label: 'Walk-In', tone: 'walkin' };
  if (record.personType === 'church_member') return { label: 'Member', tone: 'member' };
  if (record.personType === 'invited_guest') return { label: 'Invited Guest', tone: 'invited' };
  if (record.source === 'arcade') return { label: 'Arcade Guest', tone: 'arcade' };
  return { label: 'Direct Guest', tone: 'direct' };
}

function hasLifeCategoryTag(raw: string | undefined): boolean {
  return parseGuestCategories(raw).some(
    (c) => c !== 'church_member_tag' && c !== 'newcomer' && c !== 'visitor'
  );
}

function getCategoryMetaList(raw: string | undefined) {
  return parseGuestCategories(raw)
    .map((val) => GUEST_AGE_CATEGORIES.find((c) => c.value === val))
    .filter((c): c is (typeof GUEST_AGE_CATEGORIES)[number] => Boolean(c));
}

function formatCategorySummary(raw: string | undefined): string {
  return getCategoryMetaList(raw)
    .map((c) => c.shortLabel)
    .join(', ');
}

interface CategoryPickerProps {
  values: GuestAgeCategory[];
  onChange: (next: GuestAgeCategory[]) => void;
  idPrefix: string;
}

function CategoryPicker({ values, onChange, idPrefix }: CategoryPickerProps) {
  const toggle = (val: GuestAgeCategory) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };
  const statusItems = GUEST_AGE_CATEGORIES.filter((c) => c.group === 'status');
  const lifeItems = GUEST_AGE_CATEGORIES.filter((c) => c.group === 'life');
  const statusSelectedCount = statusItems.filter((c) => values.includes(c.value)).length;
  const lifeSelectedCount = lifeItems.filter((c) => values.includes(c.value)).length;

  return (
    <div className="come-tag-panels">
      <div className="come-tag-panel">
        <span className="come-field-label">
          Guest Status{statusSelectedCount > 0 ? ` · ${statusSelectedCount} selected` : ''}
        </span>
        <div className="come-status-grid" role="group" aria-label="Guest status">
          {statusItems.map((cat) => {
            const active = values.includes(cat.value);
            return (
              <button
                key={cat.value}
                id={`${idPrefix}-${cat.value}`}
                type="button"
                className={`come-cat-chip come-cat-chip--status come-tag--${cat.value} ${active ? 'is-selected' : ''}`}
                aria-pressed={active}
                onClick={() => toggle(cat.value)}
              >
                <span className="come-cat-chip__emoji" aria-hidden="true">
                  {cat.emoji}
                </span>
                <span className="come-cat-chip__text">
                  <strong>{cat.shortLabel}</strong>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="come-tag-panel">
        <span className="come-field-label">
          Category (Tap 1 or more{lifeSelectedCount > 0 ? ` · ${lifeSelectedCount} selected` : ''})
        </span>
        <div className="come-cat-grid" role="group" aria-label="Life stage and family categories">
          {lifeItems.map((cat) => {
            const active = values.includes(cat.value);
            return (
              <button
                key={cat.value}
                id={`${idPrefix}-${cat.value}`}
                type="button"
                className={`come-cat-chip come-tag--${cat.value} ${active ? 'is-selected' : ''}`}
                aria-pressed={active}
                onClick={() => toggle(cat.value)}
              >
                <span className="come-cat-chip__emoji" aria-hidden="true">
                  {cat.emoji}
                </span>
                <span className="come-cat-chip__text">
                  <strong>{cat.shortLabel}</strong>
                  {cat.sub && <small>{cat.sub}</small>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SearchableComboProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: string[];
  placeholder: string;
  id: string;
}

function SearchableCombo({
  label,
  value,
  onChange,
  options,
  placeholder,
  id,
}: SearchableComboProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options.slice(0, 14);
    const starts: string[] = [];
    const contains: string[] = [];
    for (const opt of options) {
      const lower = opt.toLowerCase();
      if (lower.startsWith(q)) starts.push(opt);
      else if (lower.includes(q)) contains.push(opt);
      if (starts.length + contains.length >= 16) break;
    }
    return [...starts, ...contains].slice(0, 14);
  }, [options, value]);

  return (
    <div className="come-combo" ref={wrapRef}>
      <label className="come-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="come-combo__input-wrap">
        <input
          id={id}
          type="text"
          className="come-input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
        />
        {value && (
          <button
            type="button"
            className="come-combo__clear"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
          >
            ×
          </button>
        )}
      </div>
      {open && filtered.length > 0 && (
        <ul className="come-combo__menu" role="listbox" aria-label={`${label} suggestions`}>
          {filtered.map((opt) => (
            <li key={opt}>
              <button
                type="button"
                className={`come-combo__option ${opt.toLowerCase() === value.trim().toLowerCase() ? 'is-selected' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setOpen(false);
                }}
              >
                {opt}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ComeCheckInPage({ currentUser, onLoggedOut }: ComeCheckInPageProps) {
  const [data, setData] = useState<ComeOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ComeFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Lightning-speed Tap-to-Open Profile & Tag Pop-Up Sheet
  const [profileRecord, setProfileRecord] = useState<ComeAttendeeRecord | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileDraft, setProfileDraft] = useState<{
    name: string;
    phone: string;
    seats: number;
    categories: GuestAgeCategory[];
    location: string;
    invitedBy: string;
    notes: string;
  }>({
    name: '',
    phone: '',
    seats: 1,
    categories: [],
    location: '',
    invitedBy: '',
    notes: '',
  });

  // Fast Walk-In Modal
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [walkInError, setWalkInError] = useState('');
  const [walkInDraft, setWalkInDraft] = useState<{
    name: string;
    phone: string;
    seats: number;
    categories: GuestAgeCategory[];
    location: string;
    invitedBy: string;
    notes: string;
    attended: boolean;
  }>({
    name: '',
    phone: '',
    seats: 1,
    categories: [],
    location: '',
    invitedBy: '',
    notes: '',
    attended: true,
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await fetchComeOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load check-in list.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    const interval = window.setInterval(() => {
      void loadData(true);
    }, 30000);
    return () => {
      window.clearInterval(interval);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadData]);

  // Escape key closes pop-up sheet or walk-in modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (profileRecord) setProfileRecord(null);
        else if (walkInOpen) setWalkInOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profileRecord, walkInOpen]);

  const openProfileSheet = useCallback((rec: ComeAttendeeRecord) => {
    setProfileRecord(rec);
    setProfileError('');
    setProfileDraft({
      name: rec.name,
      phone: formatPhoneWithPrefix(rec.phone, rec.normalizedPhone, 'jb') || rec.phone,
      seats: rec.seats,
      categories: parseGuestCategories(rec.category),
      location: rec.location,
      invitedBy: rec.invitedBy,
      notes: rec.notes,
    });
  }, []);

  const openWalkInModal = useCallback(() => {
    const q = search.trim();
    const looksLikePhone = q.length >= 4 && /^\+?\d[\d\s-]*$/.test(q);
    setWalkInDraft({
      name: looksLikePhone ? '' : q,
      phone: looksLikePhone ? q : '',
      seats: 1,
      categories: ['newcomer'],
      location: '',
      invitedBy: '',
      notes: '',
      attended: true,
    });
    setWalkInError('');
    setWalkInOpen(true);
  }, [search]);

  const handleToggleAttended = async (rec: ComeAttendeeRecord) => {
    const nextAttended = !rec.attended;
    setBusyUid(rec.uid);
    try {
      const res = await patchComeRecord(rec.source, rec.recordId, { attended: nextAttended });
      setData(res.overview);
      showToast(
        nextAttended
          ? `✅ ${rec.name} checked in (${res.record.seats} ${res.record.seats === 1 ? 'seat' : 'seats'})`
          : `↩️ ${rec.name} marked arriving`
      );
    } catch (err) {
      showToast(`⚠️ ${err instanceof Error ? err.message : 'Update failed'}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleAdjustSeats = async (rec: ComeAttendeeRecord, delta: number) => {
    const nextSeats = Math.min(50, Math.max(1, rec.seats + delta));
    if (nextSeats === rec.seats) return;
    setBusyUid(rec.uid);
    try {
      const res = await patchComeRecord(rec.source, rec.recordId, { seats: nextSeats });
      setData(res.overview);
      showToast(`💺 ${rec.name}: ${nextSeats} ${nextSeats === 1 ? 'seat' : 'seats'}`);
    } catch (err) {
      showToast(`⚠️ ${err instanceof Error ? err.message : 'Seat update failed'}`);
    } finally {
      setBusyUid(null);
    }
  };

  const submitProfileSheet = async (markAttended?: boolean) => {
    if (!profileRecord) return;
    if (profileDraft.name.trim().length < 2) {
      setProfileError('Name must be at least 2 characters.');
      return;
    }
    setProfileError('');
    setProfileSaving(true);
    try {
      const res = await patchComeRecord(profileRecord.source, profileRecord.recordId, {
        name: profileDraft.name.trim(),
        phone: profileDraft.phone.trim(),
        seats: profileDraft.seats,
        category: profileDraft.categories.join(','),
        location: profileDraft.location.trim(),
        invitedBy: profileDraft.invitedBy.trim(),
        notes: profileDraft.notes.trim(),
        ...(markAttended !== undefined ? { attended: markAttended } : {}),
      });
      setData(res.overview);
      setProfileRecord(null);
      const catLabel = formatCategorySummary(res.record.category);
      const catSuffix = catLabel ? ` · ${catLabel}` : '';
      showToast(
        markAttended === true
          ? `✅ ${res.record.name} checked in${catSuffix}`
          : markAttended === false
            ? `↩️ ${res.record.name} marked arriving`
            : `💾 Saved ${res.record.name}${catSuffix}`
      );
      searchInputRef.current?.focus();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalkInError('');
    if (walkInDraft.name.trim().length < 2) {
      setWalkInError('Please enter guest name (at least 2 characters).');
      return;
    }
    if (walkInDraft.phone.replace(/\D/g, '').length < 7) {
      setWalkInError('Please enter a valid phone number.');
      return;
    }
    setWalkInSubmitting(true);
    try {
      const res = await submitComeWalkIn({
        name: walkInDraft.name.trim(),
        phone: walkInDraft.phone.trim(),
        seats: walkInDraft.seats,
        category: walkInDraft.categories.join(','),
        location: walkInDraft.location.trim(),
        invitedBy: walkInDraft.invitedBy.trim(),
        notes: walkInDraft.notes.trim(),
        attended: walkInDraft.attended,
      });
      setData(res.overview);
      setWalkInOpen(false);
      setSearch('');
      const catLabel = formatCategorySummary(res.record.category);
      showToast(
        res.created
          ? `🎉 ${res.record.name} added${res.record.attended ? ' & checked in' : ''}${catLabel ? ` · ${catLabel}` : ''}`
          : `✅ Updated ${res.record.name}${res.record.attended ? ' & checked in' : ''}${catLabel ? ` · ${catLabel}` : ''}`
      );
      searchInputRef.current?.focus();
    } catch (err) {
      setWalkInError(err instanceof Error ? err.message : 'Could not save walk-in guest.');
    } finally {
      setWalkInSubmitting(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const records = data?.records ?? [];
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    return records
      .filter((r) => {
        if (filter === 'arriving' && r.attended) return false;
        if (filter === 'checked_in' && !r.attended) return false;
        if (filter === 'untagged' && hasLifeCategoryTag(r.category)) return false;
        if (filter === 'members' && r.personType !== 'church_member') return false;
        if (filter === 'guests' && r.personType === 'church_member') return false;
        if (filter === 'walkins' && !r.isWalkIn) return false;
        if (filter === 'transport' && !r.needsTransport) return false;

        if (!q) return true;
        if (r.name.toLowerCase().includes(q)) return true;
        if (r.code.toLowerCase().includes(q)) return true;
        if (r.invitedBy.toLowerCase().includes(q)) return true;
        if (r.location.toLowerCase().includes(q)) return true;
        if (r.notes.toLowerCase().includes(q)) return true;
        const catList = getCategoryMetaList(r.category);
        if (
          catList.some(
            (c) => c.label.toLowerCase().includes(q) || c.shortLabel.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (r.checkedInBy && r.checkedInBy.toLowerCase().includes(q)) return true;
        if (r.assignedToName && r.assignedToName.toLowerCase().includes(q)) return true;
        if (qDigits.length >= 3) {
          const phoneDigits = normalizeDialDigits(r.phone, r.normalizedPhone, 'jb');
          if (phoneDigits.includes(qDigits) || r.phone.replace(/\D/g, '').includes(qDigits)) {
            return true;
          }
        }
        return false;
      })
      .sort((a, b) => {
        if (filter === 'checked_in') {
          return (b.attendedAt || '').localeCompare(a.attendedAt || '');
        }
        if (a.attended !== b.attended) {
          return a.attended ? 1 : -1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [data, filter, search]);

  const stats = data?.stats;
  const targetDenominator = Math.max(
    1,
    stats?.expectedComingSeats || stats?.totalReservedSeats || 1
  );
  const progressPct = Math.min(
    100,
    Math.round(((stats?.checkedInSeats ?? 0) / targetDenominator) * 100)
  );

  const filterCounts = useMemo(() => {
    const records = data?.records ?? [];
    return {
      all: records.length,
      arriving: records.filter((r) => !r.attended).length,
      checked_in: records.filter((r) => r.attended).length,
      untagged: records.filter((r) => !hasLifeCategoryTag(r.category)).length,
      members: records.filter((r) => r.personType === 'church_member').length,
      guests: records.filter((r) => r.personType !== 'church_member').length,
      walkins: records.filter((r) => r.isWalkIn).length,
      transport: records.filter((r) => r.needsTransport).length,
    };
  }, [data]);

  const handleSignOut = async () => {
    await logoutTeam();
    onLoggedOut();
  };

  if (currentUser?.role === 'sg_admin') {
    return (
      <div className="come-shell">
        <div className="come-error-card">
          <h1>JB Door Check-In Only</h1>
          <p>This station is for the Johor Bahru Christmas Eve crew.</p>
          <button type="button" className="come-btn come-btn--primary" onClick={handleSignOut}>
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="come-shell">
      {/* Header & Live Headcount Banner */}
      <header className="come-hero">
        <div className="come-lights" aria-hidden="true">
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} className={`come-bulb come-bulb--${i % 4}`} />
          ))}
        </div>
        <div className="come-snow" aria-hidden="true">
          {['❄', '✦', '·', '❄', '✧', '·', '✦', '❄'].map((g, i) => (
            <span key={i} className={`come-flake come-flake--${i}`}>
              {g}
            </span>
          ))}
        </div>
        <div className="come-hero__top">
          <div className="come-brand">
            <img src="/favicon.svg" alt="" width="34" height="34" className="come-brand__logo" />
            <div>
              <div className="come-brand__kicker">CCCJB Bilingual · 24 Dec Door Station</div>
              <h1 className="come-brand__title">Check-In &amp; Headcount</h1>
            </div>
          </div>
          <div className="come-hero__actions">
            {currentUser?.name && <span className="come-crew-chip">{currentUser.name}</span>}
            <button
              type="button"
              className="come-icon-btn"
              onClick={() => void loadData(false)}
              disabled={loading}
              aria-label="Refresh attendance"
              title="Refresh"
            >
              ↻
            </button>
            <button
              type="button"
              className="come-icon-btn come-icon-btn--text"
              onClick={handleSignOut}
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="come-headcount">
          <div className="come-headcount__main">
            <div>
              <div className="come-headcount__label">Checked In Now (JB Seats)</div>
              <div className="come-headcount__value">
                <span>{stats?.checkedInSeats ?? 0}</span>
                <span className="come-headcount__of">
                  / {stats?.expectedComingSeats ?? 0} expected ({stats?.totalReservedSeats ?? 0}{' '}
                  reserved)
                </span>
              </div>
            </div>
            <div className="come-headcount__pct">{progressPct}%</div>
          </div>
          <div className="come-progress-track" aria-hidden="true">
            <div className="come-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="come-kpi-row">
            <div className="come-kpi">
              <span className="come-kpi__label">Members</span>
              <span className="come-kpi__val">
                {stats?.membersInSeats ?? 0}
                <small> / {stats?.membersTotalSeats ?? 0}</small>
              </span>
            </div>
            <div className="come-kpi">
              <span className="come-kpi__label">Invited</span>
              <span className="come-kpi__val">
                {stats?.invitedInSeats ?? 0}
                <small> / {stats?.invitedTotalSeats ?? 0}</small>
              </span>
            </div>
            <div className="come-kpi">
              <span className="come-kpi__label">Direct &amp; Arcade</span>
              <span className="come-kpi__val">
                {stats?.directInSeats ?? 0}
                <small> / {stats?.directTotalSeats ?? 0}</small>
              </span>
            </div>
            <div className="come-kpi come-kpi--gold">
              <span className="come-kpi__label">Walk-Ins / Tagged</span>
              <span className="come-kpi__val">
                {stats?.walkInsInSeats ?? 0}
                <small> · {stats?.taggedRecords ?? 0} tagged</small>
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Sticky Search & Walk-In Bar */}
      <div className="come-toolbar">
        <div className="come-search-row">
          <div className="come-search-wrap">
            <span className="come-search-icon" aria-hidden="true">
              ⌕
            </span>
            <input
              ref={searchInputRef}
              type="search"
              className="come-search-input"
              placeholder="Search name, phone, area, category, or inviter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
            />
            {search && (
              <button
                type="button"
                className="come-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearch('');
                  searchInputRef.current?.focus();
                }}
              >
                ×
              </button>
            )}
          </div>
          <button
            type="button"
            className="come-btn come-btn--walkin"
            onClick={openWalkInModal}
          >
            <span className="come-btn__full">+ New Walk-In</span>
            <span className="come-btn__short">+ Walk-In</span>
          </button>
        </div>

        <div className="come-filter-pills" role="tablist" aria-label="Filter attendees">
          {(
            [
              ['all', `All (${filterCounts.all})`],
              ['arriving', `⏳ Arriving (${filterCounts.arriving})`],
              ['checked_in', `✅ Checked In (${filterCounts.checked_in})`],
              ['untagged', `🏷️ Untagged (${filterCounts.untagged})`],
              ['members', `Members (${filterCounts.members})`],
              ['guests', `Guests (${filterCounts.guests})`],
              ['walkins', `Walk-Ins (${filterCounts.walkins})`],
              ['transport', `Transport (${filterCounts.transport})`],
            ] as Array<[ComeFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`come-pill ${filter === key ? 'is-active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main List */}
      <div className="come-body">
        {error && (
          <div className="come-alert come-alert--error">
            <span>{error}</span>
            <button
              type="button"
              className="come-btn come-btn--ghost"
              onClick={() => void loadData(false)}
            >
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="come-empty">Loading JB guest list…</div>
        ) : filteredRecords.length === 0 ? (
          <div className="come-empty">
            <div className="come-empty__title">No matching record found</div>
            <p className="come-empty__sub">
              {search.trim()
                ? `Register "${search.trim()}" as a fast walk-in guest?`
                : 'Try changing the filter or add a new walk-in guest.'}
            </p>
            <button type="button" className="come-btn come-btn--walkin" onClick={openWalkInModal}>
              + Register Walk-In
            </button>
          </div>
        ) : (
          <div className="come-list">
            {filteredRecords.map((rec) => {
              const role = getRoleMeta(rec);
              const catList = getCategoryMetaList(rec.category);
              const displayPhone = formatPhoneWithPrefix(rec.phone, rec.normalizedPhone, 'jb');
              const dialDigits = normalizeDialDigits(rec.phone, rec.normalizedPhone, 'jb');
              const isBusy = busyUid === rec.uid;

              return (
                <article
                  key={rec.uid}
                  className={`come-card ${rec.attended ? 'is-checked-in' : ''}`}
                >
                  <div className="come-card__top">
                    {/* Tap anywhere on profile info to open lightning-speed tag & edit pop-up */}
                    <div
                      className="come-card__info come-card__info--tap"
                      role="button"
                      tabIndex={0}
                      aria-label={`Open profile and tag ${rec.name}`}
                      onClick={() => openProfileSheet(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProfileSheet(rec);
                        }
                      }}
                    >
                      <div className="come-card__badges">
                        <span className={`come-badge come-badge--${role.tone}`}>{role.label}</span>
                        {catList.map((cat) => (
                          <span
                            key={cat.value}
                            className={`come-badge come-badge--cat come-tag--${cat.value}`}
                          >
                            {cat.emoji} {cat.shortLabel}
                          </span>
                        ))}
                        {!hasLifeCategoryTag(rec.category) && (
                          <span className="come-badge come-badge--untagged">+ Tag</span>
                        )}
                        {rec.needsTransport && (
                          <span className="come-badge come-badge--transport">🚐 Transport</span>
                        )}
                        {rec.attended && (rec.attendedAt || rec.checkedInBy) && (
                          <span className="come-badge come-badge--time">
                            In {formatTimeShort(rec.attendedAt)}
                            {rec.checkedInBy ? ` · ${rec.checkedInBy}` : ''}
                          </span>
                        )}
                      </div>
                      <h2 className="come-card__name">{rec.name}</h2>
                      <div className="come-card__meta">
                        {displayPhone ? (
                          <a
                            href={`tel:+${dialDigits}`}
                            className="come-card__phone"
                            onClick={(e) => e.stopPropagation()}
                          >
                            📞 {displayPhone}
                          </a>
                        ) : (
                          <span className="come-muted">No phone</span>
                        )}
                        {rec.code && <span className="come-card__code">{rec.code}</span>}
                      </div>
                      <div className="come-card__chips">
                        {rec.location && (
                          <span className="come-meta-chip">📍 {rec.location}</span>
                        )}
                        {rec.assignedToName && (
                          <span className="come-meta-chip come-meta-chip--fu">
                            👤 Follow-Up: {rec.assignedToName}
                          </span>
                        )}
                        {rec.invitedBy && (
                          <span className="come-meta-chip">🤝 {rec.invitedBy}</span>
                        )}
                      </div>
                      {rec.notes && <p className="come-card__notes">📝 {rec.notes}</p>}
                    </div>

                    <div className="come-card__controls">
                      <div className="come-stepper" aria-label={`Seats for ${rec.name}`}>
                        <button
                          type="button"
                          className="come-stepper__btn"
                          disabled={isBusy || rec.seats <= 1}
                          onClick={() => void handleAdjustSeats(rec, -1)}
                          aria-label="Decrease seats"
                        >
                          −
                        </button>
                        <span className="come-stepper__val">
                          <strong>{rec.seats}</strong>
                          <small>{rec.seats === 1 ? 'seat' : 'seats'}</small>
                        </span>
                        <button
                          type="button"
                          className="come-stepper__btn"
                          disabled={isBusy || rec.seats >= 50}
                          onClick={() => void handleAdjustSeats(rec, 1)}
                          aria-label="Increase seats"
                        >
                          +
                        </button>
                      </div>

                      <div className="come-card__btn-row">
                        <button
                          type="button"
                          className={`come-checkin-btn ${rec.attended ? 'is-in' : ''}`}
                          disabled={isBusy}
                          onClick={() => void handleToggleAttended(rec)}
                        >
                          {rec.attended ? '✓ Checked In' : 'Check In'}
                        </button>
                        <button
                          type="button"
                          className="come-edit-btn"
                          onClick={() => openProfileSheet(rec)}
                        >
                          Tag / Edit
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightning-Speed Profile Tag & Update Pop-Up Sheet */}
      {profileRecord && (
        <div
          className="come-modal-backdrop come-modal-backdrop--sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileRecord(null);
          }}
        >
          <form
            className="come-modal come-sheet"
            onSubmit={(e) => {
              e.preventDefault();
              void submitProfileSheet(profileRecord.attended ? undefined : true);
            }}
          >
            <div className="come-modal__head">
              <div className="come-sheet__title-wrap">
                <div className="come-card__badges">
                  <span className={`come-badge come-badge--${getRoleMeta(profileRecord).tone}`}>
                    {getRoleMeta(profileRecord).label}
                  </span>
                  {profileRecord.assignedToName && (
                    <span className="come-badge come-badge--fu">
                      👤 Follow-Up: {profileRecord.assignedToName}
                    </span>
                  )}
                  {profileRecord.attended && (
                    <span className="come-badge come-badge--time">
                      ✓ In {formatTimeShort(profileRecord.attendedAt)}
                      {profileRecord.checkedInBy ? ` · by ${profileRecord.checkedInBy}` : ''}
                    </span>
                  )}
                </div>
                <h2 id="profile-sheet-title" className="come-modal__title">
                  {profileRecord.name}
                </h2>
                {profileRecord.phone && (
                  <a
                    href={`tel:+${normalizeDialDigits(profileRecord.phone, profileRecord.normalizedPhone, 'jb')}`}
                    className="come-card__phone"
                  >
                    📞{' '}
                    {formatPhoneWithPrefix(
                      profileRecord.phone,
                      profileRecord.normalizedPhone,
                      'jb'
                    )}
                  </a>
                )}
              </div>
              <button
                type="button"
                className="come-icon-btn"
                aria-label="Close profile pop-up"
                onClick={() => setProfileRecord(null)}
              >
                ×
              </button>
            </div>

            {profileError && <div className="come-alert come-alert--error">{profileError}</div>}

            <div className="come-modal__fields">
              <CategoryPicker
                idPrefix="profile-cat"
                values={profileDraft.categories}
                onChange={(next) => setProfileDraft((d) => ({ ...d, categories: next }))}
              />

              <div className="come-sheet__two-col">
                <div>
                  <span className="come-field-label">Seats</span>
                  <div className="come-stepper come-stepper--wide">
                    <button
                      type="button"
                      className="come-stepper__btn"
                      onClick={() =>
                        setProfileDraft((d) => ({ ...d, seats: Math.max(1, d.seats - 1) }))
                      }
                      aria-label="Decrease profile seats"
                    >
                      −
                    </button>
                    <span className="come-stepper__val">
                      <strong>{profileDraft.seats}</strong>
                      <small>{profileDraft.seats === 1 ? 'seat' : 'seats'}</small>
                    </span>
                    <button
                      type="button"
                      className="come-stepper__btn"
                      onClick={() =>
                        setProfileDraft((d) => ({ ...d, seats: Math.min(50, d.seats + 1) }))
                      }
                      aria-label="Increase profile seats"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <label className="come-field-label" htmlFor="profile-phone">
                    Phone
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    className="come-input"
                    value={profileDraft.phone}
                    onChange={(e) => setProfileDraft((d) => ({ ...d, phone: e.target.value }))}
                  />
                </div>
              </div>

              <SearchableCombo
                id="profile-location"
                label="Address / Location"
                value={profileDraft.location}
                onChange={(v) => setProfileDraft((d) => ({ ...d, location: v }))}
                options={data?.locations ?? []}
                placeholder="Type address or pick JB area…"
              />

              <SearchableCombo
                id="profile-inviter"
                label="Invited By"
                value={profileDraft.invitedBy}
                onChange={(v) => setProfileDraft((d) => ({ ...d, invitedBy: v }))}
                options={data?.inviters ?? []}
                placeholder="Search member or type name…"
              />

              <div className="come-sheet__two-col">
                <div>
                  <label className="come-field-label" htmlFor="profile-name">
                    Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    className="come-input"
                    value={profileDraft.name}
                    onChange={(e) => setProfileDraft((d) => ({ ...d, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="come-field-label" htmlFor="profile-notes">
                    Notes
                  </label>
                  <input
                    id="profile-notes"
                    type="text"
                    className="come-input"
                    value={profileDraft.notes}
                    placeholder="Optional note…"
                    onChange={(e) => setProfileDraft((d) => ({ ...d, notes: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="come-sheet__footer">
              {profileRecord.attended ? (
                <>
                  <button
                    type="button"
                    className="come-btn come-btn--ghost"
                    disabled={profileSaving}
                    onClick={() => void submitProfileSheet(false)}
                  >
                    Undo Check-In
                  </button>
                  <button
                    type="submit"
                    className="come-btn come-btn--primary come-sheet__submit"
                    disabled={profileSaving}
                  >
                    {profileSaving ? 'Saving…' : 'Save Changes ✓'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="come-btn come-btn--ghost"
                    disabled={profileSaving}
                    onClick={() => void submitProfileSheet(undefined)}
                  >
                    Save Only
                  </button>
                  <button
                    type="submit"
                    className="come-btn come-btn--primary come-sheet__submit"
                    disabled={profileSaving}
                  >
                    {profileSaving ? 'Saving…' : `Save & Check In (${profileDraft.seats}) ✓`}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Walk-In Modal */}
      {walkInOpen && (
        <div
          className="come-modal-backdrop come-modal-backdrop--sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="walkin-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWalkInOpen(false);
          }}
        >
          <form className="come-modal come-sheet" onSubmit={handleWalkInSubmit}>
            <div className="come-modal__head">
              <div>
                <div className="come-brand__kicker">Fast Registration</div>
                <h2 id="walkin-modal-title" className="come-modal__title">
                  New Walk-In Guest
                </h2>
              </div>
              <button
                type="button"
                className="come-icon-btn"
                aria-label="Close modal"
                onClick={() => setWalkInOpen(false)}
              >
                ×
              </button>
            </div>

            {walkInError && <div className="come-alert come-alert--error">{walkInError}</div>}

            <div className="come-modal__fields">
              <div className="come-sheet__two-col">
                <div>
                  <label className="come-field-label" htmlFor="walkin-name">
                    Full Name *
                  </label>
                  <input
                    id="walkin-name"
                    type="text"
                    className="come-input"
                    placeholder="e.g. Priya Nair"
                    value={walkInDraft.name}
                    onChange={(e) => setWalkInDraft((d) => ({ ...d, name: e.target.value }))}
                    autoFocus
                    required
                  />
                </div>
                <div>
                  <label className="come-field-label" htmlFor="walkin-phone">
                    Phone *
                  </label>
                  <input
                    id="walkin-phone"
                    type="tel"
                    className="come-input"
                    placeholder="0123456789"
                    value={walkInDraft.phone}
                    onChange={(e) => setWalkInDraft((d) => ({ ...d, phone: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <CategoryPicker
                idPrefix="walkin-cat"
                values={walkInDraft.categories}
                onChange={(next) => setWalkInDraft((d) => ({ ...d, categories: next }))}
              />

              <div>
                <span className="come-field-label">Seats / Headcount</span>
                <div className="come-stepper come-stepper--wide">
                  <button
                    type="button"
                    className="come-stepper__btn"
                    onClick={() =>
                      setWalkInDraft((d) => ({ ...d, seats: Math.max(1, d.seats - 1) }))
                    }
                    aria-label="Decrease walk-in seats"
                  >
                    −
                  </button>
                  <span className="come-stepper__val">
                    <strong>{walkInDraft.seats}</strong>
                    <small>{walkInDraft.seats === 1 ? 'seat' : 'seats'}</small>
                  </span>
                  <button
                    type="button"
                    className="come-stepper__btn"
                    onClick={() =>
                      setWalkInDraft((d) => ({ ...d, seats: Math.min(50, d.seats + 1) }))
                    }
                    aria-label="Increase walk-in seats"
                  >
                    +
                  </button>
                </div>
              </div>

              <SearchableCombo
                id="walkin-location"
                label="Address / Location"
                value={walkInDraft.location}
                onChange={(v) => setWalkInDraft((d) => ({ ...d, location: v }))}
                options={data?.locations ?? []}
                placeholder="Type address or pick JB area…"
              />

              <SearchableCombo
                id="walkin-inviter"
                label="Invited By"
                value={walkInDraft.invitedBy}
                onChange={(v) => setWalkInDraft((d) => ({ ...d, invitedBy: v }))}
                options={data?.inviters ?? []}
                placeholder="Search member or type name…"
              />

              <div>
                <label className="come-field-label" htmlFor="walkin-notes">
                  Notes
                </label>
                <input
                  id="walkin-notes"
                  type="text"
                  className="come-input"
                  placeholder="Optional note (e.g. came with family)"
                  value={walkInDraft.notes}
                  onChange={(e) => setWalkInDraft((d) => ({ ...d, notes: e.target.value }))}
                />
              </div>

              <label className="come-toggle-row">
                <input
                  type="checkbox"
                  checked={walkInDraft.attended}
                  onChange={(e) => setWalkInDraft((d) => ({ ...d, attended: e.target.checked }))}
                />
                <span>Check in immediately at door</span>
              </label>
            </div>

            <div className="come-sheet__footer">
              <button
                type="button"
                className="come-btn come-btn--ghost"
                onClick={() => setWalkInOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="come-btn come-btn--walkin come-sheet__submit"
                disabled={walkInSubmitting}
              >
                {walkInSubmitting
                  ? 'Saving…'
                  : walkInDraft.attended
                    ? `Save & Check In (${walkInDraft.seats}) ✓`
                    : `Save Guest (${walkInDraft.seats})`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="come-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
