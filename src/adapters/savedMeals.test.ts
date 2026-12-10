import { describe, expect, it } from 'vitest';
import { FAVORITE_WEEKS_KEY, MENU_HISTORY_KEY, readFavoriteWeeks, readMenuHistory, setFavoriteWeek } from './savedMeals';
import { createDraft } from '../domain/settings';

const entry = {
  id: 'history-id', start: '2026-12-04', end: '2026-12-04',
  purchaseKopecks: '50000', calories: '950', meals: [],
  settings: { ...createDraft(), days: '1' },
};
const day = { date: entry.start, calories: 950, protein: 62.4, fat: 30, carbohydrates: 115 };
const read = (nutritionDays?: unknown) => readMenuHistory({
  getItem: () => JSON.stringify([{ ...entry, nutritionDays }]),
  setItem: () => { throw new Error('Unexpected write'); },
});

describe('menu history nutrition snapshots', () => {
  it('reads legacy entries and accepts zero quantities in a valid day', () => {
    expect(read()).toEqual([entry]);
    expect(read([{ ...day, fat: 0 }])[0].nutritionDays).toEqual([{ ...day, fat: 0 }]);
  });

  it.each([[], [{ ...day, date: '2026-12-05' }], [{ ...day, protein: -1 }], [{ ...day, fat: '30' }]])(
    'rejects malformed or incomplete snapshots (%j)',
    (...snapshot) => expect(() => read(snapshot)).toThrow('Invalid menu history'),
  );
});

describe('favorite weeks', () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  }

  it('keeps one snapshot per menu and removes it independently of history', () => {
    const storage = memoryStorage();
    storage.setItem(MENU_HISTORY_KEY, JSON.stringify([entry]));
    expect(readFavoriteWeeks(storage)).toEqual([]);
    setFavoriteWeek(storage, entry, true);
    setFavoriteWeek(storage, { ...entry, calories: '960' }, true);
    expect(readFavoriteWeeks(storage)).toEqual([{ ...entry, calories: '960' }]);
    expect(readMenuHistory(storage)).toEqual([entry]);
    expect(setFavoriteWeek(storage, entry, false)).toEqual([]);
    expect(readMenuHistory(storage)).toEqual([entry]);
  });

  it('protects corrupt snapshots and reports storage write failure', () => {
    const storage = memoryStorage();
    storage.setItem(FAVORITE_WEEKS_KEY, '{}');
    expect(() => setFavoriteWeek(storage, entry, true)).toThrow();
    expect(storage.getItem(FAVORITE_WEEKS_KEY)).toBe('{}');
    expect(() => setFavoriteWeek({ getItem: () => null, setItem: () => { throw new Error('quota'); } }, entry, true)).toThrow('quota');
  });
});
