import type { ShanePlayerProfile } from '../types.ts';

const SHANE_PLAYER_KEY = 'shane_xmas_player_v1';

export function loadShanePlayerLocal(): ShanePlayerProfile | null {
  try {
    const raw = window.localStorage.getItem(SHANE_PLAYER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShanePlayerProfile;
    if (parsed && parsed.playerToken && parsed.name) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveShanePlayerLocal(player: ShanePlayerProfile): void {
  try {
    window.localStorage.setItem(SHANE_PLAYER_KEY, JSON.stringify(player));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function clearShanePlayerLocal(): void {
  try {
    window.localStorage.removeItem(SHANE_PLAYER_KEY);
  } catch {
    // Ignore
  }
}
