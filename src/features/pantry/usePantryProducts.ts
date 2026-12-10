import { useEffect, useMemo, useState } from 'react';
import { createCustomProductAdapter, CUSTOM_PRODUCT_PREFIX } from '../../adapters/customProducts';
import { browserStorageEventKey } from '../../adapters/browserWorkspace';
import { pantryProductCatalog, pantryProductNames, searchProducts } from '../../adapters/products';
import { customProductUnits, type CustomProduct } from '../../domain/customProducts';

const adapter = createCustomProductAdapter();

export function usePantryProducts() {
  const [products, setProducts] = useState(adapter.list);
  useEffect(() => {
    function sync(event: StorageEvent) {
      const key = browserStorageEventKey(event);
      if (key === null || key?.startsWith(CUSTOM_PRODUCT_PREFIX)) setProducts(adapter.list());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const byId = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const port = useMemo(() => {
    if (!products.length) return pantryProductCatalog;
    const names = [...pantryProductNames, ...products.map(({ id, name }) => ({ id, name, synonyms: [], allowedUnits: customProductUnits }))];
    return { async search(query: string) { return searchProducts(query, names); } };
  }, [products]);
  function save(product: CustomProduct) {
    if (!adapter.save(product)) return false;
    setProducts(adapter.list());
    return true;
  }
  return { byId, port, save };
}
