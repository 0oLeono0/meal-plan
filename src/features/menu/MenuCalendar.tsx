import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { ActiveBundle } from '../../adapters/activePlan';
import { browserStorage, browserStorageEventKey } from '../../adapters/browserWorkspace';
import { MENU_HISTORY_KEY, readMenuHistory } from '../../adapters/savedMeals';
import { calendarWeek, moveCalendarDate, type MenuCalendarView } from '../../domain/menuCalendar';
import { menuSearch } from '../../domain/menuView';
import { mealSlots } from '../../domain/plan';
import { formatDateOnly, formatDateRange } from '../../domain/presentation';
import { Button, Field } from '../../shared/ui';
import { mealSlotNames } from './MealCard';

function loadHistory() {
  try { return readMenuHistory(browserStorage()); }
  catch { return null; }
}

const shortWeekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' });

export function MenuCalendar({ view, today, active, onChange }: {
  view: MenuCalendarView;
  today: string;
  active: ActiveBundle | null;
  onChange(next: MenuCalendarView): void;
}) {
  const [history, setHistory] = useState(loadHistory);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    function refresh(event: StorageEvent) {
      const key = browserStorageEventKey(event);
      if (key === MENU_HISTORY_KEY || key === null) setHistory(loadHistory());
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  const dates = calendarWeek(view.day);
  const previous = moveCalendarDate(view.day, -7);
  const next = moveCalendarDate(view.day, 7);
  const activeDates = active?.plan.inputs.dates ?? [];
  const activeVariant = active?.plan.variants.find(variant => variant.id === active.plan.activeVariantId);
  const week = dates.map(date => {
    const isActive = activeDates.includes(date);
    const archived = isActive ? undefined : history?.find(menu => menu.start <= date && date <= menu.end);
    const meals = isActive
      ? (activeVariant?.instances ?? []).filter(meal => meal.date === date).map(meal => ({ id: meal.id, slot: meal.slot, name: meal.recipeSnapshot.name }))
      : (archived?.meals ?? []).filter(meal => meal.date === date);
    return { date, isActive, archived, meals: mealSlots.flatMap(slot => meals.filter(meal => meal.slot === slot)) };
  });
  const visibleDays = view.mode === 'week' ? week : week.filter(day => day.date === view.day);
  function chooseDay(day: string) { onChange({ ...view, day }); }

  return <section className="menu-calendar-page grid gap-4">
    <header className="screen-heading">
      <h1 id="menu-title" ref={heading} tabIndex={-1}>Календарь меню</h1>
      <Link to="/menu" className="action-link">К текущему меню</Link>
    </header>
    <section className="card grid gap-3" aria-label="Выбор даты и недели">
      <div className="menu-calendar-controls">
        <Button aria-label="Предыдущая неделя" disabled={!previous} onClick={() => previous && chooseDay(previous)}>←</Button>
        <h2 aria-live="polite">{formatDateRange(dates[0], dates[dates.length - 1])}</h2>
        <Button aria-label="Следующая неделя" disabled={!next} onClick={() => next && chooseDay(next)}>→</Button>
      </div>
      <Field id="menu-calendar-date" label="Выбрать дату">
        <input id="menu-calendar-date" type="date" min="1900-01-01" max="9999-12-31" value={view.day}
          onChange={event => {
            const day = moveCalendarDate(event.currentTarget.value, 0);
            if (day) chooseDay(day);
          }} />
      </Field>
      <div className="menu-calendar-mode" role="group" aria-label="Вид календаря">
        <Button aria-pressed={view.mode === 'day'} onClick={() => onChange({ ...view, mode: 'day' })}>День</Button>
        <Button aria-pressed={view.mode === 'week'} onClick={() => onChange({ ...view, mode: 'week' })}>Неделя</Button>
      </div>
      <div className="menu-calendar-weekdays" role="group" aria-label="Дни недели">
        {week.map(({ date, meals }) => <Button key={date} aria-label={formatDateOnly(date)} aria-pressed={date === view.day}
          aria-describedby={meals.length ? 'calendar-meal-marker' : undefined}
          data-has-meals={meals.length > 0 || undefined}
          aria-current={date === today ? 'date' : undefined} onClick={() => onChange({ day: date, mode: 'day' })}>
          <span>{shortWeekday.format(new Date(`${date}T00:00:00Z`))}</span><strong>{Number(date.slice(-2))}</strong>
        </Button>)}
      </div>
      {week.some(day => day.meals.length > 0) && <p className="menu-calendar-legend" id="calendar-meal-marker">Есть блюда</p>}
    </section>
    {history === null && <div role="alert" className="notice">
      <p>Не удалось загрузить историю меню.</p><Button onClick={() => setHistory(loadHistory())}>Повторить</Button>
    </div>}
    {visibleDays.map(({ date, isActive, archived, meals }) => <article className="card grid gap-2" key={date} aria-label={formatDateOnly(date)}>
        <h2>{formatDateOnly(date)}</h2>
        {isActive && <p className="hint">Текущее меню</p>}
        {archived && <p className="hint">Меню из истории</p>}
        {meals.length ? <ul className="menu-calendar-meals">{meals.map(meal => <li key={meal.id}>
          <span>{mealSlotNames[meal.slot]}</span><strong>{meal.name}</strong>
        </li>)}</ul> : <p>{!isActive && !archived && history === null ? 'История на эту дату недоступна.' : 'На эту дату нет блюд.'}</p>}
        {isActive && <Link className="action-link" to={`/menu?${menuSearch({ day: date, mode: 'day' })}`}>Открыть день в меню</Link>}
      </article>)}
  </section>;
}
