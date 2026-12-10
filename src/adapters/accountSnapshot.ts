import { ACTIVE_PLAN_KEY, createActivePlanAdapter } from './activePlan';
import { CUSTOM_PRODUCT_PREFIX, createCustomProductAdapter } from './customProducts';
import { DRAFT_KEY, createGuestDraftAdapter } from './guestDraft';
import { PANTRY_INVENTORY_KEY, createPantryInventoryAdapter } from './pantryInventory';
import { PROFILE_KEY, loadProfile } from './profile';
import { COOKED_KEY, FAVORITES_KEY, FAVORITE_WEEKS_KEY, MENU_HISTORY_KEY, cookedCount, readFavoriteWeeks, readFavorites, readMenuHistory } from './savedMeals';
import { SHOPPING_LIST_KEY, createShoppingListAdapter } from './shoppingList';
import { isCustomProductId } from '../domain/customProducts';
import type { WorkspaceStorage } from './browserWorkspace';

export interface AccountSnapshot {
  version: 1;
  createdAt: number;
  entries: { key: string; value: string }[];
}

const guestKeys: ReadonlySet<string> = new Set([
  DRAFT_KEY, ACTIVE_PLAN_KEY, PANTRY_INVENTORY_KEY, PROFILE_KEY, SHOPPING_LIST_KEY,
  COOKED_KEY, FAVORITES_KEY, FAVORITE_WEEKS_KEY, MENU_HISTORY_KEY,
]);
const maximumBytes = 8_000_000;
const maximumEntries = 2048;
const encoder = new TextEncoder();

function supported(key: string) {
  return guestKeys.has(key) || (key.startsWith(CUSTOM_PRODUCT_PREFIX)
    && isCustomProductId(key.slice(CUSTOM_PRODUCT_PREFIX.length)));
}

function checkSize(raw: string) {
  if (raw.length > maximumBytes || encoder.encode(raw).byteLength > maximumBytes) {
    throw new Error('snapshot-too-large');
  }
}

function parseStoredRecord(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('invalid-snapshot');
  }
}

export function encodeAccountSnapshot(snapshot: AccountSnapshot): string {
  const raw = JSON.stringify(snapshot);
  checkSize(raw);
  return raw;
}

export function decodeAccountSnapshot(raw: unknown): AccountSnapshot {
  if (typeof raw !== 'string') throw new Error('invalid-snapshot');
  checkSize(raw);
  const snapshot = parseStoredRecord(raw);
  if (!snapshot || typeof snapshot !== 'object' || !('version' in snapshot) || snapshot.version !== 1
    || !('createdAt' in snapshot) || typeof snapshot.createdAt !== 'number'
    || !Number.isSafeInteger(snapshot.createdAt) || snapshot.createdAt <= 0
    || !('entries' in snapshot) || !Array.isArray(snapshot.entries) || snapshot.entries.length > maximumEntries) {
    throw new Error('invalid-snapshot');
  }
  const keys = new Set<string>();
  const entries = snapshot.entries.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || !('key' in entry) || typeof entry.key !== 'string'
      || !supported(entry.key) || keys.has(entry.key) || !('value' in entry) || typeof entry.value !== 'string') {
      throw new Error('invalid-snapshot');
    }
    const value = parseStoredRecord(entry.value);
    if (!value || typeof value !== 'object') throw new Error('invalid-snapshot');
    keys.add(entry.key);
    return { key: entry.key, value: entry.value };
  });
  return { version: 1, createdAt: snapshot.createdAt, entries };
}

export function captureGuestSnapshot(storage: WorkspaceStorage, now: number): AccountSnapshot {
  const keys = new Set(guestKeys);
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key !== null && supported(key)) keys.add(key);
  }
  const entries = [...keys].flatMap(key => {
    const value = storage.getItem(key);
    return value === null ? [] : [{ key, value }];
  });
  return decodeAccountSnapshot(encodeAccountSnapshot({ version: 1, createdAt: now, entries }));
}

export async function assertReadableSnapshot(snapshot: AccountSnapshot) {
  const entries = new Map(snapshot.entries.map(({ key, value }) => [key, value]));
  const keys = [...entries.keys()];
  const refuseWrite = () => { throw new Error('Snapshot inspection is read only'); };
  const storage: WorkspaceStorage = {
    length: keys.length,
    key: index => keys[index] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: refuseWrite,
    removeItem: refuseWrite,
  };
  try {
    const records = await Promise.all([
      createGuestDraftAdapter(() => storage).load(),
      createActivePlanAdapter(() => storage).load(),
      createPantryInventoryAdapter(() => storage).load(),
      createShoppingListAdapter(() => storage).load(),
      loadProfile(storage),
    ]);
    if (records.some(({ status }) => status !== 'loaded' && status !== 'missing')) throw new Error('Invalid record');
    readFavorites(storage);
    readMenuHistory(storage);
    readFavoriteWeeks(storage);
    cookedCount(storage);
    const expectedProducts = keys.filter(key => key.startsWith(CUSTOM_PRODUCT_PREFIX)).length;
    if (createCustomProductAdapter(() => storage).list().length !== expectedProducts) throw new Error('Invalid product');
  } catch { throw new Error('invalid-snapshot'); }
}
