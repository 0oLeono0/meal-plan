import type { PantrySnapshotRow } from './appliedSettings';
import type { Catalog, FoodProfile, Recipe } from './catalog';
import { createPantryAllocator } from './pantry';
import { addQuantities, convertQuantity, normalizeQuantity, type Quantity } from './quantities';

type RecipeIngredient = { food: FoodProfile; quantity: Quantity };

export interface PantryRecipeMatch {
  recipe: Recipe;
  percent: number;
  missing: readonly RecipeIngredient[];
}

const foodKey = ({ productId, profileId }: Pick<FoodProfile, 'productId' | 'profileId'>) => JSON.stringify([productId, profileId]);
const byName = new Intl.Collator('ru');

function matchRecipe(recipe: Recipe, foods: ReadonlyMap<string, FoodProfile>, stock: readonly PantrySnapshotRow[]) {
  const required = new Map<string, RecipeIngredient>();
  for (const ingredient of recipe.ingredients) {
    const food = foods.get(foodKey(ingredient));
    if (!food) throw new RangeError('UNKNOWN_RECIPE_FOOD');
    const quantity = normalizeQuantity(food.nutrition.status === 'known'
      ? convertQuantity(ingredient.quantity, food.nutrition.reference.unit, food, food.conversions)
      : ingredient.quantity);
    const key = JSON.stringify([food.productId, food.profileId, quantity.unit]);
    const existing = required.get(key);
    required.set(key, { food, quantity: existing ? addQuantities(existing.quantity, quantity) : quantity });
  }
  const allocateStock = createPantryAllocator(stock);
  const missing: RecipeIngredient[] = [];
  let hasStock = false;
  for (const { food, quantity } of required.values()) {
    const { covered, purchase } = allocateStock(food, quantity);
    hasStock ||= covered.amount.numerator > 0n;
    if (purchase.amount.numerator > 0n) missing.push({ food, quantity: purchase });
  }
  if (!hasStock) return null;
  const total = required.size;
  const complete = total - missing.length;
  const percent = missing.length ? Math.min(99, Math.round(100 * complete / total)) : 100;
  return { recipe, percent, missing, complete, total };
}

export function findPantryRecipes(catalog: Catalog, stock: readonly PantrySnapshotRow[]): {
  matches: readonly PantryRecipeMatch[];
  unavailable: number;
} {
  if (!stock.some(row => row.quantity.status === 'known')) return { matches: [], unavailable: 0 };
  const foods = new Map(catalog.foods.map(food => [foodKey(food), food]));
  const matches: NonNullable<ReturnType<typeof matchRecipe>>[] = [];
  let unavailable = 0;
  for (const recipe of catalog.recipes) {
    try {
      const match = matchRecipe(recipe, foods, stock);
      if (match) matches.push(match);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      unavailable++;
    }
  }
  matches.sort((a, b) => b.complete * a.total - a.complete * b.total || byName.compare(a.recipe.name, b.recipe.name));
  return { matches, unavailable };
}
