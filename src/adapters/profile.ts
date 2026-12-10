import { parseProfile, type ProfilePreferences } from '../domain/profile';
import { browserStorage } from './browserWorkspace';

export const PROFILE_KEY = 'mealplan:guest:profile:v1';

export type ProfileLoadResult =
  | { status: 'loaded'; profile: ProfilePreferences }
  | { status: 'missing' | 'corrupt' | 'error' };

export function loadProfile(storage: Pick<Storage, 'getItem'>): ProfileLoadResult {
  let raw: string | null;
  try { raw = storage.getItem(PROFILE_KEY); } catch { return { status: 'error' }; }
  if (raw === null) return { status: 'missing' };
  try {
    const envelope: unknown = JSON.parse(raw);
    if (typeof envelope !== 'object' || envelope === null ||
      !('version' in envelope) || envelope.version !== 1 || !('preferences' in envelope)) return { status: 'corrupt' };
    const profile = parseProfile(envelope.preferences);
    return profile ? { status: 'loaded', profile } : { status: 'corrupt' };
  } catch { return { status: 'corrupt' }; }
}

export function saveProfile(storage: Pick<Storage, 'setItem'>, preferences: ProfilePreferences): boolean {
  const profile = parseProfile(preferences);
  if (!profile) return false;
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify({ version: 1, preferences: profile }));
    return true;
  } catch { return false; }
}

export function readBrowserProfile(): ProfileLoadResult {
  try { return loadProfile(browserStorage()); } catch { return { status: 'error' }; }
}

export function writeBrowserProfile(profile: ProfilePreferences): boolean {
  try { return saveProfile(browserStorage(), profile); } catch { return false; }
}
