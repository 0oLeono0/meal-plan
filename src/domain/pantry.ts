import type { PantrySnapshotRow } from './appliedSettings';
import type { FoodProfile } from './catalog';
import { add, compare, convertQuantity, rational, subtract, type Quantity } from './quantities';
import type { Unit } from './settings';

export const ediblePantryProducts = [
  { productId: 'chicken', pantryId: 'pantry-chicken-fillet', profileId: 'usda-171077-raw' },
  { productId: 'egg', pantryId: 'pantry-egg-mass', profileId: 'usda-171287-raw' },
] as const;

export function needsPantryWeightConfirmation(productId: string, unit: Unit | undefined): boolean {
  return (unit === 'g' || unit === 'kg') && ediblePantryProducts.some(product => product.productId === productId);
}

/** Canonical IDs retain their issued snapshot semantics. Pantry-only IDs require the specific edible profile. */
export function matchesPantryFood(pantryId: string, food: Pick<FoodProfile, 'productId' | 'profileId'>): boolean {
  const edible = ediblePantryProducts.find(product => product.pantryId === pantryId);
  return edible ? food.productId === edible.productId && food.profileId === edible.profileId : pantryId === food.productId;
}

export type PantryIssue = 'UNKNOWN_PANTRY_QUANTITY' | 'INCOMPATIBLE_PANTRY_UNIT';

/** One allocator per candidate, consuming each stock row at most up to its available quantity. */
export function createPantryAllocator(rows: readonly PantrySnapshotRow[]) {
  const stock = new Map(rows.flatMap(row => row.quantity.status === 'known' ? [[row.productId, row.quantity.value] as const] : []));
  return (food: FoodProfile, required: Quantity) => {
    let covered = rational(0n);
    let issue: PantryIssue | null = null;
    for (const row of rows) {
      if (!matchesPantryFood(row.productId, food)) continue;
      const remainder = stock.get(row.productId);
      if (!remainder) {
        issue ??= 'UNKNOWN_PANTRY_QUANTITY';
        continue;
      }
      try {
        const available = convertQuantity(remainder, required.unit, food, food.conversions);
        const needed = subtract(required.amount, covered);
        const used = compare(available.amount, needed) > 0 ? needed : available.amount;
        const consumed = convertQuantity({ ...required, amount: used }, remainder.unit, food, food.conversions);
        stock.set(row.productId, { ...remainder, amount: subtract(remainder.amount, consumed.amount) });
        covered = add(covered, used);
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'INCOMPATIBLE_DIMENSION') throw error;
        issue ??= 'INCOMPATIBLE_PANTRY_UNIT';
      }
    }
    return { covered: { ...required, amount: covered }, purchase: { ...required, amount: subtract(required.amount, covered) },
      issue: covered.numerator > 0n ? null : issue };
  };
}
