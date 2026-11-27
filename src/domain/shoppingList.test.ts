import { describe, expect, it } from 'vitest';
import type { ProjectionRow } from './planProjection';
import { decimal } from './quantities';
import { createShoppingList, reconcileShoppingList, selectShoppingList, setShoppingQuantity } from './shoppingList';

export function carrot(grams: string, covered = '0'): ProjectionRow {
  const purchase = String(Number(grams) - Number(covered));
  const source = { sourceId: 'test', recordId: 'carrot-price', release: 'test', license: 'Test', url: 'https://example.org/carrot' };
  return { productId: 'carrot', profileId: 'carrot-raw', name: 'Морковь', category: 'Овощи',
    required: { amount: decimal(grams), unit: 'g' }, covered: { amount: decimal(covered), unit: 'g' }, purchase: { amount: decimal(purchase), unit: 'g' },
    price: { status: 'known', amount: '100', currency: 'RUB', reference: { amount: '1', unit: 'kg', basis: 'edible' }, source, region: 'Тест', observedAt: '2026-10-01', estimate: true }, sources: [],
    costs: { exact: { ingredient: decimal(String(Number(grams) / 10)), purchase: decimal(String(Number(purchase) / 10)), covered: decimal(String(Number(covered) / 10)) },
      kopecks: { ingredient: BigInt(grams) * 10n, purchase: BigInt(purchase) * 10n, covered: BigInt(covered) * 10n } },
  };
}

describe('актуальная потребность в покупках', () => {
  it('показывает ручные 300 г до пересчёта и расчётные 700 г после изменения исходных 500 г', () => {
    const variantId = 'variant';
    const first = { variantId, purchases: [carrot('500')] };
    const changed = { variantId, purchases: [carrot('700')] };
    const edited = setShoppingQuantity(createShoppingList('plan'), variantId, first.purchases[0], { amount: decimal('300'), unit: 'g' });
    expect(selectShoppingList(first, edited).rows[0]).toMatchObject({ quantity: { amount: decimal('300'), unit: 'g' }, costKopecks: 3000n });
    const { state, resets } = reconcileShoppingList(edited, [changed]);
    expect(selectShoppingList(changed, state).rows[0]).toMatchObject({ quantity: { amount: decimal('700'), unit: 'g' }, costKopecks: 7000n });
    expect(resets).toContain('Морковь');
    expect(selectShoppingList(first, state).rows[0].quantity.amount).toEqual(decimal('500'));
  });
});
