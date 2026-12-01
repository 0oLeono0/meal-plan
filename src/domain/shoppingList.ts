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

// Keep shopping labels separate from the source descriptions of edible quantities.
const shoppingNames = new Map([
  ['usda-170026-raw', 'Картофель'],
  ['usda-170457-raw', 'Помидоры'],
  ['usda-169975-raw', 'Белокочанная капуста'],
  ['usda-169756-raw', 'Белый длиннозёрный рис'],
  ['usda-170685-raw', 'Обжаренная гречневая крупа'],
  ['usda-169702-raw', 'Пшено'],
  ['usda-168933-raw', 'Манная крупа'],
  ['usda-169761-raw', 'Пшеничная мука'],
  ['usda-173468-raw', 'Соль'],
  ['usda-171287-raw', 'Яйца'],
  ['usda-171077-raw', 'Куриное филе'],
  ['usda-172420-dry', 'Красная чечевица'],
  ['usda-171025-ready', 'Подсолнечное масло'],
  ['usda-170000-raw', 'Репчатый лук'],
  ['usda-171688-raw', 'Яблоко'],
  ['usda-172688-ready', 'Цельнозерновой пшеничный хлеб'],
  ['usda-172217-ready', 'Молоко 3,25%'],
  ['usda-173904-dry', 'Овсяные хлопья'],
  ['usda-173800-drained', 'Нут консервированный'],
  ['usda-174285-drained', 'Красная консервированная фасоль'],
  ['usda-168409-raw', 'Огурец'],
  ['usda-174515-raw', 'Филе грудки индейки'],
  ['usda-173725-raw', 'Филе минтая'],
  ['usda-171955-raw', 'Филе атлантической трески'],
  ['usda-174030-raw', 'Говяжий фарш 10%'],
  ['usda-168927-dry', 'Пшеничные макароны'],
  ['usda-168249-raw', 'Свиная вырезка'],
]);

export function shoppingProductName({ profileId, name }: Pick<ProjectionRow, 'profileId' | 'name'>): string {
  return shoppingNames.get(profileId) ?? name;
}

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
interface ShoppingCheck {
  readonly variantId: string | null;
  readonly id: string;
  readonly name: string;
  readonly basis: string | null;
  readonly quantity: string;
}
export interface ShoppingListState {
  readonly schemaVersion: 1;
  readonly scope: string;
  readonly manual: readonly ManualItem[];
  readonly edits: readonly CalculatedEdit[];
  readonly resets: readonly ShoppingReset[];
  readonly checks: readonly ShoppingCheck[];
}
type ShoppingRow = ManualItem & { readonly purchased: boolean } & (
  { readonly kind: 'manual'; readonly costKopecks: null }
  | { readonly kind: 'calculated'; readonly costKopecks: bigint; readonly source: ProjectionRow }
);
type PurchaseProjection = Pick<PlanProjection, 'variantId' | 'purchases'>;

/** The first variant and generation seed are stable when a variant is edited, selected or appended. */
export function shoppingScope(plan: ActivePlanEnvelope, epoch?: number): string {
  return JSON.stringify([plan.inputs.seed, plan.inputs.startDate, plan.inputs.catalogVersion, plan.variants[0].id, ...(epoch === undefined ? [] : [epoch])]);
}
export function createShoppingList(scope: string): ShoppingListState {
  return { schemaVersion: 1, scope, manual: [], edits: [], resets: [], checks: [] };
}
export function calculatedShoppingId(row: Pick<ProjectionRow, 'productId' | 'profileId'>): string {
  return JSON.stringify(['calculated', row.productId, row.profileId]);
}
function quantityTuple(input: Quantity) {
  const { unit, amount } = normalizeQuantity(input);
  return [unit, amount.numerator.toString(), amount.denominator.toString()];
}
export function shoppingBasis(row: ProjectionRow): string {
  return JSON.stringify([row.required, row.covered, row.purchase].map(quantityTuple));
}
function quantityKey(quantity: Quantity) {
  return JSON.stringify(quantityTuple(quantity));
}
function rowKey(variantId: string | null, id: string) {
  return JSON.stringify([variantId, id]);
}
function retainMatchingCheck(state: ShoppingListState, variantId: string | null, id: string, basis: string | null, quantity: Quantity | null) {
  const key = quantity && quantityKey(quantity);
  return state.checks.filter(check => check.variantId !== variantId || check.id !== id || (check.basis === basis && check.quantity === key));
}
export function setShoppingPurchased(state: ShoppingListState, variantId: string, row: ShoppingRow, purchased: boolean): ShoppingListState {
  const variant = row.kind === 'calculated' ? variantId : null;
  const checks = state.checks.filter(check => check.variantId !== variant || check.id !== row.id);
  if (purchased) checks.push({ variantId: variant, id: row.id, name: row.name,
    basis: row.kind === 'calculated' ? shoppingBasis(row.source) : null, quantity: quantityKey(row.quantity) });
  return { ...state, checks };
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
  return { ...state, manual, checks: retainMatchingCheck(state, null, id, null, item.quantity) };
}
export function removeManualShoppingItem(state: ShoppingListState, id: string): ShoppingListState {
  return { ...state, manual: state.manual.filter(row => row.id !== id), checks: retainMatchingCheck(state, null, id, null, null) };
}

function putCalculatedEdit(state: ShoppingListState, variantId: string, row: ProjectionRow, quantity: Quantity | null, hidden: boolean): ShoppingListState {
  const id = calculatedShoppingId(row);
  const basis = shoppingBasis(row);
  const edits = state.edits.filter(edit => edit.variantId !== variantId || edit.id !== id);
  if (quantity || hidden) edits.push({ variantId, id, name: shoppingProductName(row), basis, quantity, hidden });
  return { ...state, edits, checks: retainMatchingCheck(state, variantId, id, basis, hidden ? null : quantity ?? row.purchase) };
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
  if (!state.edits.length && !state.checks.some(check => check.variantId !== null)) return { state, resets: [] };
  const baselines = new Map(projections.map(projection => [projection.variantId, new Map(projection.purchases.map(row => [calculatedShoppingId(row), shoppingBasis(row)]))]));
  const stale = state.edits.filter(edit => baselines.get(edit.variantId)?.get(edit.id) !== edit.basis);
  const staleChecks = state.checks.filter(check => check.variantId !== null && baselines.get(check.variantId)?.get(check.id) !== check.basis);
  if (!stale.length && !staleChecks.length) return { state, resets: [] };
  const resets: ShoppingReset[] = [...state.resets];
  for (const { variantId, id, name } of [...stale, ...staleChecks]) {
    if (variantId !== null && baselines.has(variantId) && !resets.some(entry => entry.variantId === variantId && entry.id === id)) resets.push({ variantId, id, name });
  }
  return { state: { ...state, edits: state.edits.filter(edit => !stale.includes(edit)), checks: state.checks.filter(check => !staleChecks.includes(check)), resets },
    resets: [...new Set([...stale, ...staleChecks].map(entry => entry.name))] };
}

export function selectShoppingList(projection: PurchaseProjection, state: ShoppingListState) {
  const edits = new Map(state.edits.filter(edit => edit.variantId === projection.variantId).map(edit => [edit.id, edit]));
  const checks = new Map(state.checks.map(check => [rowKey(check.variantId, check.id), check]));
  function isPurchased(variantId: string | null, id: string, basis: string | null, quantity: Quantity) {
    const check = checks.get(rowKey(variantId, id));
    return !!check && check.basis === basis && check.quantity === quantityKey(quantity);
  }
  const rows: ShoppingRow[] = [];
  for (const source of projection.purchases) {
    const id = calculatedShoppingId(source);
    const candidate = edits.get(id);
    const basis = shoppingBasis(source);
    const edit = candidate?.basis === basis ? candidate : undefined;
    if (edit?.hidden) continue;
    const quantity = edit?.quantity ?? source.purchase;
    const costKopecks = edit?.quantity ? roundHalfUp(multiply(source.costs.exact.purchase,
      divide(convertQuantity(quantity, source.purchase.unit).amount, source.purchase.amount)), 2) : source.costs.kopecks.purchase;
    const produce = source.category === 'Овощи' || source.category === 'Фрукты' ? source.category : null;
    rows.push({ kind: 'calculated', id, name: shoppingProductName(source), quantity, costKopecks, department: aliases.get(source.category) ?? 'Прочее', produce, source,
      purchased: isPurchased(projection.variantId, id, basis, quantity) });
  }
  for (const row of state.manual) rows.push({ ...row, kind: 'manual', costKopecks: null, purchased: isPurchased(null, row.id, null, row.quantity) });
  const groups = shoppingDepartments.flatMap(category => {
    const inDepartment = rows.filter(row => row.department === category);
    if (!inDepartment.length) return [];
    const purchased = inDepartment.filter(row => row.purchased);
    return [{ category, rows: [...inDepartment.filter(row => !row.purchased), ...purchased], purchasedCount: purchased.length }];
  });
  return { rows, groups, purchasedCount: groups.reduce((total, group) => total + group.purchasedCount, 0),
    totalKopecks: rows.reduce((total, row) => total + (row.costKopecks ?? 0n), 0n), hasUnknownPrices: rows.some(row => row.costKopecks === null) };
}
