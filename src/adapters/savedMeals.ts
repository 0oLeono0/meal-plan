import type { ActiveBundle } from './activePlan';
import { buildAppliedSettings, type DeepReadonly } from '../domain/appliedSettings';
import { nutrientKeys, type NutrientKey } from '../domain/catalog';
import { calendarDates, mealSlots } from '../domain/plan';
import { formatNutrition } from '../domain/presentation';
import { roundHalfUp } from '../domain/quantities';
import type { SettingsDraft } from '../domain/settings';

export const FAVORITES_KEY = 'mealplan:guest:favorites:v1';
export const FAVORITE_WEEKS_KEY = 'mealplan:guest:favorite-weeks:v1';
export const MENU_HISTORY_KEY = 'mealplan:guest:menu-history:v1';
export const COOKED_KEY = 'mealplan:guest:cooked:v1';
export const HISTORY_LIMIT = 30;
const FAVORITE_WEEKS_LIMIT = 30;
const MAX_SNAPSHOT_LIST_LENGTH = 1_000_000;

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= limit;
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const recipeId = (value: unknown): value is string => text(value, 256);

function readList(storage: StoragePort, key: string, limit: number, maxLength: number): unknown[] {
  const raw = storage.getItem(key) ?? '[]';
  if (raw.length > maxLength) throw new Error('Stored list exceeds its size limit');
  const list: unknown = JSON.parse(raw);
  if (!Array.isArray(list) || list.length > limit) throw new Error('Invalid stored list');
  return list;
}

export function readFavorites(storage: StoragePort): string[] {
  const ids = readList(storage, FAVORITES_KEY, 500, 300_000);
  if (!ids.every(recipeId) || new Set(ids).size !== ids.length) throw new Error('Invalid favorites');
  return ids;
}

export function setFavorite(storage: StoragePort, id: string, selected: boolean): string[] {
  const ids = readFavorites(storage).filter(item => item !== id);
  if (selected) {
    if (!recipeId(id) || ids.length >= 500) throw new Error('Invalid favorite');
    ids.unshift(id);
  }
  storage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  return ids;
}

type HistoricalMeal = { id: string; recipeId: string; date: string; slot: typeof mealSlots[number]; name: string };
type HistoricalNutritionDay = { date: string } & Record<NutrientKey, number>;
export interface MenuHistoryEntry {
  id: string;
  start: string;
  end: string;
  purchaseKopecks: string;
  calories: string;
  nutritionDays?: HistoricalNutritionDay[];
  meals: HistoricalMeal[];
  settings: DeepReadonly<SettingsDraft>;
}

function isHistoricalMeal(value: unknown): value is HistoricalMeal {
  return record(value) && text(value.id, 256) && recipeId(value.recipeId) && typeof value.date === 'string'
    && mealSlots.some(slot => slot === value.slot) && text(value.name, 4096);
}

function isHistoryEntry(value: unknown): value is MenuHistoryEntry {
  if (!record(value) || !text(value.id, 1024) || typeof value.start !== 'string'
    || !text(value.purchaseKopecks, 32) || !/^\d+$/.test(value.purchaseKopecks) || !text(value.calories, 32)
    || !Array.isArray(value.meals) || value.meals.length > 28 || !value.meals.every(isHistoricalMeal)) return false;
  const settings = buildAppliedSettings(value.settings);
  if (settings.status !== 'applied') return false;
  const dates = calendarDates(value.start, settings.settings.days);
  return value.end === dates[dates.length - 1]
    && (value.nutritionDays === undefined || validNutritionDays(value.nutritionDays, dates))
    && value.meals.every(meal => dates.includes(meal.date))
    && value.meals.length === new Set(value.meals.map(meal => meal.id)).size;
}

function validNutritionDays(value: unknown, dates: readonly string[]): boolean {
  return Array.isArray(value) && value.length === dates.length && value.every((day: unknown, index) =>
    record(day) && day.date === dates[index] && nutrientKeys.every(key => {
      const amount = day[key];
      return typeof amount === 'number' && Number.isFinite(amount) && amount >= 0;
    }));
}

export function historyEntry(bundle: ActiveBundle): MenuHistoryEntry | undefined {
  const { plan, projections } = bundle;
  const variant = plan.variants.find(item => item.id === plan.activeVariantId);
  const projection = projections.find(item => item.variantId === plan.activeVariantId);
  if (!variant || !projection) return;
  const { startDate, dates, seed, appliedSettings } = plan.inputs;
  return {
    id: JSON.stringify([bundle.shoppingEpoch ?? 0, startDate, seed, plan.variants[0].id]),
    start: startDate,
    end: dates[dates.length - 1],
    purchaseKopecks: projection.costs.kopecks.purchase.toString(),
    calories: formatNutrition(projection.averagePersonDayNutrition).calories,
    nutritionDays: projection.days.map(({ date, personNutrition }) => ({
      date,
      calories: Number(roundHalfUp(personNutrition.calories, 0)),
      protein: Number(roundHalfUp(personNutrition.protein, 1)) / 10,
      fat: Number(roundHalfUp(personNutrition.fat, 1)) / 10,
      carbohydrates: Number(roundHalfUp(personNutrition.carbohydrates, 1)) / 10,
    })),
    meals: variant.instances.map(meal => ({
      id: meal.id, recipeId: meal.recipeId, date: meal.date, slot: meal.slot, name: meal.recipeSnapshot.name,
    })),
    settings: { ...appliedSettings.raw, home: [] },
  };
}

export function readMenuHistory(storage: StoragePort): MenuHistoryEntry[] {
  const entries = readList(storage, MENU_HISTORY_KEY, HISTORY_LIMIT + 1, 1_000_000);
  if (!entries.every(isHistoryEntry) || new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Invalid menu history');
  return entries;
}

export function readFavoriteWeeks(storage: StoragePort): MenuHistoryEntry[] {
  const entries = readList(storage, FAVORITE_WEEKS_KEY, FAVORITE_WEEKS_LIMIT, MAX_SNAPSHOT_LIST_LENGTH);
  if (!entries.every(isHistoryEntry) || new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new Error('Invalid favorite weeks');
  }
  return entries;
}

export function setFavoriteWeek(storage: StoragePort, entry: MenuHistoryEntry, selected: boolean): MenuHistoryEntry[] {
  const entries = readFavoriteWeeks(storage).filter(item => item.id !== entry.id);
  if (selected) {
    if (!isHistoryEntry(entry) || entries.length >= FAVORITE_WEEKS_LIMIT) throw new Error('Cannot add favorite week');
    entries.unshift(entry);
  }
  const raw = JSON.stringify(entries);
  if (raw.length > MAX_SNAPSHOT_LIST_LENGTH) throw new Error('Favorite weeks exceed their size limit');
  storage.setItem(FAVORITE_WEEKS_KEY, raw);
  return entries;
}

export function archiveMenu(storage: StoragePort, bundle: ActiveBundle) {
  const entry = historyEntry(bundle);
  if (!entry || !isHistoryEntry(entry)) throw new Error('Invalid archived menu');
  const previous = readMenuHistory(storage).filter(item => item.id !== entry.id);
  // One extra entry preserves the visible history if the following active-plan write fails.
  const raw = JSON.stringify([entry, ...previous.slice(0, HISTORY_LIMIT)]);
  if (raw.length > 1_000_000) throw new Error('Menu history exceeds its size limit');
  storage.setItem(MENU_HISTORY_KEY, raw);
}

export function removeMenuHistory(storage: StoragePort, id: string, activeId?: string): MenuHistoryEntry[] {
  const entries = readMenuHistory(storage).filter(item => item.id !== activeId).slice(0, HISTORY_LIMIT).filter(item => item.id !== id);
  storage.setItem(MENU_HISTORY_KEY, JSON.stringify(entries));
  return entries;
}

type Cooked = { recipeId: string; instanceId?: string; completedAt: string };
function readCooked(storage: StoragePort) {
  return readList(storage, COOKED_KEY, 500, 450_000).filter((value): value is Cooked => record(value)
    && recipeId(value.recipeId) && (value.instanceId === undefined || text(value.instanceId, 256))
    && text(value.completedAt, 64) && Number.isFinite(Date.parse(value.completedAt)));
}

export function cookedCount(storage: StoragePort): number {
  return readCooked(storage).length;
}

export function recordCooking(storage: StoragePort, item: Cooked) {
  storage.setItem(COOKED_KEY, JSON.stringify([...readCooked(storage).slice(-499), item]));
}
