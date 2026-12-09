export const NUTRITION_REMINDER_KEY = 'mealplan:guest:nutrition-reminder:v1';
export const NUTRITION_REMINDER_DELAY = 7 * 24 * 60 * 60 * 1000;

export function readReminderUntil(now: number, storage?: Pick<Storage, 'getItem'>): number {
  try {
    const raw = (storage ?? window.localStorage).getItem(NUTRITION_REMINDER_KEY);
    if (!raw || !/^\d{1,16}$/.test(raw)) return 0;
    const until = Number(raw);
    return Number.isSafeInteger(until) && until > now && until <= now + NUTRITION_REMINDER_DELAY ? until : 0;
  } catch {
    return 0;
  }
}

export function storeReminderUntil(until: number, storage?: Pick<Storage, 'setItem'>): void {
  try { (storage ?? window.localStorage).setItem(NUTRITION_REMINDER_KEY, String(until)); }
  catch { /* The in-memory dismissal remains available in this page. */ }
}
