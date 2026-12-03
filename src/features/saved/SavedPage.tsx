import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ActiveBundle } from '../../adapters/activePlan';
import { COOKED_KEY, HISTORY_LIMIT, MENU_HISTORY_KEY, cookedCount, historyEntry, readMenuHistory, removeMenuHistory, type MenuHistoryEntry } from '../../adapters/savedMeals';
import type { CatalogLoadResult } from '../../domain/catalog';
import { calendarDates } from '../../domain/plan';
import { formatCurrency, formatDateOnly } from '../../domain/presentation';
import { RecipeImage } from '../../shared/RecipeImage';
import { Button, ConfirmDialog } from '../../shared/ui';
import type { useFavorites } from './useFavorites';

const slotLabels = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
const range = (entry: MenuHistoryEntry) => entry.start === entry.end
  ? formatDateOnly(entry.start) : formatDateOnly(entry.start) + ' — ' + formatDateOnly(entry.end);

function loadHistory() {
  try { return readMenuHistory(window.localStorage); }
  catch { return null; }
}

function loadCookedCount() {
  try { return cookedCount(window.localStorage); }
  catch { return null; }
}

export function SavedPage({ catalog, favorites, active, onRepeat, reloadCatalog }: {
  catalog: CatalogLoadResult;
  favorites: ReturnType<typeof useFavorites>;
  active: ActiveBundle | null;
  onRepeat(entry: MenuHistoryEntry): void;
  reloadCatalog(): Promise<CatalogLoadResult>;
}) {
  const [params] = useSearchParams();
  const viewHistory = params.get('view') === 'history';
  return <section className="saved-page mx-auto grid max-w-[960px] gap-4 [overflow-wrap:anywhere]">
    <h1 id="saved-history-heading" tabIndex={-1}>{viewHistory ? 'История меню' : 'Избранные рецепты'}</h1>
    <nav className="saved-navigation flex flex-wrap gap-2" aria-label="Сохранённое">
      <Link to="/saved" className={'action-link' + (viewHistory ? '' : ' primary')} aria-current={viewHistory ? undefined : 'page'}>Избранное</Link>
      <Link to="/saved?view=history" className={'action-link' + (viewHistory ? ' primary' : '')} aria-current={viewHistory ? 'page' : undefined}>История</Link>
    </nav>
    {viewHistory ? <MenuHistory active={active} onRepeat={onRepeat} /> : <Favorites catalog={catalog} favorites={favorites} reloadCatalog={reloadCatalog} />}
  </section>;
}

function Favorites({ catalog, favorites, reloadCatalog }: {
  catalog: CatalogLoadResult;
  favorites: ReturnType<typeof useFavorites>;
  reloadCatalog(): Promise<CatalogLoadResult>;
}) {
  const [loading, setLoading] = useState(false);
  return <>
    {favorites.error && <div role="alert" className="notice">
      <p>Не удалось прочитать или изменить избранное на этом устройстве.</p>
      <Button onClick={favorites.refresh}>Повторить загрузку избранного</Button>
    </div>}
    {catalog.status === 'invalid' ? <div role="alert" className="notice">
      <p>Не удалось загрузить каталог рецептов.</p>
      <Button disabled={loading} onClick={() => { setLoading(true); void reloadCatalog().finally(() => setLoading(false)); }}>{loading ? 'Загружаем каталог…' : 'Повторить загрузку каталога'}</Button>
    </div> : favorites.ids.length > 0 ? <ul className="catalog-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {favorites.ids.map(id => {
        const recipe = catalog.catalog.recipes.find(item => item.id === id);
        return <li key={id} className="card min-w-0">
          {recipe ? <Link to={'/recipe/' + encodeURIComponent(id)} state={{ savedRecipeReturn: true }} className="catalog-recipe-link grid gap-2 no-underline">
            <RecipeImage catalogVersion={catalog.catalog.version} recipeId={id} name={recipe.name} decorative />
            <div className="grid min-w-0 content-center gap-1">
              <span className="font-semibold">{recipe.name}</span>
              <span className="hint">{recipe.cookingMinutes} мин</span>
            </div>
          </Link> : <div className="grid gap-2">
            <p>Рецепт недоступен в текущем каталоге.</p><Button onClick={() => favorites.toggle(id)}>Убрать из избранного</Button>
          </div>}
        </li>;
      })}
    </ul> : !favorites.error && <div className="card grid gap-2 justify-items-start">
      <p>В избранном пока нет рецептов</p>
      <Link className="action-link primary saved-action" to="/recipes">Открыть каталог</Link>
    </div>}
  </>;
}

function MenuHistory({ active, onRepeat }: { active: ActiveBundle | null; onRepeat(entry: MenuHistoryEntry): void }) {
  const current = useMemo(() => active ? historyEntry(active) : undefined, [active]);
  const [archive, setArchive] = useState(loadHistory);
  const [cooked, setCooked] = useState(loadCookedCount);
  const [writeError, setWriteError] = useState(false);
  const [action, setAction] = useState<{ kind: 'remove' | 'repeat'; entry: MenuHistoryEntry; trigger: HTMLElement } | null>(null);
  const older = archive?.filter(entry => entry.id !== current?.id).slice(0, HISTORY_LIMIT) ?? [];

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === MENU_HISTORY_KEY || event.key === null) setArchive(loadHistory());
      if (event.key === COOKED_KEY || event.key === null) setCooked(loadCookedCount());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function confirm() {
    if (!action) return;
    if (action.kind === 'repeat') onRepeat(action.entry);
    else {
      try {
        setArchive(removeMenuHistory(window.localStorage, action.entry.id, current?.id));
        setWriteError(false);
      } catch { setWriteError(true); }
    }
    setAction(null);
  }

  return <>
    <p className="hint">{cooked === null ? 'Не удалось прочитать отметки о готовке.' : 'Приготовлено блюд: ' + cooked}</p>
    {(archive === null || writeError) && <div role="alert" className="notice">
      <p>{writeError ? 'Не удалось удалить запись. Попробуйте ещё раз.' : 'Не удалось прочитать историю меню.'}</p>
      {archive === null && <Button onClick={() => setArchive(loadHistory())}>Повторить загрузку истории</Button>}
    </div>}
    {!current && archive?.length === 0 && <div className="card grid gap-2 justify-items-start">
      <p>История меню пока пуста</p><Link className="action-link primary saved-action" to="/plan/new">Составить меню</Link>
    </div>}
    {[...(current ? [current] : []), ...older].map(entry => <article key={entry.id} className="card grid gap-3">
      <h2>{entry.id === current?.id ? 'Текущее меню' : range(entry)}</h2>
      {entry.id === current?.id && <p className="hint">{range(entry)}</p>}
      <dl className="history-facts">
        <div><dt>Покупки</dt><dd>≈ {formatCurrency(BigInt(entry.purchaseKopecks))}</dd></div>
        <div><dt>На человека в день</dt><dd>{entry.calories} ккал</dd></div>
      </dl>
      {entry.meals.length > 0
        ? <details className="history-meals"><summary>Блюда меню</summary>
          {calendarDates(entry.start, Number(entry.settings.days)).map(date => {
            const meals = entry.meals.filter(meal => meal.date === date);
            return meals.length > 0 && <div key={date} className="history-day">
              {entry.start !== entry.end && <h3>{formatDateOnly(date)}</h3>}
              <ul>
                {meals.map(meal => <li key={meal.id}>
                  <span className="hint">{slotLabels[meal.slot]}</span><span>{meal.name}</span>
                </li>)}
              </ul>
            </div>;
          })}
        </details>
        : <p>В меню нет блюд.</p>}
      <div className="history-actions">
        {entry.id === current?.id && <Link className="action-link primary saved-action" to="/menu">Открыть меню</Link>}
        <Button onClick={event => setAction({ kind: 'repeat', entry, trigger: event.currentTarget })}>Повторить настройки</Button>
        {entry.id !== current?.id && <Button onClick={event => setAction({ kind: 'remove', entry, trigger: event.currentTarget })}>Удалить из истории</Button>}
      </div>
    </article>)}
    {action && <ConfirmDialog returnFocus={action.trigger} fallbackFocusId="saved-history-heading"
      title={action.kind === 'remove' ? 'Удалить меню из истории?' : 'Повторить настройки меню?'}
      description={action.kind === 'remove' ? 'Запись будет удалена с этого устройства.' : 'Параметры выбранного меню заменят текущий черновик. В мастере их можно проверить перед новым расчётом.'}
      destructive={action.kind === 'remove'} confirmLabel={action.kind === 'remove' ? 'Удалить меню' : 'Открыть мастер'}
      onCancel={() => setAction(null)} onConfirm={confirm} />}
  </>;
}
