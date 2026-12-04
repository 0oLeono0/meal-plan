import { describe, expect, it } from 'vitest';
import { readMenuHistory } from './savedMeals';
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
