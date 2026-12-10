import { calendarDates } from './plan';
import type { MenuMode } from './menuView';

export interface MenuCalendarView {
  day: string;
  mode: MenuMode;
}

export function moveCalendarDate(day: string, offset: number): string | null {
  try {
    calendarDates(day, 1);
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    const shifted = date.toISOString().slice(0, 10);
    return calendarDates(shifted, 1)[0];
  } catch { return null; }
}

export function calendarWeek(day: string): string[] {
  const date = new Date(`${day}T00:00:00Z`);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => moveCalendarDate(day, index - mondayOffset))
    .filter((date): date is string => date !== null);
}

export function resolveMenuCalendar(search: string, fallbackDay: string): MenuCalendarView | null {
  const params = new URLSearchParams(search);
  if (!params.has('calendar')) return null;
  const mode = params.get('view') ?? 'day';
  const day = params.getAll('calendar');
  if (search.length > 1024 || day.length !== 1 || params.getAll('view').length > 1 || (mode !== 'day' && mode !== 'week')) {
    return { day: fallbackDay, mode: 'day' };
  }
  return { day: moveCalendarDate(day[0], 0) ?? fallbackDay, mode };
}

export function calendarMenuLink(view: MenuCalendarView): string {
  return `/menu?${new URLSearchParams({ calendar: view.day, view: view.mode })}`;
}
