import { Link, useNavigate, useSearchParams } from 'react-router';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { GenerationSnapshot } from '../generation/controller';
import { Button, ConfirmDialog } from '../../shared/ui';
import { formatCount, formatDateRange, formatNutrition, selectPlanPresentation } from '../../domain/presentation';
import type { TargetComparison } from '../../domain/presentation';
import { localDateOnly } from '../../domain/plan';
import type { ActivePlanEnvelope, MealCoordinate } from '../../domain/plan';
import type { Nutrition } from '../../domain/catalog';
import type { EmptyMealTarget, MealEditTarget, MealPortionMultiplier, MealSelectionTarget } from '../../domain/mealEdits';
import { PlanSummary } from '../plan/PlanSummary';
import { PlanLoading } from '../plan/PlanLoading';
import { menuDaySlots, menuSearch, resolveMenuView } from '../../domain/menuView';
import { calendarMenuLink, resolveMenuCalendar } from '../../domain/menuCalendar';
import type { MenuView } from '../../domain/menuView';
import type { PlanProjection } from '../../domain/planProjection';
import { selectShoppingList, type ShoppingListState } from '../../domain/shoppingList';
import { MealCard, mealSlotNames } from './MealCard';
import { MealAlternatives, type MealAlternativesActions } from './MealAlternatives';
import { mealEditingUnavailable, pantryCalculationUnavailable } from '../generation/controller';
import { NutritionReminder } from './NutritionReminder';
import { MenuCalendar } from './MenuCalendar';

const labels = { calories: 'Калории', protein: 'Белки', fat: 'Жиры', carbohydrates: 'Углеводы' } as const;
const desktopQuery = '(min-width: 1280px)';
const weekDayLabel = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' });
const subscribeDesktop = (notify: () => void) => {
  const query = window.matchMedia(desktopQuery); query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
// Ephemeral local navigation origin only; no saved menu data or totals are copied.
let recipeOrigin: { variantId: string; instanceId: string } | null = null;
const emptySlotId = ({ date, slot }: MealCoordinate) => `empty-slot-${date}-${slot}`;
type PortionError = { target: MealEditTarget; content: ReactNode };

function ShoppingAction({ label }: { label?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = bar.current, main = element?.closest('main');
    if (!element || !main) return;
    const viewport = window.visualViewport;
    const measure = () => {
      const available = viewport?.height ?? window.innerHeight;
      const shortMobile = window.innerWidth < 768 && available <= 700;
      const inFlow = shortMobile || available < 500 || window.innerHeight - available > 150 || element.getBoundingClientRect().height > available / 3;
      element.dataset.inFlow = String(inFlow);
      main.style.setProperty('--shopping-height', inFlow ? '0px' : `${element.getBoundingClientRect().height}px`);
    };
    const observer = new ResizeObserver(measure); observer.observe(element);
    window.addEventListener('resize', measure); viewport?.addEventListener('resize', measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); viewport?.removeEventListener('resize', measure); main.style.removeProperty('--shopping-height'); };
  }, []);
  return <div ref={bar} className="menu-shopping"><Link className="primary action-link" to="/shopping">Список покупок{label && ` · ${label}`}</Link></div>;
}

function MenuDays({ projection, catalogVersion, selected, onChange, days, today, people, editingDisabled, showPantry, onReplace, onRemove, onAdd, onChangePortions, portionError }: {
  projection: PlanProjection; catalogVersion: string; selected: MenuView; onChange(value: MenuView): void;
  days: ReturnType<typeof selectPlanPresentation>['days']; today: string; people: number; editingDisabled: boolean; showPantry: boolean;
  onChangePortions?: (target: MealEditTarget, multiplier: MealPortionMultiplier) => void;
  portionError?: PortionError;
  onReplace?: (target: MealEditTarget, recipeName: string, trigger: HTMLElement) => void;
  onRemove?: (target: MealEditTarget, trigger: HTMLElement) => void;
  onAdd?: (target: EmptyMealTarget, trigger: HTMLElement) => void;
}) {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches);
  const grid = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const pointerFocus = useRef(false);
  const [focusedDay, setFocusedDay] = useState<string | null>(null);
  const [openActions, setOpenActions] = useState<string | null>(null);
  const [calendarWindow, setCalendarWindow] = useState({ start: true, end: true, first: 0, last: 0 });
  const calendar = calendarMenuLink({ day: selected.day ?? today, mode: selected.mode });
  const dayMode = !desktop && selected.mode === 'day';
  const errorTarget = portionError?.target;
  const errorCardId = errorTarget?.variantId === projection.variantId && (!dayMode || selected.day === errorTarget.date)
    ? projection.instances.find(row => row.instance.id === errorTarget.instanceId)?.instance.id : undefined;
  useEffect(() => {
    // Safari can focus the containing tabpanel on pointerdown. Scrolling it
    // then moves the card before pointerup and cancels the native link click.
    const pointer = () => { pointerFocus.current = true; };
    const keyboard = () => { pointerFocus.current = false; };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, []);
  useLayoutEffect(() => {
    const main = grid.current?.closest('main');
    main?.classList.add('menu-main');
    return () => main?.classList.remove('menu-main');
  }, []);
  useEffect(() => {
    const origin = recipeOrigin;
    if (!origin) return;
    recipeOrigin = null;
    const frame = requestAnimationFrame(() => {
      const row = origin.variantId === projection.variantId && projection.instances.find(item => item.instance.id === origin.instanceId);
      const element = row ? [...(grid.current?.querySelectorAll<HTMLElement>('[data-instance-id]') ?? [])].find(item => item.dataset.instanceId === origin.instanceId)?.querySelector<HTMLAnchorElement>('a') : null;
      (element ?? document.getElementById('menu-title'))?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [projection]);
  useLayoutEffect(() => {
    const host = grid.current;
    if (!desktop || !host) return;
    let frame = 0;
    const dayColumns = [...host.querySelectorAll<HTMLElement>('.menu-day')];
    const updateWindow = () => {
      const start = host.scrollLeft <= 1;
      const end = host.scrollLeft + host.clientWidth >= host.scrollWidth - 1;
      const bounds = host.getBoundingClientRect();
      const visible = dayColumns.flatMap((column, index) => {
        const rect = column.getBoundingClientRect();
        return Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) >= rect.width / 2 ? [index] : [];
      });
      const first = visible[0] ?? 0;
      const last = visible[visible.length - 1] ?? first;
      setCalendarWindow(previous => previous.start === start && previous.end === end && previous.first === first && previous.last === last
        ? previous : { start, end, first, last });
    };
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const measurements = ['breakfast', 'lunch', 'dinner', 'snack'].map(slot => {
          const heights = [...host.querySelectorAll<HTMLElement>(`.meal-card[data-slot="${slot}"]`)].map(item => item.getBoundingClientRect().height);
          return [`--${slot}-height`, `${Math.ceil(Math.max(0, ...heights))}px`];
        });
        const headers = [...host.querySelectorAll<HTMLElement>('.menu-day-title')].map(item => item.getBoundingClientRect().height);
        measurements.push(['--day-heading-height', `${Math.ceil(Math.max(0, ...headers))}px`]);
        measurements.forEach(([name, value]) => host.style.setProperty(name, value));
        updateWindow();
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    host.querySelectorAll('.meal-card, .menu-day-title').forEach(element => observer.observe(element));
    host.addEventListener('scroll', updateWindow, { passive: true });
    measure();
    return () => { host.removeEventListener('scroll', updateWindow); observer.disconnect(); cancelAnimationFrame(frame); };
  }, [desktop, projection]);
  function scrollCalendar(direction: -1 | 1) {
    const host = grid.current;
    const day = host?.querySelector<HTMLElement>('.menu-day');
    if (host && day) host.scrollBy({ left: direction * Math.max(day.offsetWidth, host.clientWidth - day.offsetWidth) });
  }
  return <>
    {!errorCardId && portionError?.content}
    <div className="menu-mobile-controls">
      <div className="menu-mode">
        <div role="group" aria-label="Вид меню">
          <Button aria-pressed={selected.mode === 'day'} onClick={() => onChange({ ...selected, mode: 'day' })}>Текущий день</Button>
          <Button aria-pressed={selected.mode === 'week'} onClick={() => onChange({ ...selected, mode: 'week' })}>Вся неделя</Button>
        </div>
        <Link className="action-link menu-calendar-link" to={calendar}>Открыть календарь</Link>
      </div>
      {dayMode && <div ref={tabs} className="menu-day-tabs" role="tablist" aria-label="Дни меню" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedDay(null); }} onKeyDown={event => {
        const controls = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')];
        const index = controls.indexOf(document.activeElement as HTMLButtonElement);
        if (index < 0) return;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 : event.key === 'ArrowRight' ? (index + 1) % controls.length : event.key === 'ArrowLeft' ? (index + controls.length - 1) % controls.length : null;
        if (next !== null) { event.preventDefault(); controls[next].focus(); }
      }}>{days.map(day => <button type="button" role="tab" key={day.dateOnly} id={`day-tab-${day.dateOnly}`} data-day={day.dateOnly} aria-label={`${day.date}${day.dateOnly === today ? ' · Сегодня' : ''}`} aria-current={day.dateOnly === today ? 'date' : undefined} aria-selected={selected.day === day.dateOnly} aria-controls={`day-panel-${day.dateOnly}`} tabIndex={(focusedDay ?? selected.day) === day.dateOnly ? 0 : -1} onFocus={() => setFocusedDay(day.dateOnly)} onClick={() => onChange({ ...selected, day: day.dateOnly })}>
        <span>{weekDayLabel.format(new Date(`${day.dateOnly}T00:00:00Z`))}</span>
        <strong>{Number(day.dateOnly.slice(-2))}</strong>
      </button>)}</div>}
    </div>
    <div className="menu-calendar-frame">
    <div className="menu-desktop-controls">
      <p>{days.length === 1 ? 'День меню' : days.length === 7 ? 'Вся неделя' : 'Все дни'} <span>· {days[calendarWindow.first]?.date}{calendarWindow.last !== calendarWindow.first && days[calendarWindow.last] ? ` — ${days[calendarWindow.last].date}` : ''}</span></p>
      {(!calendarWindow.start || !calendarWindow.end) && <div role="group" aria-label="Прокрутка календаря">
        <Button aria-label="Предыдущие дни" aria-controls="menu-calendar" aria-disabled={calendarWindow.start} onClick={() => { if (!calendarWindow.start) scrollCalendar(-1); }}>←</Button>
        <Button aria-label="Следующие дни" aria-controls="menu-calendar" aria-disabled={calendarWindow.end} onClick={() => { if (!calendarWindow.end) scrollCalendar(1); }}>→</Button>
      </div>}
      <Link className="action-link menu-calendar-link" to={calendar}>Открыть календарь</Link>
    </div>
    <div className="menu-days" id="menu-calendar" ref={grid} role={desktop ? 'region' : undefined} aria-label={desktop ? 'Календарь меню' : undefined}
      data-short-plan={days.length <= 2 || undefined} tabIndex={desktop ? 0 : undefined} style={{ '--day-count': days.length } as CSSProperties}>
      {days.map(day => <section className="card menu-day items-start" key={day.dateOnly} id={`day-panel-${day.dateOnly}`} data-date={day.dateOnly} hidden={dayMode && selected.day !== day.dateOnly} role={dayMode ? 'tabpanel' : undefined} aria-labelledby={dayMode ? `day-tab-${day.dateOnly}` : `day-title-${day.dateOnly}`} tabIndex={dayMode && selected.day === day.dateOnly ? 0 : undefined} onFocus={event => {
        if (pointerFocus.current) return;
        // Firefox native focus scrolling can ignore the reserved sticky area.
        event.target.scrollIntoView({ block: event.target === event.currentTarget ? 'start' : 'nearest' });
      }}>
        <header><h2 id={`day-title-${day.dateOnly}`} className="menu-day-title">{day.date}{day.dateOnly === today ? ' · Сегодня' : ''}</h2></header>
        {menuDaySlots(day.dateOnly, projection.instances).map(({ slot, row }, index) => {
          if (!row) return <div key={slot} id={emptySlotId({ date: day.dateOnly, slot })} data-empty-date={day.dateOnly} data-slot={slot} tabIndex={-1} className="meal-card rounded-[var(--radius-field)] border border-[var(--color-border)] p-2">
            <h3 className={`meal-slot meal-slot-${slot}`}>{mealSlotNames[slot]}</h3>
            {onAdd && <Button className="mt-2 w-full px-2" disabled={editingDisabled} onClick={event => onAdd({ kind: 'empty', variantId: projection.variantId, date: day.dateOnly, slot }, event.currentTarget)}>+ Добавить блюдо</Button>}
          </div>;
          const instance = row.instance, recipeName = instance.recipeSnapshot.name;
          const target = { variantId: projection.variantId, date: instance.date, slot: instance.slot, instanceId: instance.id, recipeId: instance.recipeId };
          const expanded = openActions === instance.id && !editingDisabled;
          const actionsId = `actions-${instance.id}`;
          const actions = <>
            {onReplace && <Button className="meal-replace" aria-label="Заменить блюдо" disabled={editingDisabled}
              onClick={event => onReplace(target, recipeName, event.currentTarget)}>Заменить</Button>}
            {onRemove && <div className="meal-actions" onKeyDown={event => {
              if (event.key === 'Escape' && expanded) {
                event.preventDefault(); setOpenActions(null); event.currentTarget.querySelector('button')?.focus();
              }
            }}>
              <Button className="!min-w-[44px] !px-2" aria-label={`Действия для блюда ${recipeName} · ${day.date} · ${mealSlotNames[instance.slot]}`} aria-expanded={expanded} aria-controls={actionsId} disabled={editingDisabled} onClick={() => setOpenActions(expanded ? null : instance.id)}>⋯</Button>
              <div className="meal-action-options" id={actionsId} hidden={!expanded}>
                <Button className="!px-2 text-[var(--color-danger)]" onClick={event => onRemove(target, event.currentTarget)}>Убрать из меню</Button>
              </div>
            </div>}
          </>;
          return <MealCard key={slot} row={row} catalogVersion={catalogVersion} variantId={projection.variantId} view={selected} priority={index === 0 && (desktop ? day.dateOnly === days[0]?.dateOnly : day.dateOnly === selected.day)} actions={actions} showPantry={showPantry}
            people={people} editingDisabled={editingDisabled} onChangePortions={onChangePortions ? multiplier => onChangePortions(target, multiplier) : undefined}
            portionError={errorCardId === instance.id ? portionError?.content : undefined}
            onOpen={() => { recipeOrigin = { variantId: projection.variantId, instanceId: instance.id }; }} />;
        })}
        <div className="menu-day-totals"><h3>На человека за день</h3><NutritionSummary values={day.personNutrition} target={day.targetComparison} /><p>{day.costBasis}: {day.ingredientCost}</p><details><summary className="min-h-[44px] py-2">КБЖУ семьи за день</summary><NutritionSummary values={day.familyNutrition} /></details></div>
      </section>)}
    </div>
    </div>
  </>;
}
function NutritionSummary({ values, target }: { values: ReturnType<typeof formatNutrition>; target?: TargetComparison }) {
  const deviations = target?.status === 'known' ? formatNutrition(Object.fromEntries(Object.entries(target.metrics).map(([key, metric]) => [key, metric.delta])) as unknown as Nutrition) : null;
  return <dl className="grid grid-cols-2 gap-2 tabular-nums">{Object.entries(labels).map(([name, label]) => {
    const key = name as keyof typeof labels, unit = key === 'calories' ? 'ккал' : 'г';
    const metric = target?.status === 'known' ? target.metrics[key] : null;
    return <div key={key} className="min-w-0"><dt>{label}</dt><dd className="m-0">{metric ? metric.label : values[key]} {unit}
      {metric && <><p className="hint">Отклонение: {deviations![key]} {unit}</p>{metric.warning && <p className="field-error">{metric.target.numerator === 0n ? 'Выше заданного значения 0 г' : `${label} выше ручной цели более чем на 10%`}</p>}</>}
    </dd></div>;
  })}</dl>;
}
export function MenuPage({ snapshot, shoppingState, onRetryLoad, onSelectVariant, onRetrySave, onCancel, onAppend, onRetryGeneration, onRecreate, onRecalculate, mealAlternatives, onRemove, onChangePortions, portionError, nutritionReminder }: {
  snapshot: GenerationSnapshot; shoppingState?: ShoppingListState | null; onRetryLoad(): void; onSelectVariant?(id: string): void; onRetrySave?(): void;
  onCancel?(): void; onAppend?(): void; onRetryGeneration?(): void; onRecreate?(focusAnchor: string): void; onRecalculate?(trigger: HTMLElement): void;
  mealAlternatives?: MealAlternativesActions; onRemove?(target: MealEditTarget, expectedPlan: ActivePlanEnvelope, expectedRevision?: number): void;
  onChangePortions?(target: MealEditTarget, multiplier: MealPortionMultiplier, expectedPlan: ActivePlanEnvelope, expectedRevision?: number): void;
  portionError?: PortionError;
  nutritionReminder?: { onOpen(): void; onDismiss(): void };
}) {
  const [replacementTrigger, setReplacementTrigger] = useState<HTMLElement | null>(null);
  const [mealChoice, setMealChoice] = useState<{ target: MealSelectionTarget; recipeName?: string; trigger: HTMLElement } | null>(null);
  const [removal, setRemoval] = useState<{ target: MealEditTarget; trigger: HTMLElement; plan: ActivePlanEnvelope; revision?: number } | null>(null);
  const editedFocus = useRef<MealSelectionTarget | null>(null);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const today = localDateOnly(new Date());
  const calendar = resolveMenuCalendar(params.toString(), today);
  const showingCalendar = calendar !== null;
  const calendarWasOpen = useRef(false);
  useEffect(() => {
    if (calendarWasOpen.current && !showingCalendar) document.getElementById('menu-title')?.focus();
    calendarWasOpen.current = showingCalendar;
  }, [showingCalendar]);
  useEffect(() => {
    if (snapshot.status === 'succeeded' && snapshot.intent === 'replace') document.getElementById('menu-title')?.focus();
  }, [snapshot.status, snapshot.intent]);
  useEffect(() => {
    const target = editedFocus.current;
    if (!target || snapshot.status === 'saving') return;
    if (snapshot.intent !== 'edit' || snapshot.status === 'idle') { editedFocus.current = null; return; }
    if (!['succeeded', 'error', 'memory-only'].includes(snapshot.status)) return;
    if (snapshot.status !== 'memory-only') editedFocus.current = null;
    const day = document.getElementById(`day-panel-${target.date}`);
    const occupied = !day?.hidden && day?.querySelector<HTMLElement>(`[data-slot="${target.slot}"][data-instance-id] a`);
    const empty = !day?.hidden && document.getElementById(emptySlotId(target));
    (occupied || (empty && (empty.querySelector('button') ?? empty)) || document.getElementById('menu-title'))?.focus();
  }, [snapshot.status, snapshot.intent]);
  const bundle = snapshot.active;
  if (calendar) {
    if (snapshot.loadStatus === 'pending' || snapshot.loadStatus === 'unloaded') return <PlanLoading kind="menu" />;
    return <MenuCalendar view={calendar} today={today} active={bundle}
      onChange={next => void navigate(calendarMenuLink(next))} />;
  }
  if (!bundle) {
    if (snapshot.loadStatus === 'pending' || snapshot.loadStatus === 'unloaded') return <PlanLoading kind="menu" />;
    if (snapshot.loadStatus === 'error' || snapshot.loadStatus === 'corrupt') return <section className="route-state"><h1 tabIndex={-1}>{snapshot.loadStatus === 'corrupt' ? 'Сохранённое меню повреждено или несовместимо с текущей версией' : 'Не удалось загрузить меню'}</h1><p>Исходная запись не изменена. Повторите загрузку или составьте новое меню</p><Button variant="primary" onClick={onRetryLoad}>Повторить загрузку</Button><Link className="action-link" to="/plan/new">К настройкам</Link></section>;
    return <section className="route-state"><h1 id="menu-title" tabIndex={-1}>Меню пока нет</h1><p>Укажите бюджет и предпочтения, чтобы подобрать блюда.</p><Link className="primary action-link" to="/plan/new">Составить меню</Link><Link className="action-link menu-calendar-link" to={calendarMenuLink({ day: today, mode: 'day' })}>Открыть календарь</Link></section>;
  }
  const { plan } = bundle;
  const projection = bundle.projections.find(item => item.variantId === plan.activeVariantId)!;
  const settings = plan.inputs.appliedSettings;
  const showPantry = !pantryCalculationUnavailable(snapshot);
  const activeIndex = plan.variants.findIndex(variant => variant.id === plan.activeVariantId);
  const saving = snapshot.status === 'saving';
  const editing = snapshot.intent === 'edit';
  const busy = saving || snapshot.status === 'pending';
  const editingDisabled = mealEditingUnavailable(snapshot);
  const view = selectPlanPresentation(projection, settings.target);
  const shoppingCount = showPantry && shoppingState
    ? formatCount(selectShoppingList(projection, shoppingState).rows.length, 'item')
    : view.itemCount;
  const selected = resolveMenuView(params.toString(), plan.inputs.dates, today);
  const showNutritionReminder = !!nutritionReminder && settings.target.status === 'absent';
  return <section data-plan-id={plan.activeVariantId} className="plan-read-model menu-page [overflow-wrap:anywhere]">
    <header className={showNutritionReminder ? 'screen-heading menu-heading-with-reminder' : 'screen-heading'}>
      <h1 id="menu-title" tabIndex={-1}>{view.days.length === 7 ? 'Меню на неделю' : `Меню на ${view.period}`}</h1>
      <p>{formatDateRange(plan.inputs.dates[0], plan.inputs.dates[plan.inputs.dates.length - 1])} · На {view.people}</p>
      {nutritionReminder && showNutritionReminder && <NutritionReminder {...nutritionReminder} />}
    </header>
    <section id="variants" tabIndex={-1} className="card menu-variants" aria-label="Варианты меню" aria-busy={busy} data-single={plan.variants.length === 1 || undefined}>
      <div className="menu-variant-heading">
        <h2>Вариант {activeIndex + 1} из {plan.variants.length}</h2>
        <div className="menu-variant-arrows flex gap-2">
          <Button aria-label="Предыдущий вариант" disabled={editingDisabled || activeIndex === 0} onClick={() => onSelectVariant?.(plan.variants[activeIndex - 1].id)}><span aria-hidden="true">←</span></Button>
          <Button aria-label="Следующий вариант" disabled={editingDisabled || activeIndex === plan.variants.length - 1} onClick={() => onSelectVariant?.(plan.variants[activeIndex + 1].id)}><span aria-hidden="true">→</span></Button>
        </div>
      </div>
      {snapshot.initialSearchCount === null && plan.variants.length === 1 && <p className="menu-single-note">В сохранённом наборе 1 вариант</p>}
      {snapshot.initialSearchCount !== null && snapshot.initialSearchCount < 3 && <p>Найдено {snapshot.initialSearchCount} из 3 вариантов. Поиск ограничен; другие допустимые меню могут существовать.</p>}
      <ul className="menu-variant-list">{plan.variants.map((variant, index) => {
        const costs = selectPlanPresentation(bundle.projections.find(row => row.variantId === variant.id)!, settings.target).costs;
        const selected = variant.id === plan.activeVariantId;
        return <li key={variant.id}><Button aria-pressed={selected} disabled={editingDisabled} onClick={() => onSelectVariant?.(variant.id)}><span>Вариант {index + 1}</span>{showPantry && <> <span className="variant-price"><span className="sr-only">Купить: </span>≈ {costs.purchase}</span></>}{selected && <span className="sr-only"> · Выбран</span>}</Button>{saving && snapshot.intent === 'select' && snapshot.candidate?.plan.activeVariantId === variant.id && <p role="status">Сохраняем выбор… Предыдущее меню остаётся активным</p>}</li>;
      })}</ul>
      <div className="menu-variant-actions"><Button id="append-variant" disabled={editingDisabled || snapshot.status === 'memory-only' || plan.variants.length >= 12} onClick={onAppend}>Пересобрать</Button>
      {plan.variants.length >= 12 && <div><p>В наборе 12 вариантов — это предел хранения на этом устройстве. Чтобы продолжить подбор, создайте новый набор</p><Button id="create-new-set" disabled={editingDisabled} onClick={event => setReplacementTrigger(event.currentTarget)}>Создать новый набор</Button></div>}
      <details><summary className="min-h-[44px] py-2">Действия с меню</summary><div className="grid gap-2"><Button id="recreate-set" disabled={editingDisabled} onClick={event => setReplacementTrigger(event.currentTarget)}>Составить заново</Button><Link className="action-link" to="/plan/new">Изменить настройки</Link>{showPantry && <Link className="action-link" to="/shopping?export=pdf">Экспорт PDF</Link>}</div></details></div>
      {snapshot.status === 'pending' && <div><progress aria-label={snapshot.intent === 'replace' ? 'Подбор нового набора' : 'Подбор нового варианта'} /><p role="status">{snapshot.intent === 'replace' ? 'Подбираем новый набор…' : 'Ищем новый вариант…'} Используем применённые настройки и даты этого меню. Прежнее меню остаётся доступным</p><Button onClick={onCancel}>Отменить подбор</Button></div>}
      {saving && !editing && <div>{snapshot.intent !== 'select' && <p role="status">{snapshot.intent === 'append' ? 'Сохраняем новый вариант…' : 'Сохраняем новый набор…'} Предыдущее меню остаётся активным</p>}<Button onClick={onCancel}>Отмена</Button></div>}
      {snapshot.status === 'succeeded' && !editing && <p role="status" className={snapshot.intent === 'append' ? 'hint' : 'sr-only'}>{snapshot.intent === 'append' ? `Новый вариант добавлен и выбран. В наборе ${formatCount(plan.variants.length, 'variant')}` : `Выбран вариант ${activeIndex + 1} из ${plan.variants.length}. Меню и список покупок обновлены`}</p>}
      {snapshot.status === 'memory-only' && !editing && <div role="alert"><p>{snapshot.intent === 'append' ? 'Новый вариант рассчитан, но не сохранён' : snapshot.intent === 'replace' ? 'Новый набор рассчитан, но не сохранён' : 'Не удалось сохранить выбор варианта'}</p><p>{snapshot.intent === 'select' ? 'Активным осталось прежнее меню. Повторите сохранение' : 'Результат доступен только до закрытия страницы. Прежнее меню не изменено'}</p><Button onClick={onRetrySave}>Повторить сохранение</Button><Button onClick={onCancel}>Оставить текущее меню</Button>{snapshot.saveError === 'blocked' && <Button onClick={onRetryLoad}>Повторить загрузку</Button>}</div>}
      {snapshot.status === 'no-new-result' && <div role="alert"><h3>Новый вариант не найден</h3><p>За отведённый поиск не удалось найти ещё один допустимый вариант. Прежние варианты сохранены</p><Button onClick={onRetryGeneration}>Повторить</Button><Link className="action-link" to="/plan/new">Изменить настройки</Link></div>}
      {snapshot.status === 'idle' && snapshot.origin && (snapshot.intent === 'append' || snapshot.intent === 'replace') && <p role="status">Подбор отменён. Прежнее меню не изменено</p>}
      {snapshot.status === 'error' && !editing && <div role="alert"><p>{snapshot.error?.message}. Предыдущее меню не изменено</p><Button onClick={onRetryGeneration}>Повторить</Button><Link className="action-link" to="/plan/new">Изменить настройки</Link></div>}
    </section>
    {showPantry && !view.budgetCheck.accepted && <PlanSummary bundle={bundle} projection={projection} onRecalculate={onRecalculate} />}
    <MenuDays projection={projection} catalogVersion={plan.inputs.catalogVersion} selected={selected} onChange={next => setParams(menuSearch(next))} days={view.days} today={today} people={settings.people} editingDisabled={editingDisabled} showPantry={showPantry} portionError={portionError}
      onChangePortions={onChangePortions ? (target, multiplier) => onChangePortions(target, multiplier, plan, snapshot.editRevision) : undefined}
      onReplace={mealAlternatives ? (target, recipeName, trigger) => setMealChoice({ target, recipeName, trigger }) : undefined}
      onRemove={onRemove ? (target, trigger) => setRemoval({ target, trigger, plan, revision: snapshot.editRevision }) : undefined}
      onAdd={mealAlternatives ? (target, trigger) => setMealChoice({ target, trigger }) : undefined} />
    <ShoppingAction label={showPantry ? shoppingCount : undefined} />
    {showPantry && view.budgetCheck.accepted && <PlanSummary bundle={bundle} projection={projection} onRecalculate={onRecalculate} />}
    <section className="card"><h2>Среднее на человека в день</h2><NutritionSummary values={view.averagePersonDayNutrition} target={view.targetComparison} />
      <p>{settings.target.status === 'absent' ? 'Ручная цель КБЖУ не задана' : settings.target.source.kind === 'manual' ? 'Цель введена вручную · на человека в день' : 'Цель из сохранённого расчёта · на человека в день'}</p>
      <p className="hint">КБЖУ рассчитаны по составу продуктов и не являются медицинской рекомендацией</p>
      <p className="hint">Расчёт не подтверждает полноценность рациона.</p>
    </section>
    <div className="menu-notes">
      {!(saving && editing) && snapshot.loadStatus === 'loaded' && <p>Меню сохранено на этом устройстве</p>}
      <p>Ккал и стоимость — на одну порцию. Цена ингредиентов до вычета запасов</p>
      <p>Покупки для той же семьи на весь период. Запасы учитываются в каждом варианте отдельно.</p>
      <p>Фотоиллюстрация создана с помощью ИИ; внешний вид блюда может отличаться. Изображение не является источником КБЖУ</p>
    </div>
    {mealChoice && mealAlternatives && <MealAlternatives {...mealChoice} revision={snapshot.editRevision} request={mealAlternatives.request} onClose={() => setMealChoice(null)} onChoose={(recipeId, revision) => {
      editedFocus.current = mealChoice.target;
      setMealChoice(null); mealAlternatives.select(mealChoice.target, recipeId, revision);
    }} />}
    {removal && <ConfirmDialog destructive title="Убрать блюдо из меню?" description="Этот приём пищи останется пустым. Позже сюда можно добавить другое блюдо." cancelLabel="Оставить блюдо" confirmLabel="Убрать из меню" returnFocus={removal.trigger} fallbackFocusId="menu-title" onCancel={() => setRemoval(null)} onConfirm={() => {
      setRemoval(null);
      editedFocus.current = removal.target;
      onRemove?.(removal.target, removal.plan, removal.revision);
    }} />}
    {replacementTrigger && <ConfirmDialog title="Создать новый набор меню?" description={`После успешного сохранения нового набора прежние ${formatCount(plan.variants.length, 'variant')} будут заменены. До этого текущее меню останется доступным`} cancelLabel="Оставить варианты" confirmLabel="Создать новый набор" returnFocus={replacementTrigger} fallbackFocusId="menu-title" onCancel={() => setReplacementTrigger(null)} onConfirm={() => {
      const anchor = replacementTrigger.id;
      setReplacementTrigger(null); onRecreate?.(anchor);
    }} />}
  </section>;
}
