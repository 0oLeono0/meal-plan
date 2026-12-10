import { formatExact, normalizeQuantity, parseDraftQuantity } from './quantities';
import type { ManualNutrition } from './settings';

export const customProductUnits = ['g', 'kg'] as const;
export const customProductNameLimit = 100;
export const nutritionFields = {
  calories: 'Калории, ккал',
  protein: 'Белки, г',
  fat: 'Жиры, г',
  carbohydrates: 'Углеводы, г',
} as const;
export const customNutritionKeys = Object.keys(nutritionFields) as (keyof ManualNutrition)[];

export interface CustomProduct {
  readonly id: string;
  readonly name: string;
  readonly per100g: Readonly<ManualNutrition>;
}
export type CustomProductInput = { name: string; quantity: string; unit: typeof customProductUnits[number] } & ManualNutrition;
type CustomProductErrors = Partial<Record<Exclude<keyof CustomProductInput, 'unit'>, string>>;

export function isCustomProductId(id: string) {
  return /^custom-[a-f0-9]{32}$/.test(id);
}

export function normalizeCustomProductName(value: string) {
  return value.trim().normalize('NFC');
}

export function validateCustomProductInput(input: CustomProductInput) {
  const errors: CustomProductErrors = {};
  const name = normalizeCustomProductName(input.name);
  if (!name || name.length > customProductNameLimit) errors.name = 'Укажите название до 100 символов';
  try {
    const quantity = normalizeQuantity({ amount: parseDraftQuantity(input.quantity), unit: input.unit });
    if (quantity.amount.numerator <= 0n) throw new RangeError('INVALID_WEIGHT');
  } catch {
    errors.quantity = 'Введите вес больше нуля';
  }
  const per100g: ManualNutrition = { calories: '', protein: '', fat: '', carbohydrates: '' };
  for (const key of customNutritionKeys) {
    try { per100g[key] = formatExact(parseDraftQuantity(input[key])); }
    catch { errors[key] = 'Введите число от 0'; }
  }
  return { errors, name, per100g };
}
