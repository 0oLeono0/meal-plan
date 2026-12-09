import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { PantryInventoryRow } from '../../adapters/pantryInventory';
import { pantryProductNames } from '../../adapters/products';
import type { Catalog, CatalogLoadResult } from '../../domain/catalog';
import { findSearchMatches } from '../../domain/mealSearch';
import { Button } from '../../shared/ui';
import type { PantryInventoryState } from '../generation/controller';
import { usePantryProducts } from '../pantry/usePantryProducts';

const queryLimit = 100;
const products = new Map(pantryProductNames.map(product => [product.id, product]));

function recipeEntries(catalog: Catalog) {
  const foodNames = new Map(catalog.foods.map(food => [food.profileId, food.name]));
  return catalog.recipes.map(recipe => ({
    id: recipe.id,
    name: recipe.name,
    minutes: recipe.cookingMinutes,
    terms: recipe.ingredients.flatMap(ingredient => {
      const product = products.get(ingredient.productId);
      return [
        foodNames.get(ingredient.profileId) ?? '',
        ...(product ? [product.name, ...product.synonyms] : []),
      ];
    }),
  }));
}

export function MealSearchPage({ result, reload, rows, pantryStatus }: {
  result: CatalogLoadResult;
  reload(): Promise<CatalogLoadResult>;
  rows: readonly PantryInventoryRow[];
  pantryStatus: PantryInventoryState['status'];
}) {
  const { pathname, search } = useLocation();
  const [params, setParams] = useSearchParams();
  const [retrying, setRetrying] = useState(false);
  const { byId } = usePantryProducts();
  const query = params.get('q')?.slice(0, queryLimit) ?? '';
  const hasQuery = query.trim().length > 0;
  const catalog = result.status === 'loaded' ? result.catalog : null;
  const recipes = useMemo(() => catalog ? recipeEntries(catalog) : [], [catalog]);
  const pantry = rows.flatMap(row => {
    const product = products.get(row.productId);
    const custom = byId.get(row.productId);
    const name = product?.name ?? custom?.name;
    return name ? [{ id: row.productId, name, terms: product?.synonyms ?? [], custom: !!custom }] : [];
  });
  const recipeMatches = findSearchMatches(recipes, query);
  const pantryMatches = findSearchMatches(pantry, query);
  const total = recipeMatches.length + pantryMatches.length;
  const pantryUnavailable = pantryStatus === 'error' || pantryStatus === 'corrupt';
  const status = !hasQuery ? 'Ищите по названию рецепта или продукта.'
    : total ? `Найдено: ${total}`
    : retrying || pantryStatus === 'pending' ? 'Загружаем данные…'
    : !catalog || pantryUnavailable ? 'В доступных данных совпадений нет'
    : 'Ничего не найдено';

  return <section className="meal-search" aria-labelledby="meal-search-title">
    <h1 id="meal-search-title" tabIndex={-1}>Поиск</h1>
    <div role="search" className="card meal-search-field">
      <label htmlFor="meal-search-query">Рецепт или продукт</label>
      <input id="meal-search-query" type="search" name="q" maxLength={queryLimit} autoComplete="off"
        value={query} onChange={event => {
          const value = event.target.value;
          setParams(value ? { q: value } : {}, { replace: true });
        }} />
    </div>
    <p role="status">{status}</p>
    {!catalog && <div className="notice">
      <p>{retrying ? 'Загружаем рецепты…' : 'Каталог рецептов недоступен.'}</p>
      <Button disabled={retrying} onClick={() => {
        setRetrying(true);
        void reload().finally(() => setRetrying(false));
      }}>Повторить загрузку</Button>
    </div>}
    {pantryUnavailable && <p className="notice">Домашние запасы сейчас недоступны. <Link to="/pantry">Открыть запасы</Link></p>}
    {!!pantryMatches.length && <section className="meal-search-results" aria-labelledby="meal-search-pantry">
      <h2 id="meal-search-pantry">Продукты дома</h2>
      <ul className="card meal-search-list" role="list">
        {pantryMatches.map(product => <li key={product.id}>
          <Link to={`/pantry#pantry-row-${encodeURIComponent(product.id)}`}>
            <span>{product.name}</span>{product.custom && <span className="meal-search-detail">Свой продукт</span>}
          </Link>
        </li>)}
      </ul>
    </section>}
    {!!recipeMatches.length && <section className="meal-search-results" aria-labelledby="meal-search-recipes">
      <h2 id="meal-search-recipes">Рецепты</h2>
      <ul className="card meal-search-list" role="list">
        {recipeMatches.map(recipe => <li key={recipe.id}>
          <Link to={`/recipe/${encodeURIComponent(recipe.id)}`} state={{ recipeSearchReturn: pathname + search }}>
            <span>{recipe.name}</span><span className="meal-search-detail">{recipe.minutes}&nbsp;мин</span>
          </Link>
        </li>)}
      </ul>
    </section>}
  </section>;
}
