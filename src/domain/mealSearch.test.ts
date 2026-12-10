import { describe, expect, it } from 'vitest';
import { findSearchMatches } from './mealSearch';

describe('findSearchMatches', () => {
  const entries = [
    { name: 'Рыба с картофелем', terms: ['Запечённый картофель'] },
    { name: 'Картофель запечённый', terms: [] },
    { name: 'Зелёный салат', terms: ['Огурцы', 'Помидоры'] },
  ];

  it('finds words in any order and ranks name matches above ingredient matches', () => {
    expect(findSearchMatches(entries, '  ЗАПЕЧЕННЫЙ   картофель ')).toEqual([entries[1], entries[0]]);
  });

  it('matches separate ingredients and omits unrelated entries', () => {
    expect(findSearchMatches(entries, 'помидор огур')).toEqual([entries[2]]);
    expect(findSearchMatches(entries, 'фасоль рис')).toEqual([]);
  });

  it('does not return the full catalog for a blank query', () => {
    expect(findSearchMatches(entries, '   ')).toEqual([]);
  });
});
