import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { CatalogLoadResult, MealSlot, Recipe } from '../../domain/catalog';
import { RecipeImage } from '../../shared/RecipeImage';
import { Button } from '../../shared/ui';
import { PlanLoading } from '../plan/PlanLoading';

const types: Readonly<Record<MealSlot, string>> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
const cuisineNames = { russian: 'Русская', italian: 'Итальянская', unknown: 'Кухня не указана' } as const;
const cuisineByRecipe = new Map<string, keyof typeof cuisineNames>([
  ['familiar-syrniki', 'russian'],
  ['familiar-potato-tomato-frittata', 'italian'],
]);
const featured = ['familiar-syrniki', 'familiar-chicken-pasta-soup', 'familiar-lazy-cabbage-rolls', 'familiar-potato-tomato-frittata'];
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
const cuisineOf = (recipe: Recipe) => cuisineByRecipe.get(recipe.id) ?? 'unknown';

export function RecipeCatalog({ result, reload }: {
  result: CatalogLoadResult | null;
  reload(): Promise<CatalogLoadResult>;
}) {
  const { pathname, search } = useLocation();
  const [params, setParams] = useSearchParams();
  const [retrying, setRetrying] = useState(false);
  const query = params.get('q')?.slice(0, 100) ?? '';
  const rawType = params.get('type') ?? '';
  const rawCuisine = params.get('cuisine') ?? '';
  const rawTime = params.get('time') ?? '';
  const type = Object.prototype.hasOwnProperty.call(types, rawType) ? rawType : '';
  const cuisine = Object.prototype.hasOwnProperty.call(cuisineNames, rawCuisine) ? rawCuisine : '';
  const time = ['15', '30', '45', '60'].includes(rawTime) ? rawTime : '';

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  if (!result || retrying) return <PlanLoading kind="recipe" />;
  if (result.status === 'invalid') return <section className="route-state">
    <h1 tabIndex={-1}>Не удалось загрузить каталог</h1>
    <Button variant="primary" onClick={() => {
      setRetrying(true);
      void reload().finally(() => setRetrying(false));
    }}>Повторить загрузку</Button>
  </section>;

  const { recipes, version } = result.catalog;
  const filtered = recipes.filter(recipe => normalize(recipe.name).includes(normalize(query))
    && (!type || recipe.slots.includes(type as MealSlot))
    && (!cuisine || cuisine === cuisineOf(recipe))
    && (!time || recipe.cookingMinutes <= Number(time)));
  const recommendations = featured.flatMap(id => recipes.find(recipe => recipe.id === id) ?? []);
  const hasFilters = !!(query || type || cuisine || time);

  function cards(list: readonly Recipe[]) {
    return <ul className="catalog-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map(recipe => <li key={recipe.id} className="card min-w-0">
        <Link to={`/recipe/${encodeURIComponent(recipe.id)}`} state={{ recipeCatalogReturn: pathname + search }}
          className="catalog-recipe-link grid gap-2 no-underline">
          <RecipeImage catalogVersion={version} recipeId={recipe.id} name={recipe.name} decorative />
          <div className="grid min-w-0 content-center gap-1">
            <span className="font-semibold">{recipe.name}</span>
            <span className="hint">{recipe.cookingMinutes} мин · {recipe.slots.map(slot => types[slot]).join(', ')}</span>
          </div>
        </Link>
      </li>)}
    </ul>;
  }

  return <section className="recipe-catalog mx-auto grid max-w-[1080px] gap-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 tabIndex={-1}>Каталог рецептов</h1>
      <Link to="/saved" className="action-link catalog-saved-link">Избранное</Link>
    </div>
    <section className="card grid gap-3" aria-label="Поиск и фильтры">
      <label className="grid gap-1">
        Поиск по названию
        <input type="search" name="q" autoComplete="off" value={query} maxLength={100} onChange={event => change('q', event.target.value)} />
      </label>
      <div className="catalog-filters grid gap-2 sm:grid-cols-3">
        <label className="grid gap-1">Тип блюда<select name="type" value={type} onChange={event => change('type', event.target.value)}>
          <option value="">Любой</option>
          {Object.entries(types).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>
        <label className="grid gap-1">Кухня<select name="cuisine" value={cuisine} onChange={event => change('cuisine', event.target.value)}>
          <option value="">Любая</option>
          {Object.entries(cuisineNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>
        <label className="grid gap-1">Время приготовления<select name="time" value={time} onChange={event => change('time', event.target.value)}>
          <option value="">Любое</option>
          {[15, 30, 45, 60].map(minutes => <option key={minutes} value={minutes}>До {minutes} мин</option>)}
        </select></label>
      </div>
      {hasFilters && <Button className="justify-self-start" onClick={() => setParams({}, { replace: true })}>Сбросить фильтры</Button>}
    </section>
    {!hasFilters && !!recommendations.length && <section className="grid gap-3">
      <h2>Популярное</h2>
      <p className="hint">Подборка MealPlan</p>
      {cards(recommendations)}
    </section>}
    <section className="grid gap-3" aria-labelledby="catalog-results">
      <h2 id="catalog-results">{hasFilters ? 'Результаты поиска' : 'Все рецепты'}</h2>
      <p role="status">{filtered.length ? `Найдено: ${filtered.length}` : 'Рецепты не найдены'}</p>
      {!!filtered.length && cards(filtered)}
    </section>
  </section>;
}
