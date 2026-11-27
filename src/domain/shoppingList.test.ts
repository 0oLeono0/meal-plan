import { describe, expect, it } from 'vitest';
import type { ProjectionRow } from './planProjection';
import { decimal } from './quantities';
import { createShoppingList, hideShoppingPurchase, putManualShoppingItem, reconcileShoppingList, removeManualShoppingItem, selectShoppingList, setShoppingQuantity, shoppingQuantity } from './shoppingList';

function carrot(grams: string, covered = '0'): ProjectionRow {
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

  it('восстанавливает удалённую позицию после исчезновения потребности и повторного появления', () => {
    const variantId = 'first';
    const first = { variantId, purchases: [carrot('500')] };
    const hidden = hideShoppingPurchase(createShoppingList('plan'), variantId, first.purchases[0]);
    expect(selectShoppingList(first, hidden).rows).toHaveLength(0);
    const { state } = reconcileShoppingList(hidden, [{ variantId, purchases: [] }]);
    expect(selectShoppingList(first, state).rows).toHaveLength(1);
  });

  it('считает от точного значения цены, учитывает совместимую меру и сохраняет ручные товары в обоих вариантах', () => {
    const first = { variantId: 'first', purchases: [carrot('500')] };
    const second = { variantId: 'second', purchases: [carrot('700')] };
    const manualId = 'manual:00000000000000000000000000000001';
    const manual = putManualShoppingItem(createShoppingList('plan'), manualId, { name: 'Морковь', department: 'Овощи и фрукты', produce: 'Овощи', quantity: shoppingQuantity('2', 'pcs') });
    const edited = setShoppingQuantity(manual, first.variantId, first.purchases[0], shoppingQuantity('0,30055', 'kg'));
    expect(selectShoppingList(first, edited)).toMatchObject({ totalKopecks: 3006n, hasUnknownPrices: true,
      rows: [{ kind: 'calculated', costKopecks: 3006n }, { id: manualId, kind: 'manual', costKopecks: null }] });
    expect(selectShoppingList(second, edited)).toMatchObject({ totalKopecks: 7000n, hasUnknownPrices: true });
    expect(selectShoppingList(first, removeManualShoppingItem(edited, manualId))).toMatchObject({ totalKopecks: 3006n, hasUnknownPrices: false });
  });

  it('отклоняет запись ручного нулевого количества в доменной модели', () => {
    expect(() => putManualShoppingItem(createShoppingList('plan'), 'manual:00000000000000000000000000000001', {
      name: 'Морковь', department: 'Овощи и фрукты', produce: 'Овощи', quantity: { amount: decimal('0'), unit: 'g' },
    })).toThrow('INVALID_SHOPPING_QUANTITY');
  });

  it('отклоняет меру, которая переполнит точный расчёт после перевода единиц', () => {
    expect(() => shoppingQuantity('9'.repeat(256), 'kg')).toThrow('INVALID_SHOPPING_QUANTITY');
    expect(() => shoppingQuantity(`1/${'9'.repeat(256)}`, 'g')).toThrow('INVALID_SHOPPING_QUANTITY');
  });
});
