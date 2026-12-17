import type { ActiveGameId, PublicClaimResult, TrackEventInput } from '../types.ts';

const VISITOR_KEY = 'xmas_arcade_visitor_id_v1';
const SAVED_PASS_KEY = 'xmas_arcade_saved_pass_v1';
const SG_SAVED_PASS_KEY = 'xmas_arcade_saved_pass_sg_v1';

function passStorageKey(scope: 'jb' | 'sg' = 'jb'): string {
  return scope === 'sg' ? SG_SAVED_PASS_KEY : SAVED_PASS_KEY;
}

let memoryVisitorId = '';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && existing.length >= 6) return existing;
    const created = generateId('vis');
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    if (!memoryVisitorId) memoryVisitorId = generateId('vis');
    return memoryVisitorId;
  }
}

export function resetVisitorIdForNewFriend(): string {
  const next = generateId('vis');
  memoryVisitorId = next;
  try {
    window.localStorage.setItem(VISITOR_KEY, next);
  } catch {
    // Ignore storage quota / private mode
  }
  return next;
}

export function loadSavedPass(scope: 'jb' | 'sg' = 'jb'): PublicClaimResult | null {
  try {
    const raw = window.localStorage.getItem(passStorageKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicClaimResult;
    if (parsed && parsed.claimToken && parsed.redemptionCode) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePassLocally(claim: PublicClaimResult, scope: 'jb' | 'sg' = 'jb'): void {
  try {
    window.localStorage.setItem(passStorageKey(scope), JSON.stringify(claim));
  } catch {
    // Ignore private mode restrictions
  }
}

export function clearSavedPassLocally(scope: 'jb' | 'sg' = 'jb'): void {
  try {
    window.localStorage.removeItem(passStorageKey(scope));
  } catch {
    // Ignore
  }
}

const LOCAL_BEST_KEY = 'xmas_arcade_local_best_v1';

function readLocalBestMap(): Partial<Record<ActiveGameId, number>> {
  try {
    const raw = window.localStorage.getItem(LOCAL_BEST_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Partial<Record<ActiveGameId, number>>) : {};
  } catch {
    return {};
  }
}

/** Best score on this phone for one game (0 if never played). */
export function loadLocalBest(gameId: ActiveGameId): number {
  const value = readLocalBestMap()[gameId];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function saveLocalBest(gameId: ActiveGameId, score: number): void {
  try {
    const map = readLocalBestMap();
    if (score > (map[gameId] ?? 0)) {
      map[gameId] = score;
      window.localStorage.setItem(LOCAL_BEST_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore private mode restrictions
  }
}

/** Clears per-phone bests when a different friend takes over the phone. */
export function clearLocalBests(): void {
  try {
    window.localStorage.removeItem(LOCAL_BEST_KEY);
  } catch {
    // Ignore
  }
}

export async function trackArcadeEvent(
  params: Omit<TrackEventInput, 'visitorId'>,
  onPassRefreshed?: (updated: PublicClaimResult) => void,
  scope: 'jb' | 'sg' = 'jb'
): Promise<void> {
  const payload: TrackEventInput = {
    visitorId: getOrCreateVisitorId(),
    ...params,
  };

  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        claim?: PublicClaimResult | null;
      } | null;
      if (data?.claim) {
        savePassLocally(data.claim, scope);
        onPassRefreshed?.(data.claim);
      }
    }
  } catch {
    // Telemetry is best-effort and never blocks gameplay
  }
}
