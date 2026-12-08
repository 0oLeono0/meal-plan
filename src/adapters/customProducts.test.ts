import { expect, test } from 'vitest';
import { buildAppliedSettings } from '../domain/appliedSettings';
import { createDraft } from '../domain/settings';
import { CUSTOM_PRODUCT_PREFIX, createCustomProductAdapter } from './customProducts';
import { createPantryInventoryAdapter, inventoryPantrySnapshot, PANTRY_INVENTORY_KEY, validateInventoryRows } from './pantryInventory';

const personal = {
  id: 'custom-' + 'a'.repeat(32),
  name: 'Помидоры',
  per100g: { calories: '18', protein: '0,9', fat: '0', carbohydrates: '3.9' },
};

test('persists exact user values separately and preserves prior entries after a failed write', () => {
  const data = new Map<string, string>([[CUSTOM_PRODUCT_PREFIX + 'custom-' + 'b'.repeat(32), '{']]);
  let blocked = true;
  const adapter = createCustomProductAdapter(() => ({
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { if (blocked) throw new Error('quota'); data.set(key, value); },
  }));
  expect(adapter.save(personal)).toBe(false);
  blocked = false;
  expect(adapter.save(personal)).toBe(true);
  const second = { ...personal, id: 'custom-' + 'c'.repeat(32) };
  expect(adapter.save(second)).toBe(true);
  expect(adapter.save({ ...personal, per100g: { ...personal.per100g, fat: '' } })).toBe(false);
  expect(adapter.list()).toEqual([personal, second].map(product => ({
    ...product, per100g: { ...product.per100g, protein: '0.9' },
  })));
});

test('retains the personal row for editing and excludes it from both calculation inputs', () => {
  const catalogRow = { productId: 'tomato', quantity: '0,25', unit: 'kg', expiresSoon: false } as const;
  const personalRow = { ...catalogRow, productId: personal.id, expiresSoon: true };
  const rows = validateInventoryRows([catalogRow, personalRow]);
  expect(rows).toEqual([catalogRow, personalRow]);
  expect(validateInventoryRows([{ ...personalRow, unit: 'ml' }])).toBeNull();
  expect(inventoryPantrySnapshot(rows!)).toEqual(inventoryPantrySnapshot([catalogRow]));
  const result = buildAppliedSettings({ ...createDraft(), home: [catalogRow, personalRow] });
  expect(result.status).toBe('applied');
  if (result.status !== 'applied') throw new Error('Draft did not apply');
  expect(result.settings.raw.home).toEqual([catalogRow, personalRow]);
  expect(result.settings.home).toEqual(inventoryPantrySnapshot([catalogRow]));
});

test('personal-stock edits preserve the catalog revision, including before any catalog stock is confirmed', async () => {
  const data = new Map<string, string>();
  const adapter = createPantryInventoryAdapter(() => ({
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, value); },
  }));
  const guard = { isCurrent: () => true };
  const stock = { productId: personal.id, quantity: '250', unit: 'g', expiresSoon: false } as const;
  expect(await adapter.load()).toEqual({ status: 'missing' });
  expect(await adapter.save([stock], guard)).toMatchObject({ status: 'saved', inventory: { token: null } });
  expect(await adapter.load()).toMatchObject({ status: 'loaded', inventory: { token: null } });
  const existing = 'd'.repeat(32);
  data.set(PANTRY_INVENTORY_KEY, JSON.stringify({ schemaVersion: 1, token: existing, rows: [] }));
  await adapter.load();
  expect(await adapter.save([stock], guard)).toMatchObject({ status: 'saved', inventory: { token: existing } });
  const changed = await adapter.save([stock, { ...stock, productId: 'tomato' }], guard);
  expect(changed.status).toBe('saved');
  if (changed.status !== 'saved') throw new Error('Pantry did not save');
  expect(changed.inventory.token).not.toBe(existing);
  expect(changed.inventory.token).not.toBeNull();
});
