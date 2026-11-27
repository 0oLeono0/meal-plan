import type { ActivePlanEnvelope } from './plan';
import type { PlanProjection, ProjectionRow } from './planProjection';
import { convertQuantity, dimension, divide, MAX_EXACT_DIGITS, multiply, normalizeQuantity, parseDraftQuantity, rational, roundHalfUp } from './quantities';
import type { Quantity } from './quantities';
import type { Unit } from './settings';

export const shoppingDepartments = ['Овощи и фрукты', 'Мясо и рыба', 'Молочное', 'Бакалея', 'Хлеб', 'Прочее'] as const;
export const shoppingUnits = ['g', 'kg', 'ml', 'l', 'pcs'] as const;
export const shoppingProduce = ['Овощи', 'Фрукты'] as const;
export const SHOPPING_NAME_LIMIT = 120;
const EDITED_QUANTITY_DIGITS = 32;
export type ShoppingDepartment = typeof shoppingDepartments[number];
export type ShoppingProduce = typeof shoppingProduce[number];
const aliases = new Map<string, ShoppingDepartment>([
  ...shoppingDepartments.map(department => [department, department] as const),
  ['Овощи', 'Овощи и фрукты'], ['Фрукты', 'Овощи и фрукты'],
  ['Мясо', 'Мясо и рыба'], ['Мясо и птица', 'Мясо и рыба'], ['Рыба', 'Мясо и рыба'], ['Молочные продукты', 'Молочное'],
  ['Крупы', 'Бакалея'], ['Крупы и мука', 'Бакалея'], ['Крупы и макароны', 'Бакалея'], ['Бобовые', 'Бакалея'],
]);

export interface ManualShoppingFields {
  readonly name: string;
  readonly quantity: Quantity;
  readonly department: ShoppingDepartment;
  readonly produce: ShoppingProduce | null;
}
interface ManualItem extends ManualShoppingFields { readonly id: string }
interface CalculatedEdit {
  readonly variantId: string;
  readonly id: string;
  readonly name: string;
  readonly basis: string;
  readonly quantity: Quantity | null;
  readonly hidden: boolean;
}
type ShoppingReset = Pick<CalculatedEdit, 'variantId' | 'id' | 'name'>;
export interface ShoppingListState {
  readonly schemaVersion: 1;
  readonly scope: string;
  readonly manual: readonly ManualItem[];
  readonly edits: readonly CalculatedEdit[];
  readonly resets: readonly ShoppingReset[];
}
type ShoppingRow = (ManualItem & { readonly kind: 'manual'; readonly costKopecks: null })
  | (ManualItem & { readonly kind: 'calculated'; readonly costKopecks: bigint; readonly source: ProjectionRow });
type PurchaseProjection = Pick<PlanProjection, 'variantId' | 'purchases'>;

/** The first variant and generation seed are stable when a variant is edited, selected or appended. */
export function shoppingScope(plan: ActivePlanEnvelope): string {
  return JSON.stringify([plan.inputs.seed, plan.inputs.startDate, plan.inputs.catalogVersion, plan.variants[0].id]);
}
export function createShoppingList(scope: string): ShoppingListState {
  return { schemaVersion: 1, scope, manual: [], edits: [], resets: [] };
}
export function calculatedShoppingId(row: Pick<ProjectionRow, 'productId' | 'profileId'>): string {
  return JSON.stringify(['calculated', row.productId, row.profileId]);
}
export function shoppingBasis(row: ProjectionRow): string {
  return JSON.stringify([row.required, row.covered, row.purchase].map(input => {
    const quantity = normalizeQuantity(input);
    return [quantity.unit, quantity.amount.numerator.toString(), quantity.amount.denominator.toString()];
  }));
}

export function shoppingQuantity(raw: string, unit: Unit): Quantity {
  const text = raw.trim();
  const fraction = text.length <= MAX_EXACT_DIGITS * 2 + 1 && /^(\d+)\/(\d+)$/.exec(text);
  const amount = fraction ? rational(BigInt(fraction[1]), BigInt(fraction[2])) : parseDraftQuantity(raw);
  return positiveShoppingQuantity({ amount, unit });
}
export function positiveShoppingQuantity(quantity: Quantity): Quantity {
  const { unit } = quantity;
  const amount = rational(quantity.amount.numerator, quantity.amount.denominator);
  // Leave room for unit conversion and multiplication by the exact catalog price.
  if (!shoppingUnits.includes(unit) || amount.numerator <= 0n || amount.numerator.toString().length > EDITED_QUANTITY_DIGITS
    || amount.denominator.toString().length > EDITED_QUANTITY_DIGITS) throw new RangeError('INVALID_SHOPPING_QUANTITY');
  return { amount, unit };
}

export function manualShoppingFields(fields: ManualShoppingFields): ManualShoppingFields {
  const name = fields.name.trim();
  if (!name || name.length > SHOPPING_NAME_LIMIT || /[\r\n]/.test(name)) throw new RangeError('INVALID_SHOPPING_NAME');
  if (!shoppingDepartments.includes(fields.department) || (fields.produce !== null
    && (fields.department !== 'Овощи и фрукты' || !shoppingProduce.includes(fields.produce)))) throw new RangeError('INVALID_SHOPPING_DEPARTMENT');
  return { name, quantity: positiveShoppingQuantity(fields.quantity), department: fields.department, produce: fields.produce };
}

export function putManualShoppingItem(state: ShoppingListState, id: string, input: ManualShoppingFields): ShoppingListState {
  const item = { ...manualShoppingFields(input), id };
  const manual = state.manual.some(row => row.id === id) ? state.manual.map(row => row.id === id ? item : row) : [...state.manual, item];
  return { ...state, manual };
}
export function removeManualShoppingItem(state: ShoppingListState, id: string): ShoppingListState {
  return { ...state, manual: state.manual.filter(row => row.id !== id) };
}

function putCalculatedEdit(state: ShoppingListState, variantId: string, row: ProjectionRow, quantity: Quantity | null, hidden: boolean): ShoppingListState {
  const id = calculatedShoppingId(row);
  const edits = state.edits.filter(edit => edit.variantId !== variantId || edit.id !== id);
  if (quantity || hidden) edits.push({ variantId, id, name: row.name, basis: shoppingBasis(row), quantity, hidden });
  return { ...state, edits };
}
export function setShoppingQuantity(state: ShoppingListState, variantId: string, row: ProjectionRow, input: Quantity): ShoppingListState {
  const quantity = positiveShoppingQuantity(input);
  if (dimension(row.purchase.unit) !== dimension(quantity.unit)) throw new RangeError('INVALID_SHOPPING_QUANTITY');
  const same = quantity.unit === row.purchase.unit && quantity.amount.numerator === row.purchase.amount.numerator && quantity.amount.denominator === row.purchase.amount.denominator;
  return putCalculatedEdit(state, variantId, row, same ? null : quantity, false);
}
export function hideShoppingPurchase(state: ShoppingListState, variantId: string, row: ProjectionRow): ShoppingListState {
  return putCalculatedEdit(state, variantId, row, null, true);
}

export function reconcileShoppingList(state: ShoppingListState, projections: readonly PurchaseProjection[]) {
  if (!state.edits.length) return { state, resets: [] };
  const baselines = new Map(projections.map(projection => [projection.variantId, new Map(projection.purchases.map(row => [calculatedShoppingId(row), shoppingBasis(row)]))]));
  const stale = state.edits.filter(edit => baselines.get(edit.variantId)?.get(edit.id) !== edit.basis);
  if (!stale.length) return { state, resets: [] };
  const resets: ShoppingReset[] = [...state.resets];
  for (const { variantId, id, name } of stale) {
    if (baselines.has(variantId) && !resets.some(entry => entry.variantId === variantId && entry.id === id)) resets.push({ variantId, id, name });
  }
  return { state: { ...state, edits: state.edits.filter(edit => !stale.includes(edit)), resets }, resets: stale.map(edit => edit.name) };
}

export function selectShoppingList(projection: PurchaseProjection, state: ShoppingListState) {
  const edits = new Map(state.edits.filter(edit => edit.variantId === projection.variantId).map(edit => [edit.id, edit]));
  const rows: ShoppingRow[] = [];
  for (const source of projection.purchases) {
    const id = calculatedShoppingId(source);
    const candidate = edits.get(id);
    const edit = candidate && candidate.basis === shoppingBasis(source) ? candidate : undefined;
    if (edit?.hidden) continue;
    const quantity = edit?.quantity ?? source.purchase;
    const costKopecks = edit?.quantity ? roundHalfUp(multiply(source.costs.exact.purchase,
      divide(convertQuantity(quantity, source.purchase.unit).amount, source.purchase.amount)), 2) : source.costs.kopecks.purchase;
    const produce = source.category === 'Овощи' || source.category === 'Фрукты' ? source.category : null;
    rows.push({ kind: 'calculated', id, name: source.name, quantity, costKopecks, department: aliases.get(source.category) ?? 'Прочее', produce, source });
  }
  for (const row of state.manual) rows.push({ ...row, kind: 'manual', costKopecks: null });
  return { rows, totalKopecks: rows.reduce((total, row) => total + (row.costKopecks ?? 0n), 0n), hasUnknownPrices: rows.some(row => row.costKopecks === null) };
}
