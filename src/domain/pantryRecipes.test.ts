import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../data/catalog';
import type { PantrySnapshotRow } from './appliedSettings';
import { findPantryRecipes } from './pantryRecipes';
import { decimal } from './quantities';
import type { Unit } from './settings';

const pollock = bundledCatalog.recipes.find(recipe => recipe.id === 'familiar-pollock-potato-carrot')!;
const carrot = pollock.ingredients.find(ingredient => ingredient.productId === 'carrot')!;
const potato = pollock.ingredients.find(ingredient => ingredient.productId === 'potato')!;
const stock = (productId: string, value: string, unit: Unit): PantrySnapshotRow => ({
  productId, expiresSoon: false, quantity: { status: 'known', value: { amount: decimal(value), unit } },
});

describe('pantry recipe matches', () => {
  it('ranks exact coverage and reports the missing amount in a compatible unit', () => {
    const recipes = [pollock, { ...pollock, id: 'carrot-potato', ingredients: [carrot, potato] }];
    const { matches } = findPantryRecipes({ ...bundledCatalog, recipes }, [
      stock('carrot', '0.05', 'kg'), stock('potato', '0.4', 'kg'),
    ]);

    expect(matches.map(match => [match.recipe.id, match.percent])).toEqual([['carrot-potato', 50], [pollock.id, 17]]);
    expect(matches[0].missing.map(({ food, quantity }) => [food.productId, quantity])).toEqual([
      ['carrot', { amount: decimal('150'), unit: 'g' }],
    ]);
  });

  it('combines duplicate ingredient lines and evaluates every recipe against the same stock', () => {
    const recipes = [
      { ...pollock, id: 'two-carrot-lines', ingredients: [carrot, carrot] },
      { ...pollock, id: 'one-carrot-line', ingredients: [carrot] },
    ];
    const { matches } = findPantryRecipes({ ...bundledCatalog, recipes }, [stock('carrot', '250', 'g')]);

    expect(matches.map(match => [match.recipe.id, match.percent])).toEqual([['one-carrot-line', 100], ['two-carrot-lines', 0]]);
    expect(matches[1].missing.map(row => row.quantity.amount)).toEqual([decimal('150')]);
  });

  it('omits recipes that lack any compatible known stock', () => {
    expect(findPantryRecipes({ ...bundledCatalog, recipes: [pollock] }, [
      stock('carrot', '1000', 'ml'),
      { productId: 'potato', expiresSoon: false, quantity: { status: 'unknown' } },
    ])).toEqual({ matches: [], unavailable: 0 });
  });

  it('keeps calculable recommendations when another recipe exceeds the exact arithmetic limit', () => {
    const recipes = [pollock, { ...pollock, id: 'just-potato', ingredients: [potato] }];
    const results = findPantryRecipes({ ...bundledCatalog, recipes }, [
      stock('carrot', `0.${'0'.repeat(253)}1`, 'g'), stock('potato', '400', 'g'),
    ]);

    expect(results).toMatchObject({ unavailable: 1, matches: [{ recipe: { id: 'just-potato' }, percent: 100 }] });
  });

  it('does not let an ingredient without a conversion to its reference unit break the list', () => {
    const unconvertible = { ...carrot, quantity: { amount: decimal('1'), unit: 'ml' as const } };
    const recipes = [pollock, { ...pollock, id: 'carrot-in-ml', ingredients: [unconvertible] }];
    const results = findPantryRecipes({ ...bundledCatalog, recipes }, [stock('carrot', '200', 'g')]);

    expect(results).toMatchObject({ unavailable: 1, matches: [{ recipe: { id: pollock.id } }] });
  });
});
