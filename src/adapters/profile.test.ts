import { describe, expect, it } from 'vitest';
import { loadProfile, saveProfile } from './profile';
import { applyProfile, profileFromDraft } from '../domain/profile';
import { createDraft } from '../domain/settings';

describe('local profile', () => {
  const profile = { ...profileFromDraft(createDraft()), people: '4', budget: '4500', cookingTime: '15' as const, restrictions: ['no-fish'], exclusionIds: [] };

  it('stores only preferences and restores them across reads', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(loadProfile(storage)).toEqual({ status: 'missing' });
    expect(saveProfile(storage, profile)).toBe(true);
    expect(loadProfile(storage)).toEqual({ status: 'loaded', profile });
    expect(saveProfile(storage, { ...profile, budget: '499' })).toBe(false);
    expect(loadProfile(storage)).toEqual({ status: 'loaded', profile });
  });

  it('distinguishes damaged and inaccessible values', () => {
    expect(loadProfile({ getItem: () => '{' })).toEqual({ status: 'corrupt' });
    expect(loadProfile({ getItem: () => { throw new Error('denied'); } })).toEqual({ status: 'error' });
    expect(saveProfile({ setItem: () => { throw new Error('quota'); } }, profile)).toBe(false);
  });

  it('overlays preferences without replacing the associated draft', () => {
    const draft = { ...createDraft(), days: '3', home: [{ productId: 'rice', quantity: '200', expiresSoon: false }] };
    const next = applyProfile(draft, profile);
    expect(next).toEqual({ ...draft, ...profile });
    next.restrictions.push('halal');
    expect(profile.restrictions).toEqual(['no-fish']);
  });
});
