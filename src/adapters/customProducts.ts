import { browserStorage } from './browserWorkspace';
import { customNutritionKeys, customProductNameLimit, isCustomProductId, normalizeCustomProductName, type CustomProduct } from '../domain/customProducts';
import { formatExact, parseDraftQuantity } from '../domain/quantities';
import type { ManualNutrition } from '../domain/settings';

export const CUSTOM_PRODUCT_PREFIX = 'mealplan:guest:custom-product:v1:';
type ProductStorage = Pick<Storage, 'getItem' | 'setItem' | 'length' | 'key'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function parseProduct(id: string, value: unknown): CustomProduct | undefined {
  if (!isCustomProductId(id) || !isRecord(value) || typeof value.name !== 'string' || !isRecord(value.per100g)) return;
  const name = normalizeCustomProductName(value.name);
  if (!name || name.length > customProductNameLimit) return;
  const per100g: ManualNutrition = { calories: '', protein: '', fat: '', carbohydrates: '' };
  for (const key of customNutritionKeys) {
    const amount = value.per100g[key];
    if (typeof amount !== 'string') return;
    try { per100g[key] = formatExact(parseDraftQuantity(amount)); }
    catch { return; }
  }
  return { id, name, per100g };
}

export function createCustomProductAdapter(getStorage: () => ProductStorage = browserStorage) {
  return {
    list(): CustomProduct[] {
      try {
        const storage = getStorage();
        const products: CustomProduct[] = [];
        for (let index = 0; index < storage.length; index++) {
          const key = storage.key(index);
          if (!key?.startsWith(CUSTOM_PRODUCT_PREFIX)) continue;
          const raw = storage.getItem(key);
          if (!raw || raw.length > 2000) continue;
          try {
            const product = parseProduct(key.slice(CUSTOM_PRODUCT_PREFIX.length), JSON.parse(raw));
            if (product) products.push(product);
          } catch { /* A damaged entry does not hide the rest of the personal catalog. */ }
        }
        return products;
      } catch {
        return [];
      }
    },
    save(product: CustomProduct): boolean {
      const parsed = parseProduct(product.id, product);
      if (!parsed) return false;
      try {
        // Separate keys keep inserts from different tabs from overwriting one another.
        getStorage().setItem(CUSTOM_PRODUCT_PREFIX + parsed.id, JSON.stringify({ name: parsed.name, per100g: parsed.per100g }));
        return true;
      } catch {
        return false;
      }
    },
  };
}
