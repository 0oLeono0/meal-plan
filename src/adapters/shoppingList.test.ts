import { expect, it, vi } from 'vitest';
import { createShoppingList, putManualShoppingItem, shoppingQuantity } from '../domain/shoppingList';
import { createShoppingListAdapter, SHOPPING_LIST_KEY, SHOPPING_LIST_MAX_BYTES } from './shoppingList';

const sample = () => putManualShoppingItem(createShoppingList('plan'), 'manual:0123456789abcdef0123456789abcdef', {
  name: 'Лимоны', department: 'Овощи и фрукты', produce: 'Фрукты', quantity: shoppingQuantity('0,375', 'kg'),
});
function memoryStorage(initial: string | null = null) {
  let raw = initial;
  return { getItem: vi.fn(() => raw), setItem: vi.fn((key: string, next: string) => {
    expect(key).toBe(SHOPPING_LIST_KEY);
    raw = next;
  }) };
}

it('восстанавливает точную меру и независимый идентификатор после открытия', () => {
  const memory = memoryStorage();
  const adapter = createShoppingListAdapter(() => memory);
  expect(adapter.load()).toEqual({ status: 'missing', revision: null });
  const saved = adapter.save(sample(), null);
  expect(saved.status).toBe('loaded');
  expect(createShoppingListAdapter(() => memory).load()).toEqual(saved);
  expect(saved).toMatchObject({ state: { manual: [{ quantity: { amount: { numerator: 3n, denominator: 8n }, unit: 'kg' } }] } });
});

it('читает сохранённый список без поля отметок и сохраняет его товары', () => {
  const memory = memoryStorage('{"schemaVersion":1,"scope":"plan","manual":[],"edits":[],"resets":[]}');
  const adapter = createShoppingListAdapter(() => memory);
  const loaded = adapter.load();
  expect(loaded).toMatchObject({ status: 'loaded', state: { checks: [] } });
  if (loaded.status !== 'loaded') throw new Error('Прежний список должен загружаться');
  expect(adapter.save(sample(), loaded.revision)).toMatchObject({ status: 'loaded', state: { manual: [{ name: 'Лимоны' }] } });
});

it('обнаруживает конфликт и оставляет более свежую редакцию на месте', () => {
  const memory = memoryStorage();
  const first = createShoppingListAdapter(() => memory);
  const second = createShoppingListAdapter(() => memory);
  const saved = first.save(sample(), null);
  expect(second.save(createShoppingList('plan'), null)).toEqual({ status: 'conflict' });
  expect(second.load()).toEqual(saved);
  expect(memory.setItem).toHaveBeenCalledTimes(1);
});

it.each(['{broken', '{"schemaVersion":2}', 'я'.repeat(SHOPPING_LIST_MAX_BYTES / 2 + 1)])('оставляет повреждённое или слишком большое хранилище без изменений', (raw) => {
  const memory = memoryStorage(raw);
  const adapter = createShoppingListAdapter(() => memory);
  expect(adapter.load()).toEqual({ status: 'corrupt' });
  expect(adapter.save(sample(), null)).toEqual({ status: 'conflict' });
  expect(memory.setItem).not.toHaveBeenCalled();
});

it('различает недоступные чтение и запись', () => {
  const unavailable = createShoppingListAdapter(() => { throw new Error('unavailable'); });
  expect(unavailable.load()).toEqual({ status: 'error' });
  const memory = memoryStorage();
  memory.setItem.mockImplementation(() => { throw new Error('quota'); });
  const adapter = createShoppingListAdapter(() => memory);
  expect(adapter.save(sample(), null)).toEqual({ status: 'error' });
  expect(adapter.load()).toEqual({ status: 'missing', revision: null });
});
