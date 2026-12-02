import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { GenerationSnapshot } from '../generation/controller';
import { mealEditingUnavailable, pantryCalculationUnavailable, visiblePlanSnapshot } from '../generation/controller';
import { SHOPPING_LIST_KEY, type ShoppingListLoad, type ShoppingListPort } from '../../adapters/shoppingList';
import { ACTIVE_PLAN_KEY } from '../../adapters/activePlan';
import { Button, ConfirmDialog, Field } from '../../shared/ui';
import { formatCount, formatCurrency, formatDateOnly, formatQuantity, selectPlanPresentation } from '../../domain/presentation';
import { convertQuantity, dimension, formatExact, MAX_EXACT_DIGITS } from '../../domain/quantities';
import type { Unit } from '../../domain/settings';
import { calculatedShoppingId, createShoppingList, hideShoppingPurchase, putManualShoppingItem, reconcileShoppingList,
  removeManualShoppingItem, selectShoppingList, setShoppingPurchased, setShoppingQuantity, SHOPPING_NAME_LIMIT, shoppingBasis, shoppingDepartments,
  shoppingProduce, shoppingProductName, shoppingQuantity, shoppingScope, shoppingUnits, type ShoppingDepartment, type ShoppingListState, type ShoppingProduce } from '../../domain/shoppingList';
import { PlanSummary } from '../plan/PlanSummary';
import { PlanLoading } from '../plan/PlanLoading';
import { ShoppingPdf } from './ShoppingPdfDialog';
import { ShoppingShare } from './ShoppingShare';
import { formatShoppingText } from './shareShoppingList';

const sourceLabel = (count: string) => `Из ${count.replace(/блюдо$|блюда$/, ending => ending === 'блюдо' ? 'блюда' : 'блюд')}`;
const unitLabels: Record<Unit, string> = { g: 'г', kg: 'кг', ml: 'мл', l: 'л', pcs: 'шт.' };
type ShoppingRow = ReturnType<typeof selectShoppingList>['rows'][number];
type Issue = 'conflict' | 'error';
type ShoppingFilter = 'Все' | ShoppingProduce | ShoppingDepartment;
const filters: readonly ShoppingFilter[] = ['Все', ...shoppingProduce, ...shoppingDepartments];
const filterIcons: Record<ShoppingFilter, string> = {
  'Все': 'M4 5h16M4 12h16M4 19h16',
  'Овощи': 'M20 4C8 4 4 9 5 17c8 2 15-3 15-13ZM4 20l10-10',
  'Фрукты': 'M12 8c-5-5-10 1-7 8 3 7 6 3 7 3s4 4 7-3c3-7-2-13-7-8Zm0 0c0-3 2-5 5-5',
  'Овощи и фрукты': 'M5 20 19 6M9 15C3 15 3 9 3 9s6 0 6 6Zm4-4c0-6 6-6 6-6s0 6-6 6Z',
  'Мясо и рыба': 'M3 12c4-6 9-6 13 0l5-4v8l-5-4c-4 6-9 6-13 0Zm5 0h.01',
  'Молочное': 'M8 3h8v4l3 4v10H5V11l3-4V3Zm0 4h8m-11 4h14',
  'Бакалея': 'M4 4h16v16H4ZM4 9h16m-12 5h8',
  'Хлеб': 'M5 19v-7a4 4 0 0 1 1-8h12a4 4 0 0 1 1 8v7Z',
  'Прочее': 'M4 8h16v12H4ZM8 8V4h8v4',
};
type Revision = string | null;

function PurchaseProgress({ label, purchased, total }: { label: string; purchased: number; total: number }) {
  return <div className="shopping-progress">
    <p className="hint tabular-nums">Куплено {purchased} из {total}</p>
    <progress className="block h-2 w-full accent-[var(--color-accent)]" aria-label={label}
      aria-valuenow={purchased} aria-valuemax={total} aria-valuetext={`Куплено ${purchased} из ${total}`}
      value={purchased} max={total} />
  </div>;
}

export function useShoppingList(port: ShoppingListPort, snapshot: GenerationSnapshot, isPlanCurrent: () => boolean, reloadPlan: () => Promise<void>) {
  const [record, setRecord] = useState<ShoppingListLoad>(() => port.load());
  const [issue, setIssue] = useState<Issue | null>(null);
  const [pending, setPending] = useState<{ revision: Revision; state: ShoppingListState } | null>(null);
  const [retry, setRetry] = useState(0);
  const visible = visiblePlanSnapshot(snapshot);
  const scope = visible.active ? shoppingScope(visible.active.plan, visible.active.shoppingEpoch) : null;
  const revision = 'revision' in record ? record.revision : undefined;
  const confirmed = mealEditingUnavailable(visible) ? null : visible.active;
  const saved = pending && revision === pending.revision && pending.state.scope === scope ? pending.state
    : record.status === 'loaded' && record.state.scope === scope ? record.state : null;
  const state = saved && confirmed ? reconcileShoppingList(saved, confirmed.projections).state : saved;

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key !== ACTIVE_PLAN_KEY && event.key !== SHOPPING_LIST_KEY && event.key !== null) return;
      try { if (event.storageArea !== window.localStorage) return; } catch { return; }
      if (event.key !== SHOPPING_LIST_KEY && snapshot.active && !isPlanCurrent()) setIssue('conflict');
      setRecord(port.load());
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [isPlanCurrent, port, snapshot.active]);

  useEffect(() => {
    if (!confirmed || revision === undefined) return;
    const next = state;
    if (!next || (saved === next && pending?.state !== next)) return;
    if (!isPlanCurrent()) { setIssue('conflict'); return; }
    const result = port.save(next, revision);
    if (result.status === 'loaded') { setRecord(result); setIssue(null); setPending(null); }
    else if (result.status === 'conflict') { setRecord(port.load()); setIssue('conflict'); setPending(null); }
    else {
      setIssue('error');
      if (saved !== next) setPending({ revision, state: next });
    }
  }, [isPlanCurrent, confirmed, pending, port, retry, revision, saved, state]);

  function save(next: ShoppingListState, expected: Revision | undefined) {
    if (expected === undefined || expected !== revision || next.scope !== scope || !confirmed) return 'conflict';
    if (!isPlanCurrent()) { setIssue('conflict'); return 'conflict'; }
    const result = port.save(next, expected);
    if (result.status === 'loaded') { setRecord(result); setIssue(null); setPending(null); return 'saved'; }
    setIssue(result.status);
    if (result.status === 'conflict') { setRecord(port.load()); setPending(null); }
    return result.status;
  }

  return { state, revision, issue, loadStatus: record.status, editable: !!confirmed && revision !== undefined, save,
    reload() { if (!isPlanCurrent()) void reloadPlan(); setRecord(port.load()); setIssue(null); setRetry(value => value + 1); } };
}

interface EditorSession {
  readonly row: ShoppingRow | null;
  readonly revision: Revision | undefined;
  readonly variantId: string;
  readonly trigger: HTMLButtonElement;
}
interface EditorFields { name: string; amount: string; unit: Unit; department: ShoppingDepartment; produce: ShoppingProduce | null }

function ShoppingEditor({ row, onSave, onCancel }: { row: ShoppingRow | null;
  onSave(fields: EditorFields): string | null;
  onCancel(): void;
}) {
  const id = useId();
  const focus = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(row?.name ?? '');
  const [amount, setAmount] = useState(row ? formatExact(row.quantity.amount).replace('.', ',') : '');
  const [unit, setUnit] = useState<Unit>(row?.quantity.unit ?? 'pcs');
  const [department, setDepartment] = useState<ShoppingDepartment>(row?.department ?? 'Прочее');
  const [produce, setProduce] = useState<ShoppingProduce | null>(row?.produce ?? null);
  const [error, setError] = useState<string | null>(null);
  const manual = row?.kind !== 'calculated';
  useEffect(() => { focus.current?.focus(); }, []);

  function changeUnit(next: Unit) {
    if (dimension(unit) === dimension(next)) {
      try { setAmount(formatExact(convertQuantity(shoppingQuantity(amount, unit), next).amount).replace('.', ',')); }
      catch { /* An incomplete input can still be corrected after choosing a unit. */ }
    }
    setUnit(next);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(onSave({ name, amount, unit, department, produce: department === 'Овощи и фрукты' ? produce : null }));
  }
  return <form className="card shopping-editor" aria-labelledby={`${id}-title`} aria-describedby={error ? `${id}-error` : undefined} onSubmit={submit} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }}>
    <h2 id={`${id}-title`}>{row ? `Изменить «${row.name}»` : 'Добавить товар'}</h2>
    {manual && <Field id={`${id}-name`} label="Название"><input id={`${id}-name`} ref={focus} value={name} maxLength={SHOPPING_NAME_LIMIT} onChange={event => setName(event.target.value)} /></Field>}
    <div className="quantity-fields">
      <Field id={`${id}-amount`} label="Количество"><input id={`${id}-amount`} ref={manual ? undefined : focus} inputMode="decimal" value={amount} maxLength={MAX_EXACT_DIGITS * 2 + 1} onChange={event => setAmount(event.target.value)} /></Field>
      <Field id={`${id}-unit`} label="Единица"><select id={`${id}-unit`} value={unit} onChange={event => changeUnit(event.target.value as Unit)}>
        {shoppingUnits.filter(value => manual || dimension(value) === dimension(row.quantity.unit)).map(value => <option key={value} value={value}>{unitLabels[value]}</option>)}
      </select></Field>
    </div>
    {manual && <>
      <Field id={`${id}-department`} label="Отдел"><select id={`${id}-department`} className="max-w-full" value={department} onChange={event => {
        setDepartment(event.target.value as ShoppingDepartment);
        if (event.target.value !== 'Овощи и фрукты') setProduce(null);
      }}>{shoppingDepartments.map(value => <option key={value}>{value}</option>)}</select></Field>
      {department === 'Овощи и фрукты' && <Field id={`${id}-produce`} label="Категория"><select id={`${id}-produce`} className="max-w-full" value={produce ?? ''} onChange={event => setProduce(shoppingProduce.find(value => value === event.target.value) ?? null)}>
        <option value="">Без уточнения</option>{shoppingProduce.map(value => <option key={value}>{value}</option>)}
      </select></Field>}
      <p className="hint">Цена добавленного товара не входит в оценку.</p>
    </>}
    {error && <p role="alert" id={`${id}-error`} className="field-error">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary">Сохранить товар</Button><Button onClick={onCancel}>Отмена</Button></div>
  </form>;
}

export function ShoppingPage({ snapshot, shopping, brand, onRetryLoad, onRecalculate }: {
  brand: string; shopping: ReturnType<typeof useShoppingList>;
  snapshot: GenerationSnapshot; onRetryLoad(): void; onRecalculate?(trigger: HTMLElement): void;
}) {
  const [editor, setEditor] = useState<EditorSession | null>(null);
  const [search, setSearch] = useSearchParams();
  const [exportTrigger, setExportTrigger] = useState<HTMLElement | null>(null);
  const [filter, setFilter] = useState<ShoppingFilter>('Все');
  const [neededOnly, setNeededOnly] = useState(false);
  const swipe = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [removalChanged, setRemovalChanged] = useState(false);
  const [removal, setRemoval] = useState<{ row: ShoppingRow; trigger: HTMLElement; revision: Revision | undefined; variantId: string } | null>(null);
  const bundle = snapshot.active;
  if (!bundle) {
    if (snapshot.loadStatus === 'pending' || snapshot.loadStatus === 'unloaded') return <PlanLoading kind="shopping" />;
    if (snapshot.loadStatus === 'error' || snapshot.loadStatus === 'corrupt') return <section className="route-state"><h1 tabIndex={-1}>{snapshot.loadStatus === 'corrupt' ? 'Сохранённое меню повреждено или несовместимо с текущей версией' : 'Не удалось загрузить покупки'}</h1><p>Исходная запись не изменена. Повторите загрузку или составьте новое меню</p><Button variant="primary" onClick={onRetryLoad}>Повторить загрузку</Button><Link className="action-link" to="/plan/new">К настройкам</Link></section>;
    return <section className="route-state"><h1 tabIndex={-1}>Сначала составьте меню</h1><p>Здесь появятся продукты, которые нужно докупить для выбранных блюд.</p><Link className="primary action-link" to="/plan/new">Составить меню</Link></section>;
  }
  if (pantryCalculationUnavailable(snapshot)) return <section className="plan-read-model">
    <h1 id="shopping-title" tabIndex={-1}>Список покупок</h1>
    <Link className="action-link" to="/menu">К меню</Link>
  </section>;
  const { plan } = bundle;
  const inventory = snapshot.pantry?.confirmed;
  const coverageSource = inventory && inventory.token === bundle.wizardPantryToken
    ? 'Покрытие рассчитано по запасам, применённым в мастере.'
    : inventory ? 'Покрытие рассчитано по последним подтверждённым запасам.'
      : 'Покрытие рассчитано по снимку продуктов для этого меню.';
  const projection = bundle.projections.find(item => item.variantId === plan.activeVariantId)!;
  const view = selectPlanPresentation(projection, plan.inputs.appliedSettings.target);
  const state = shopping.state ?? createShoppingList(shoppingScope(plan, bundle.shoppingEpoch));
  const list = selectShoppingList(projection, state);
  const visibleGroups = list.groups.flatMap(group => {
    const rows = group.rows.filter(row => (filter === 'Все' || row.department === filter || row.produce === filter)
      && (!neededOnly || !row.purchased));
    return rows.length ? [{ ...group, visible: rows }] : [];
  });
  const exportRequested = search.get('export') === 'pdf';
  function closeExport() {
    setExportTrigger(null);
    if (exportRequested) {
      const next = new URLSearchParams(search);
      next.delete('export');
      setSearch(next, { replace: true });
    }
  }
  const allPurchased = list.rows.length > 0 && list.purchasedCount === list.rows.length;
  const shareText = formatShoppingText(list.groups.flatMap(group => group.rows.map(row => ({
    ...row, quantity: formatQuantity(row.quantity),
  }))));
  const resetNames = [...new Set(state.resets.filter(entry => entry.variantId === projection.variantId).map(entry => entry.name))];
  const presentedById = new Map(view.purchases.map(row => [calculatedShoppingId(row), row]));
  const namesByInstance = new Map(projection.instances.map(row => [row.instance.id, row.instance.recipeSnapshot.name]));
  const issues = view.pantryIssues.map(issue => ({
    key: JSON.stringify([issue.productId, issue.profileId, issue.code]),
    name: projection.rows.find(row => row.productId === issue.productId && row.profileId === issue.profileId)!.name,
    reason: issue.code === 'UNKNOWN_PANTRY_QUANTITY' ? 'количество не указано — запас не вычтен' : 'единицы запаса и потребности несовместимы — запас не вычтен',
  }));

  function closeEditor() {
    const trigger = editor?.trigger;
    setEditor(null);
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : document.getElementById('shopping-add'))?.focus());
  }
  function openEditor(row: ShoppingRow | null, trigger: HTMLButtonElement) {
    setEditor({ row, trigger, revision: shopping.revision, variantId: projection.variantId });
  }
  function requestRemoval(row: ShoppingRow, trigger: HTMLElement) {
    setRemovalChanged(false);
    setRemoval({ row, trigger, revision: shopping.revision, variantId: projection.variantId });
  }
  function saveEditor(fields: EditorFields) {
    if (!editor || editor.variantId !== projection.variantId || editor.revision !== shopping.revision) return 'Список изменился. Закройте редактор и откройте товар снова.';
    let quantity;
    try { quantity = shoppingQuantity(fields.amount, fields.unit); } catch { return 'Введите корректное количество больше нуля.'; }
    let next;
    if (editor.row?.kind === 'calculated') {
      const current = list.rows.find(row => row.id === editor.row?.id);
      if (current?.kind !== 'calculated' || shoppingBasis(current.source) !== shoppingBasis(editor.row.source)) return 'Потребность изменилась. Закройте редактор и откройте товар снова.';
      next = setShoppingQuantity(state, projection.variantId, current.source, quantity);
    } else {
      const id = editor.row?.id ?? `manual:${Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('')}`;
      try { next = putManualShoppingItem(state, id, { ...fields, quantity }); } catch { return 'Введите название товара и выберите его отдел.'; }
    }
    const result = shopping.save(next, editor.revision);
    if (result === 'conflict') return 'Список изменился. Закройте редактор и откройте товар снова.';
    if (result === 'error') return 'Не удалось сохранить товар. Повторите попытку.';
    closeEditor();
    return null;
  }
  function remove(row: ShoppingRow, groupRows: readonly ShoppingRow[], trigger: HTMLElement) {
    const index = groupRows.indexOf(row);
    const neighbor = groupRows[index + 1] ?? groupRows[index - 1];
    const group = trigger.closest('section');
    const next = row.kind === 'manual' ? removeManualShoppingItem(state, row.id) : hideShoppingPurchase(state, projection.variantId, row.source);
    if (shopping.save(next, shopping.revision) !== 'saved') return;
    setEditor(null);
    requestAnimationFrame(() => {
      const neighboringRow = neighbor && Array.from(document.querySelectorAll<HTMLElement>('[data-shopping-id]')).find(item => item.dataset.shoppingId === neighbor.id);
      const target = (neighboringRow ? neighboringRow.querySelector<HTMLElement>('[data-shopping-edit]') : null)
        ?? group?.querySelector<HTMLElement>('h2') ?? document.getElementById('shopping-add');
      (target?.isConnected ? target : document.getElementById('shopping-add'))?.focus();
    });
  }
  function togglePurchased(row: ShoppingRow, trigger: HTMLInputElement) {
    const focused = document.activeElement === trigger;
    if (shopping.save(setShoppingPurchased(state, projection.variantId, row, trigger.checked), shopping.revision) !== 'saved') return;
    if (focused) requestAnimationFrame(() => {
      if (!trigger.isConnected) {
        if (document.activeElement === document.body) document.getElementById('shopping-needed')?.focus();
        return;
      }
      if (document.activeElement === document.body) trigger.focus();
      if (document.activeElement === trigger) trigger.scrollIntoView({ block: 'nearest' });
    });
  }
  return <section data-plan-id={plan.activeVariantId} className="plan-read-model [overflow-wrap:anywhere]" onFocus={event => {
    if (event.target.matches(':focus-visible')) event.target.scrollIntoView({ block: 'nearest' });
  }}>
    <header className="screen-heading">
      <h1 id="shopping-title" tabIndex={-1}>Список покупок</h1>
      <p>{formatDateOnly(plan.inputs.dates[0])} — {formatDateOnly(plan.inputs.dates[plan.inputs.dates.length - 1])} · На {view.people}</p>
    </header>
    <div className="card shopping-overview">
      <div aria-label="Оценка списка покупок" role="region">
        <p className="shopping-total tabular-nums">{formatCount(list.rows.length, 'item')} · ≈ {formatCurrency(list.totalKopecks)}</p>
        {list.hasUnknownPrices && <p className="hint">Сумма неполная: у некоторых товаров нет оценки.</p>}
      </div>
      {list.rows.length > 0 && <PurchaseProgress label="Прогресс покупок" purchased={list.purchasedCount} total={list.rows.length} />}
    </div>
    {!view.budgetCheck.accepted && <PlanSummary bundle={bundle} projection={projection} onRecalculate={onRecalculate} />}
    {(shopping.loadStatus === 'error' || shopping.loadStatus === 'corrupt' || shopping.issue) && <div className="notice" role="alert">
      <p>{shopping.issue === 'conflict' ? 'Список покупок изменился в другой вкладке. Обновите список перед правкой.'
        : shopping.loadStatus === 'corrupt' ? 'Сохранённые правки списка повреждены. Показан расчёт по меню.'
          : shopping.loadStatus === 'error' ? 'Не удалось открыть сохранённые правки. Показан расчёт по меню.' : 'Не удалось сохранить изменения списка покупок.'}</p>
      <Button onClick={shopping.reload}>Повторить загрузку списка</Button>
    </div>}
    {resetNames.length > 0 && <div className="notice"><p role="status">Потребность изменилась. Проверьте новые расчётные количества для позиций {resetNames.map(name => `«${name}»`).join(', ')}.</p>
      <Button onClick={() => {
        const result = shopping.save({ ...state, resets: state.resets.filter(entry => entry.variantId !== projection.variantId) }, shopping.revision);
        if (result === 'saved') document.getElementById('shopping-add')?.focus();
      }} disabled={!shopping.editable}>Понятно</Button>
    </div>}
    <div className="shopping-toolbar">
      <Button id="shopping-add" variant="primary" disabled={!shopping.editable} onClick={event => openEditor(null, event.currentTarget)}>Добавить товар</Button>
      {list.rows.length > 0 && <Button id="shopping-export" onClick={event => setExportTrigger(event.currentTarget)}>Экспорт PDF и PNG</Button>}
    </div>
    {list.rows.length > 0 && <div className="shopping-filter-tools">
      <select className="shopping-department-select" aria-label="Отдел магазина" value={filter}
        onChange={event => {
          const value = filters.find(option => option === event.target.value);
          if (value) setFilter(value);
        }}>
        {filters.map(value => <option key={value} value={value}>{value === 'Все' ? 'Все отделы' : value}</option>)}
      </select>
      <div className="shopping-filters" role="group" aria-label="Отделы магазина">
        {filters.map(value => <Button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
          <svg className="mr-1 inline-block align-text-bottom" width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={filterIcons[value]} /></svg>
          {value}
        </Button>)}
      </div>
      <Button id="shopping-needed" className="shopping-needed" aria-label="Показать только нужное" aria-pressed={neededOnly} onClick={() => setNeededOnly(!neededOnly)}>Только нужное</Button>
    </div>}
    {allPurchased && <section className="card" aria-labelledby="shopping-complete">
      <h2 id="shopping-complete">Всё куплено!</h2>
      <Link className="primary action-link" to="/plan/new">Новое меню</Link>
    </section>}
    {list.rows.length > 0 && visibleGroups.length === 0 && !allPurchased && <p role="status">В выбранном фильтре нет товаров.</p>}
    {editor && !editor.row && <ShoppingEditor row={null} onSave={saveEditor} onCancel={closeEditor} />}
    {list.rows.length === 0 && (projection.instances.length === 0
      ? <section className="card"><h2>В меню пока нет блюд</h2><p>Добавьте блюда в меню, чтобы получить список покупок</p></section>
      : view.purchases.length === 0 ? <section className="card"><h2>Всё необходимое уже есть дома</h2><p>Покупать ничего не нужно: требуемые количества покрыты запасами</p></section>
        : <section className="card"><h2>В списке пока нет товаров</h2><p>Добавьте товар или измените меню, чтобы пересчитать потребность.</p></section>)}
    {visibleGroups.map(group => <section className="card shopping-group" key={group.category} data-category={group.category} aria-label={group.category}>
      <details open>
        <summary className="min-h-[44px] cursor-pointer py-2">
          <h2 className="inline" tabIndex={-1}>{group.category}</h2>
          <span className="ml-2 tabular-nums">{group.purchasedCount}/{group.rows.length}</span>
        </summary>
      <PurchaseProgress label={`${group.category}: прогресс покупок`} purchased={group.purchasedCount} total={group.rows.length} />
      {group.visible.map(row => {
        const source = row.kind === 'calculated' ? row.source : undefined;
        const presented = presentedById.get(row.id);
        return <article className="shopping-row" key={row.id} data-shopping-id={row.id} data-product-id={source?.productId} data-profile-id={source?.profileId}
          style={{ touchAction: 'pan-y pinch-zoom' }}
          onPointerDown={event => {
            if (event.pointerType !== 'touch' || !event.isPrimary || !shopping.editable || !(event.target instanceof Element)
              || event.target.closest('button, input, label, summary, a, form')) return;
            swipe.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { swipe.current = null; }}
          onPointerUp={event => {
            const start = swipe.current;
            swipe.current = null;
            if (start?.pointer === event.pointerId && start.x - event.clientX >= 72
              && start.x - event.clientX > 2 * Math.abs(start.y - event.clientY)) {
              const trigger = event.currentTarget.querySelector<HTMLElement>('[data-shopping-edit]');
              if (trigger) requestRemoval(row, trigger);
            }
          }}>
        <label className="shopping-check">
          <input type="checkbox" aria-label={`Куплено «${row.name}»`}
            disabled={!shopping.editable} checked={row.purchased} onChange={event => togglePurchased(row, event.currentTarget)} />
        </label>
        <div className="shopping-item">
          <div className={`shopping-item-heading${row.purchased ? ' line-through' : ''}`}>
            <h3>{row.name}</h3>
            <p className="tabular-nums">Купить {formatQuantity(row.quantity)} · {row.costKopecks === null ? 'Без оценки' : `≈ ${formatCurrency(row.costKopecks)}`}</p>
          </div>
          {source && presented && source.covered.amount.numerator > 0n && <p className="hint tabular-nums">Нужно {presented.required} · Из запасов {presented.covered}</p>}
          {presented && <details><summary className="min-h-[44px] py-2 cursor-pointer">{sourceLabel(presented.sourceCount)}</summary>
            {source && source.name !== row.name && <p className="hint">Вес в расчёте указан для продукта «{source.name}».</p>}
            <ul className="pl-4">{presented.sources.map((source, index) => <li key={`${source.instanceId}/${index}`}>{source.date} · {source.slot} · {namesByInstance.get(source.instanceId)} · {source.quantity}</li>)}</ul>
          </details>}
          <div className="shopping-row-actions">
            <Button aria-label={`Изменить «${row.name}»`} data-shopping-edit disabled={!shopping.editable} onClick={event => openEditor(row, event.currentTarget)}>Изменить</Button>
            <Button aria-label={`Удалить «${row.name}»`} disabled={!shopping.editable} onClick={event => requestRemoval(row, event.currentTarget)}>Удалить</Button>
          </div>
        </div>
        {editor?.row?.id === row.id && <ShoppingEditor row={editor.row} onSave={saveEditor} onCancel={closeEditor} />}
      </article>;
      })}
      </details>
    </section>)}
    <footer className="shopping-footer">
      <Link className="action-link" to="/menu">К меню</Link>
      {list.rows.length > 0 && <>
        <ShoppingShare text={shareText} />
        <Button disabled={!shopping.editable} onClick={() => {
          shopping.save({ ...state, checks: state.checks.filter(check => check.variantId !== null && check.variantId !== projection.variantId) }, shopping.revision);
        }}>Сбросить отметки</Button>
      </>}
    </footer>
    {view.budgetCheck.accepted && <PlanSummary bundle={bundle} projection={projection} onRecalculate={onRecalculate} />}
    {(exportTrigger || exportRequested) && <ShoppingPdf list={list} brand={brand} trigger={exportTrigger} onClose={closeExport} />}
    {removal && <ConfirmDialog destructive title="Удалить товар из покупок?" description={`«${removal.row.name}» будет удалён из списка покупок.`}
      confirmLabel="Удалить товар" cancelLabel="Оставить товар" returnFocus={removal.trigger} fallbackFocusId="shopping-add"
      onCancel={() => setRemoval(null)} onConfirm={() => {
        setRemoval(null);
        const original = removal.row;
        const current = list.rows.find(row => row.id === original.id);
        const matching = current?.kind === 'manual' || (current?.kind === 'calculated' && original.kind === 'calculated'
          && shoppingBasis(current.source) === shoppingBasis(original.source));
        if (current && matching && shopping.editable && removal.revision === shopping.revision && removal.variantId === projection.variantId) {
          const neighbors = visibleGroups.find(group => group.category === current.department)?.visible ?? [];
          remove(current, neighbors, removal.trigger);
        } else setRemovalChanged(true);
      }} />}
    {removalChanged && <p className="notice" role="status">Список изменился. Проверьте актуальное количество и повторите удаление.</p>}
    {issues.length > 0 && <section className="card" aria-label="Запасы без количественного покрытия"><h2>Запасы без количественного покрытия</h2>{issues.map(issue => <p key={issue.key}>{issue.name}: {issue.reason}</p>)}</section>}
    <details className="card"><summary className="min-h-[44px] py-2 cursor-pointer">Уже есть дома · ≈ {view.costs.covered}</summary>
      <p className="hint">{coverageSource} Запасы не списываются</p>
      {view.covered.length === 0 ? <p>Нет количественного покрытия запасами</p> : <ul className="pl-4">{view.covered.map(row => <li className="my-4 tabular-nums" key={JSON.stringify([row.productId, row.profileId])}>{shoppingProductName(row)} · {row.covered} · ≈ {row.coveredCost}</li>)}</ul>}
    </details>
  </section>;
}
