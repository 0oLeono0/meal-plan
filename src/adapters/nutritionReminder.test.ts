import { expect, test } from 'vitest';
import { NUTRITION_REMINDER_DELAY, NUTRITION_REMINDER_KEY, readReminderUntil, storeReminderUntil } from './nutritionReminder';

test('preserves the dismissal up to the exact expiry', () => {
  const values = new Map<string, string>();
  const now = 1765300000000;
  const until = now + NUTRITION_REMINDER_DELAY;
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) { values.set(key, value); },
  };
  storeReminderUntil(until, storage);
  expect(values.get(NUTRITION_REMINDER_KEY)).toBe(String(until));
  expect(readReminderUntil(now, storage)).toBe(until);
  expect(readReminderUntil(until - 1, storage)).toBe(until);
  expect(readReminderUntil(until, storage)).toBe(0);
});

test('invalid or denied storage never blocks the menu', () => {
  const now = 1765300000000;
  for (const raw of ['junk', '1e15', String(now + NUTRITION_REMINDER_DELAY + 1), '9999999999999999']) {
    expect(readReminderUntil(now, { getItem: () => raw })).toBe(0);
  }
  const denied = () => { throw new Error('Storage unavailable'); };
  expect(readReminderUntil(now, { getItem: denied })).toBe(0);
  expect(() => storeReminderUntil(now, { setItem: denied })).not.toThrow();
});
