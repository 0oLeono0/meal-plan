import { describe, expect, it } from 'vitest';
import type { ProjectionRow } from './planProjection';
import { decimal } from './quantities';
import { createShoppingList, hideShoppingPurchase, putManualShoppingItem, reconcileShoppingList, removeManualShoppingItem, selectShoppingList, setShoppingPurchased, setShoppingQuantity, shoppingQuantity } from './shoppingList';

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
  it('показывает магазинные названия без замены исходных данных и ручных названий', () => {
    const apple = { ...carrot('500', '200'), productId: 'apple', profileId: 'usda-171688-raw', name: 'Яблоко с кожицей без сердцевины', category: 'Фрукты' };
    const chickpea = { ...carrot('500'), productId: 'chickpea-canned', profileId: 'usda-173800-drained', name: 'Нут консервированный без заливки', category: 'Бобовые' };
    const projection = { variantId: 'variant', purchases: [apple, chickpea] };
    const manual = putManualShoppingItem(createShoppingList('plan'), 'manual:00000000000000000000000000000001', {
      name: apple.name, department: 'Овощи и фрукты', produce: 'Фрукты', quantity: shoppingQuantity('2', 'pcs'),
    });
    const list = selectShoppingList(projection, manual);
    expect(list.rows).toMatchObject([
      { name: 'Яблоко', source: { name: apple.name }, quantity: apple.purchase, costKopecks: 3000n },
      { name: 'Нут консервированный', source: { name: chickpea.name }, quantity: chickpea.purchase, costKopecks: 5000n },
      { name: apple.name, kind: 'manual' },
    ]);
  });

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

  it('сохраняет отметку для точного количества текущего варианта и сбрасывает её даже при той же покупке после изменения покрытия', () => {
    const first = { variantId: 'first', purchases: [carrot('500', '200')] };
    const second = { ...first, variantId: 'second' };
    const changed = { ...first, purchases: [carrot('700', '400')] };
    const fresh = createShoppingList('plan');
    const checked = setShoppingPurchased(fresh, first.variantId, selectShoppingList(first, fresh).rows[0], true);
    expect(selectShoppingList(first, checked)).toMatchObject({ purchasedCount: 1, totalKopecks: 3000n });
    expect(selectShoppingList(second, checked).rows[0].purchased).toBe(false);
    const adjusted = setShoppingQuantity(checked, first.variantId, first.purchases[0], shoppingQuantity('350', 'g'));
    const restoredAmount = setShoppingQuantity(adjusted, first.variantId, first.purchases[0], shoppingQuantity('300', 'g'));
    expect(selectShoppingList(first, restoredAmount).rows[0].purchased).toBe(false);
    expect(selectShoppingList(changed, checked).rows[0].purchased).toBe(false);
    const reconciled = reconcileShoppingList(checked, [changed, second]).state;
    expect(selectShoppingList(first, reconciled).rows[0].purchased).toBe(false);
  });

  it('после исчезновения потребности отметка удалённой позиции не возвращается', () => {
    const first = { variantId: 'first', purchases: [carrot('500')] };
    const fresh = createShoppingList('plan');
    const checked = setShoppingPurchased(fresh, first.variantId, selectShoppingList(first, fresh).rows[0], true);
    const hidden = hideShoppingPurchase(checked, first.variantId, first.purchases[0]);
    expect(selectShoppingList(first, hidden).rows).toHaveLength(0);
    const without = reconcileShoppingList(hidden, [{ ...first, purchases: [] }]).state;
    expect(selectShoppingList(first, without).rows).toMatchObject([{ name: 'Морковь', purchased: false }]);
  });

  it('сохраняет отметку ручной строки между вариантами и при равном количестве в совместимых единицах', () => {
    const manualId = 'manual:00000000000000000000000000000001';
    const first = { variantId: 'first', purchases: [] };
    const second = { ...first, variantId: 'second' };
    const fields = { name: 'Морковь', department: 'Овощи и фрукты', produce: 'Овощи', quantity: shoppingQuantity('500', 'g') } as const;
    const manual = putManualShoppingItem(createShoppingList('plan'), manualId, fields);
    const checked = setShoppingPurchased(manual, first.variantId, selectShoppingList(first, manual).rows[0], true);
    const equivalent = putManualShoppingItem(checked, manualId, { ...fields, quantity: shoppingQuantity('0,5', 'kg') });
    expect(selectShoppingList(second, equivalent).rows[0].purchased).toBe(true);
    const changed = putManualShoppingItem(equivalent, manualId, { ...fields, quantity: shoppingQuantity('501', 'g') });
    expect(selectShoppingList(second, changed).rows[0].purchased).toBe(false);
    const removed = removeManualShoppingItem(checked, manualId);
    expect(selectShoppingList(first, putManualShoppingItem(removed, manualId, fields)).rows[0].purchased).toBe(false);
  });

  it('отклоняет меру, которая переполнит точный расчёт после перевода единиц', () => {
    expect(() => shoppingQuantity('9'.repeat(256), 'kg')).toThrow('INVALID_SHOPPING_QUANTITY');
    expect(() => shoppingQuantity(`1/${'9'.repeat(256)}`, 'g')).toThrow('INVALID_SHOPPING_QUANTITY');
  });
});
