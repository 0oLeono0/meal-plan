import { browserStorage } from './browserWorkspace';
import { manualShoppingFields, positiveShoppingQuantity, SHOPPING_NAME_LIMIT, shoppingDepartments, shoppingProduce, shoppingUnits, type ShoppingListState } from '../domain/shoppingList';
import { decodeRational, dimension, encodeRational, type Quantity } from '../domain/quantities';
import type { Unit } from '../domain/settings';

export const SHOPPING_LIST_KEY = 'mealplan:guest:shopping:v1';
export const SHOPPING_LIST_MAX_BYTES = 512_000;
const maxRows = 1024;
const storageSize = (raw: string) => raw.length <= SHOPPING_LIST_MAX_BYTES && new TextEncoder().encode(raw).byteLength <= SHOPPING_LIST_MAX_BYTES;
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
type ShoppingRead = { readonly status: 'loaded'; readonly state: ShoppingListState; readonly revision: string };
export type ShoppingListLoad = ShoppingRead | { readonly status: 'missing'; readonly revision: null } | { readonly status: 'corrupt' | 'error' };
type ShoppingWrite = ShoppingRead | { readonly status: 'conflict' | 'error' };
export interface ShoppingListPort {
  load(): ShoppingListLoad;
  save(state: ShoppingListState, expectedRevision: string | null): ShoppingWrite;
}

function invalid(): never { throw new RangeError('INVALID_SHOPPING_LIST'); }
function object(value: unknown, keys: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).sort().join(',') !== keys) return invalid();
  return value as Record<string, unknown>;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length > maxRows) return invalid();
  return value;
}
function label(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max || !value.trim()) return invalid();
  return value;
}
function unit(value: unknown): Unit {
  return shoppingUnits.find(candidate => candidate === value) ?? invalid();
}
function quantity(value: unknown): Quantity {
  const entry = object(value, 'amount,unit');
  return positiveShoppingQuantity({ amount: decodeRational(entry.amount), unit: unit(entry.unit) });
}
function measureUnit(measure: unknown, allowZero: boolean): Unit {
  if (!Array.isArray(measure) || measure.length !== 3) return invalid();
  const amount = decodeRational({ numerator: measure[1], denominator: measure[2] });
  if (amount.numerator < 0n || (!allowZero && amount.numerator === 0n)) return invalid();
  return unit(measure[0]);
}
function basisUnit(value: string): Unit {
  const measures: unknown = JSON.parse(value);
  if (!Array.isArray(measures) || measures.length !== 3) return invalid();
  const units = measures.map(measure => measureUnit(measure, true));
  if (units[0] !== units[1] || units[1] !== units[2]) return invalid();
  return units[2];
}
function calculatedId(value: unknown): string {
  const id = label(value, 4096);
  const tuple: unknown = JSON.parse(id);
  if (!Array.isArray(tuple) || tuple.length !== 3 || tuple[0] !== 'calculated') return invalid();
  label(tuple[1], 256);
  label(tuple[2], 256);
  return id;
}
function manualId(value: unknown): string {
  if (typeof value !== 'string' || !/^manual:[a-f\d]{32}$/.test(value)) return invalid();
  return value;
}
function decodeResetFields(entry: Record<string, unknown>) {
  return { variantId: label(entry.variantId, 256), id: calculatedId(entry.id), name: label(entry.name, 4096) };
}
function unique(keys: readonly string[]) {
  if (new Set(keys).size !== keys.length) return invalid();
}

function decode(value: unknown): ShoppingListState {
  const hasChecks = value !== null && typeof value === 'object' && 'checks' in value;
  const root = object(value, hasChecks ? 'checks,edits,manual,resets,schemaVersion,scope' : 'edits,manual,resets,schemaVersion,scope');
  if (root.schemaVersion !== 1) return invalid();
  const manual = list(root.manual).map(value => {
    const entry = object(value, 'department,id,name,produce,quantity');
    return { id: manualId(entry.id), ...manualShoppingFields({ name: label(entry.name, SHOPPING_NAME_LIMIT), quantity: quantity(entry.quantity),
      department: shoppingDepartments.find(department => department === entry.department) ?? invalid(),
      produce: entry.produce === null ? null : shoppingProduce.find(produce => produce === entry.produce) ?? invalid() }) };
  });
  const edits = list(root.edits).map(value => {
    const entry = object(value, 'basis,hidden,id,name,quantity,variantId');
    if (typeof entry.hidden !== 'boolean' || (!entry.hidden && entry.quantity === null) || (entry.hidden && entry.quantity !== null)) return invalid();
    const basis = label(entry.basis, 1800);
    const baseUnit = basisUnit(basis);
    const edited = entry.quantity === null ? null : quantity(entry.quantity);
    if (edited && dimension(baseUnit) !== dimension(edited.unit)) return invalid();
    return { ...decodeResetFields(entry), basis, hidden: entry.hidden, quantity: edited };
  });
  const resets = list(root.resets).map(value => decodeResetFields(object(value, 'id,name,variantId')));
  const checks = (hasChecks ? list(root.checks) : []).map(value => {
    const entry = object(value, 'basis,id,name,quantity,variantId');
    const quantity = label(entry.quantity, 600);
    const quantityUnit = measureUnit(JSON.parse(quantity), false);
    if (entry.variantId === null) {
      if (entry.basis !== null) return invalid();
      return { variantId: null, id: manualId(entry.id), name: label(entry.name, SHOPPING_NAME_LIMIT), basis: null, quantity };
    }
    const basis = label(entry.basis, 1800);
    if (basisUnit(basis) !== quantityUnit) return invalid();
    return { ...decodeResetFields(entry), basis, quantity };
  });
  unique(manual.map(row => row.id));
  unique(edits.map(row => JSON.stringify([row.variantId, row.id])));
  unique(resets.map(row => JSON.stringify([row.variantId, row.id])));
  unique(checks.map(row => JSON.stringify([row.variantId, row.id])));
  return { schemaVersion: 1, scope: label(root.scope, 4096), manual, edits, resets, checks };
}

function encode(state: ShoppingListState) {
  return { ...state, manual: state.manual.map(row => ({ ...row, quantity: { unit: row.quantity.unit, amount: encodeRational(row.quantity.amount) } })),
    edits: state.edits.map(row => ({ ...row, quantity: row.quantity && { unit: row.quantity.unit, amount: encodeRational(row.quantity.amount) } })) };
}

export function createShoppingListAdapter(getStorage: () => StoragePort = browserStorage): ShoppingListPort {
  return {
    load() {
      let raw: string | null;
      try { raw = getStorage().getItem(SHOPPING_LIST_KEY); } catch { return { status: 'error' }; }
      if (raw === null) return { status: 'missing', revision: null };
      if (!storageSize(raw)) return { status: 'corrupt' };
      try { return { status: 'loaded', state: decode(JSON.parse(raw)), revision: raw }; } catch { return { status: 'corrupt' }; }
    },
    save(state, expectedRevision) {
      try {
        const storage = getStorage();
        if (storage.getItem(SHOPPING_LIST_KEY) !== expectedRevision) return { status: 'conflict' };
        if ([state.manual, state.edits, state.resets, state.checks].some(rows => rows.length > maxRows)) return { status: 'error' };
        const encoded = encode(state);
        const next = decode(encoded);
        const revision = JSON.stringify(encoded);
        if (!storageSize(revision)) return { status: 'error' };
        storage.setItem(SHOPPING_LIST_KEY, revision);
        return { status: 'loaded', state: next, revision };
      } catch { return { status: 'error' }; }
    },
  };
}
