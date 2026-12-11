import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ActiveBundle } from '../../adapters/activePlan';
import { browserStorage, browserStorageEventKey } from '../../adapters/browserWorkspace';
import { COOKED_KEY, FAVORITE_WEEKS_KEY, HISTORY_LIMIT, MENU_HISTORY_KEY, cookedCount, historyEntry, readFavoriteWeeks, readMenuHistory, removeMenuHistory, setFavoriteWeek, type MenuHistoryEntry } from '../../adapters/savedMeals';
import type { CatalogLoadResult } from '../../domain/catalog';
import { calendarDates } from '../../domain/plan';
import { formatCurrency, formatDateOnly, formatDateRange } from '../../domain/presentation';
import { RecipeImage } from '../../shared/RecipeImage';
import { Button, ConfirmDialog } from '../../shared/ui';
import { NutritionHistory } from './NutritionHistory';
import { MenuTemplates } from '../wizard/MenuTemplates';
import type { MenuTemplate } from '../../domain/menuTemplates';
import type { useFavorites } from './useFavorites';

const slotLabels = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };

function loadHistory() {
  try { return readMenuHistory(browserStorage()); }
  catch { return null; }
}

function loadCookedCount() {
  try { return cookedCount(browserStorage()); }
  catch { return null; }
}

function loadFavoriteWeeks() {
  try { return readFavoriteWeeks(browserStorage()); }
  catch { return null; }
}

type MenuLoadState = 'loading' | 'unavailable' | 'settled';

export function SavedPage({ catalog, favorites, active, menuLoadState, reloadMenu, onRepeat, reloadCatalog, people, onUseTemplate }: {
  catalog: CatalogLoadResult;
  favorites: ReturnType<typeof useFavorites>;
  active: ActiveBundle | null;
  menuLoadState: MenuLoadState;
  reloadMenu(): void;
  onRepeat(entry: MenuHistoryEntry): void;
  reloadCatalog(): Promise<CatalogLoadResult>;
  people: string;
  onUseTemplate(template: MenuTemplate): void;
}) {
  const [params] = useSearchParams();
  const view = params.get('view');
  const viewHistory = view === 'history';
  const viewNutrition = view === 'nutrition';
  const viewWeeks = view === 'weeks';
  const viewTemplates = view === 'templates';
  const viewFavorites = !viewHistory && !viewNutrition && !viewWeeks && !viewTemplates;
  const heading = viewTemplates ? 'Шаблоны меню' : viewWeeks ? 'Избранные недели' : viewNutrition ? 'История питания' : viewHistory ? 'История меню' : 'Избранные рецепты';
  return <section className="saved-page mx-auto grid max-w-[960px] gap-4 [overflow-wrap:anywhere]">
    <h1 id="saved-history-heading" tabIndex={-1}>{heading}</h1>
    <nav className="saved-navigation" aria-label="Сохранённое">
      <Link to="/saved" aria-current={viewFavorites ? 'page' : undefined}>Рецепты</Link>
      <Link to="/saved?view=weeks" aria-current={viewWeeks ? 'page' : undefined}>Недели</Link>
      <Link to="/saved?view=history" aria-current={viewHistory ? 'page' : undefined}>История меню</Link>
      <Link to="/saved?view=nutrition" aria-current={viewNutrition ? 'page' : undefined}>История питания</Link>
      <Link to="/saved?view=templates" aria-current={viewTemplates ? 'page' : undefined}>Шаблоны</Link>
      <Link to="/profile">Профиль</Link>
    </nav>
    {viewTemplates ? <MenuTemplates people={people} onUse={onUseTemplate} headingId="saved-history-heading" />
      : viewFavorites ? <Favorites catalog={catalog} favorites={favorites} reloadCatalog={reloadCatalog} />
      : <MenuHistory key={view} active={active} onRepeat={onRepeat} viewNutrition={viewNutrition} viewWeeks={viewWeeks}
        menuLoadState={menuLoadState} reloadMenu={reloadMenu} />}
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

function MenuHistory({ active, onRepeat, viewNutrition, viewWeeks, menuLoadState, reloadMenu }: {
  active: ActiveBundle | null; onRepeat(entry: MenuHistoryEntry): void; viewNutrition: boolean; viewWeeks: boolean;
  menuLoadState: MenuLoadState; reloadMenu(): void;
}) {
  const current = useMemo(() => active ? historyEntry(active) : undefined, [active]);
  const [archive, setArchive] = useState(loadHistory);
  const [weeks, setWeeks] = useState(loadFavoriteWeeks);
  const [cooked, setCooked] = useState(loadCookedCount);
  const [writeError, setWriteError] = useState(false);
  const [favoriteWriteError, setFavoriteWriteError] = useState(false);
  const [action, setAction] = useState<{ kind: 'remove' | 'repeat' | 'unfavorite'; entry: MenuHistoryEntry; trigger: HTMLElement } | null>(null);
  const older = archive?.filter(entry => entry.id !== current?.id).slice(0, HISTORY_LIMIT) ?? [];
  const entries = viewWeeks ? weeks ?? [] : current ? [current, ...older] : older;

  useEffect(() => {
    function sync(event: StorageEvent) {
      const key = browserStorageEventKey(event);
      if (key === MENU_HISTORY_KEY || key === null) setArchive(loadHistory());
      if (key === COOKED_KEY || key === null) setCooked(loadCookedCount());
      if (key === FAVORITE_WEEKS_KEY || key === null) setWeeks(loadFavoriteWeeks());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function saveFavorite(entry: MenuHistoryEntry, selected: boolean) {
    try {
      setWeeks(setFavoriteWeek(browserStorage(), entry, selected));
      setFavoriteWriteError(false);
    } catch { setFavoriteWriteError(true); }
  }

  function confirm() {
    if (!action) return;
    if (action.kind === 'repeat') onRepeat(action.entry);
    else if (action.kind === 'unfavorite') saveFavorite(action.entry, false);
    else {
      try {
        setArchive(removeMenuHistory(browserStorage(), action.entry.id, current?.id));
        setWriteError(false);
      } catch { setWriteError(true); }
    }
    setAction(null);
  }

  return <>
    {viewNutrition && menuLoadState === 'loading' && <p role="status">Загружаем текущее меню…</p>}
    {viewNutrition && menuLoadState === 'unavailable' && <div role="alert" className="notice">
      <p>Не удалось прочитать текущее меню.</p>
      <Button onClick={reloadMenu}>Повторить загрузку меню</Button>
    </div>}
    {!viewNutrition && !viewWeeks && <p className="hint">{cooked === null ? 'Не удалось прочитать отметки о готовке.' : 'Приготовлено блюд: ' + cooked}</p>}
    {!viewWeeks && (archive === null || (!viewNutrition && writeError)) && <div role="alert" className="notice">
      <p>{!viewNutrition && writeError ? 'Не удалось удалить запись. Попробуйте ещё раз.' : 'Не удалось прочитать историю меню.'}</p>
      {archive === null && <Button onClick={() => setArchive(loadHistory())}>Повторить загрузку истории</Button>}
    </div>}
    {!viewNutrition && weeks === null && <div role="alert" className="notice">
      <p>Не удалось прочитать избранные недели.</p>
      <Button onClick={() => setWeeks(loadFavoriteWeeks())}>Повторить загрузку недель</Button>
    </div>}
    {!viewNutrition && favoriteWriteError && <p role="alert" className="notice">Не удалось изменить избранные недели. Проверьте свободное место или уберите запись из избранного.</p>}
    {viewWeeks && weeks?.length === 0 && <div className="card grid gap-2 justify-items-start">
      <p>Избранных недель пока нет. Добавьте меню из истории.</p>
      <Link className="action-link primary saved-action" to="/saved?view=history">Открыть историю</Link>
    </div>}
    {!viewWeeks && !current && archive?.length === 0 && (!viewNutrition || menuLoadState === 'settled') && <div className="card grid gap-2 justify-items-start">
      <p>{viewNutrition ? 'История питания пока пуста' : 'История меню пока пуста'}</p><Link className="action-link primary saved-action" to="/plan/new">Составить меню</Link>
    </div>}
    {viewNutrition ? <NutritionHistory entries={entries} currentId={current?.id} /> : entries.length > 0 &&
      <div className={viewWeeks ? 'saved-menu-list saved-week-list' : 'saved-menu-list'}>
        {entries.map(entry => {
          const isCurrent = !viewWeeks && entry.id === current?.id;
          const isFavorite = weeks?.some(week => week.id === entry.id) ?? false;
          return <article key={entry.id} className="card grid gap-3">
            <h2>{isCurrent ? 'Текущее меню' : formatDateRange(entry.start, entry.end)}</h2>
            {isCurrent && <p className="hint">{formatDateRange(entry.start, entry.end)}</p>}
            <dl className="history-facts">
              <div><dt>Покупки</dt><dd>≈ {formatCurrency(BigInt(entry.purchaseKopecks))}</dd></div>
              <div><dt>На человека в день</dt><dd>{entry.calories} ккал</dd></div>
            </dl>
            <div className="history-actions">
              {isCurrent && <Link className="action-link primary saved-action" to="/menu">Открыть меню</Link>}
              <Button className={isCurrent ? undefined : 'saved-repeat'} onClick={event => setAction({ kind: 'repeat', entry, trigger: event.currentTarget })}>Повторить настройки</Button>
              {weeks !== null && <Button aria-pressed={viewWeeks ? undefined : isFavorite} onClick={event => {
                if (isFavorite) setAction({ kind: 'unfavorite', entry, trigger: event.currentTarget });
                else saveFavorite(entry, true);
              }} className={viewWeeks ? 'saved-remove' : undefined}>{viewWeeks ? 'Убрать из избранного' : 'Избранная неделя'}</Button>}
              {!viewWeeks && !isCurrent && <Button className="saved-remove" onClick={event => setAction({ kind: 'remove', entry, trigger: event.currentTarget })}>Удалить из истории</Button>}
            </div>
            {viewWeeks && entry.meals.length > 0 && <ul className="history-preview">
              {entry.meals.slice(0, 4).map(meal => <li key={meal.id}>{meal.name}</li>)}
            </ul>}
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
          </article>;
        })}
      </div>}
    {action && <ConfirmDialog returnFocus={action.trigger} fallbackFocusId="saved-history-heading"
      title={action.kind === 'remove' ? 'Удалить меню из истории?' : action.kind === 'unfavorite' ? 'Убрать неделю из избранного?' : 'Повторить настройки меню?'}
      description={action.kind === 'remove' ? 'Запись будет удалена из истории на этом устройстве.' : action.kind === 'unfavorite' ? 'Сохранённая копия будет удалена из избранного.' : 'Параметры выбранного меню заменят текущий черновик. В мастере их можно проверить перед новым расчётом.'}
      destructive={action.kind !== 'repeat'} confirmLabel={action.kind === 'remove' ? 'Удалить меню' : action.kind === 'unfavorite' ? 'Убрать неделю' : 'Открыть мастер'}
      onCancel={() => setAction(null)} onConfirm={confirm} />}
  </>;
}
