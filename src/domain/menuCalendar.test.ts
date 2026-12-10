import { describe, expect, it } from 'vitest';
import { calendarMenuLink, calendarWeek, moveCalendarDate, resolveMenuCalendar } from './menuCalendar';

describe('календарь меню', () => {
  it('показывает неделю с понедельника по воскресенье через границу года', () => {
    expect(calendarWeek('2027-01-02')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });

  it('листит недели с сохранением дня недели и проходит високосную дату', () => {
    expect(moveCalendarDate('2024-02-29', 7)).toBe('2024-03-07');
    expect(moveCalendarDate('2024-02-29', -7)).toBe('2024-02-22');
    expect(moveCalendarDate('1900-01-01', -7)).toBeNull();
    expect(moveCalendarDate('9999-12-31', 7)).toBeNull();
  });

  it('распознаёт календарную ссылку, сохраняет дату и отклоняет неверный ввод', () => {
    const view = { day: '2026-12-31', mode: 'week' } as const;
    expect(resolveMenuCalendar(calendarMenuLink(view).split('?')[1], '2026-12-10')).toEqual(view);
    expect(resolveMenuCalendar('?view=week&day=2026-12-31', '2026-12-10')).toBeNull();
    for (const search of ['?calendar=2026-02-30', '?calendar=2026-12-01&calendar=2026-12-02', '?calendar=2026-12-01&view=bad']) {
      expect(resolveMenuCalendar(search, '2026-12-10')).toEqual({ day: '2026-12-10', mode: 'day' });
    }
  });
});
