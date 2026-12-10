import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { inventoryPantrySnapshot } from '../../adapters/pantryInventory';
import type { PantryInventoryRow } from '../../adapters/pantryInventory';
import type { CatalogLoadResult } from '../../domain/catalog';
import { findPantryRecipes, type PantryRecipeMatch } from '../../domain/pantryRecipes';
import { formatQuantity } from '../../domain/presentation';
import { formatExact } from '../../domain/quantities';
import { Button, Status } from '../../shared/ui';

const previewSize = 6;

function MatchList({ matches }: { matches: readonly PantryRecipeMatch[] }) {
  return <ul className="catalog-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {matches.map(({ recipe, percent, missing }) => <li key={recipe.id} className="min-w-0">
      <article className="card h-full" aria-labelledby={`pantry-recipe-${recipe.id}`}>
        <h3 id={`pantry-recipe-${recipe.id}`}>
          <Link className="flex min-h-[44px] items-center hover:text-[var(--color-accent)]" to={`/recipe/${encodeURIComponent(recipe.id)}`}
            state={{ pantryRecipeReturn: true }}>{recipe.name}</Link>
        </h3>
        <p className="tabular-nums"><strong>{percent}%</strong> совпадения · {recipe.cookingMinutes} мин</p>
        <p className="hint">Порций: {formatExact(recipe.baseServings).replace('.', ',')}</p>
        {missing.length > 0
          ? <><p className="font-semibold">Докупить</p><ul className="list-disc space-y-1 pl-5">
            {missing.map(({ food, quantity }) => <li key={`${food.productId}/${food.profileId}/${quantity.unit}`}>
              {food.name} — <span className="inline-block">{formatQuantity(quantity)}</span>
            </li>)}
          </ul></>
          : <p>Все ингредиенты есть дома</p>}
      </article>
    </li>)}
  </ul>;
}

export function PantryRecipes({ rows, catalog, reload }: {
  rows: readonly PantryInventoryRow[] | undefined;
  catalog: CatalogLoadResult;
  reload(): Promise<CatalogLoadResult>;
}) {
  const [retrying, setRetrying] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const stock = useMemo(() => rows ? inventoryPantrySnapshot(rows) : [], [rows]);
  const { matches, unavailable } = useMemo(() => catalog.status === 'loaded'
    ? findPantryRecipes(catalog.catalog, stock) : { matches: [], unavailable: 0 }, [catalog, stock]);
  return <section className="pantry-recipes grid gap-3" aria-labelledby="pantry-recipes-title">
    <h2 id="pantry-recipes-title" ref={heading} tabIndex={-1}>Можно приготовить</h2>
    {!stock.some(row => row.quantity.status === 'known') ? <p>Добавьте продукты и укажите их количество, чтобы увидеть подходящие рецепты.</p>
      : catalog.status === 'invalid' ? <div className="notice" role="alert">
        <p>{retrying ? 'Загружаем рецепты…' : 'Не удалось загрузить рецепты.'}</p>
        <Button aria-disabled={retrying} onClick={event => {
          if (retrying) return;
          const button = event.currentTarget;
          setRetrying(true);
          void reload().then(result => {
            if (result.status === 'loaded' && document.activeElement === button) heading.current?.focus();
          }).finally(() => setRetrying(false));
        }}>Повторить загрузку рецептов</Button>
      </div>
      : <>
        {unavailable > 0 && <Status>Для части рецептов не удалось рассчитать совпадение. Проверьте количества и единицы в запасах.</Status>}
        {!matches.length && !unavailable && <Status>Рецептов с этими запасами пока нет. Проверьте количества и единицы измерения.</Status>}
        {matches.length > 0 && <p>Совпадение показывает долю ингредиентов, которых хватает на указанное число порций.</p>}
        <MatchList matches={matches.slice(0, previewSize)} />
        {matches.length > previewSize && <details>
          <summary className="min-h-[44px] cursor-pointer py-2">Другие рецепты ({matches.length - previewSize})</summary>
          <MatchList matches={matches.slice(previewSize)} />
        </details>}
      </>}
  </section>;
}
