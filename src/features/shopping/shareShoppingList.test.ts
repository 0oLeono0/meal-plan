import { describe, expect, it, vi } from 'vitest';
import { copyShoppingText, formatShoppingText, shareShoppingText } from './shareShoppingList';

describe('shopping list sharing', () => {
  it('formats the live quantities and checked state in department order', () => {
    expect(formatShoppingText([
      { name: 'Хлеб', department: 'Хлеб', quantity: '1 шт.', purchased: true },
      { name: 'Морковь', department: 'Овощи и фрукты', quantity: '700 г', purchased: false },
      { name: 'Пакеты', department: 'Прочее', quantity: '2 шт.', purchased: false },
    ])).toBe('Список покупок MealPlan\n\nОвощи и фрукты\n☐ Морковь — 700 г\n\nХлеб\n☑ Хлеб — 1 шт.\n\nПрочее\n☐ Пакеты — 2 шт.');
  });

  it('shares the same text through native share when available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    await expect(shareShoppingText('список', { share, clipboard: { writeText } })).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Список покупок MealPlan', text: 'список' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies when share is absent or does not accept the payload', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const share = vi.fn();
    await expect(shareShoppingText('один', { clipboard: { writeText } })).resolves.toBe('copied');
    await expect(shareShoppingText('два', { share, canShare: () => false, clipboard: { writeText } })).resolves.toBe('copied');
    expect(writeText.mock.calls).toEqual([['один'], ['два']]);
    expect(share).not.toHaveBeenCalled();
  });

  it('distinguishes cancellation, share failure, and clipboard failure', async () => {
    const abort = { share: async () => { throw new DOMException('cancelled', 'AbortError'); } };
    const fail = { share: async () => { throw new DOMException('denied', 'NotAllowedError'); } };
    await expect(shareShoppingText('список', abort)).resolves.toBe('cancelled');
    await expect(shareShoppingText('список', fail)).resolves.toBe('unavailable');
    await expect(copyShoppingText('список', {})).resolves.toBe('unavailable');
    const clipboard = { writeText: async () => { throw new DOMException('denied', 'NotAllowedError'); } };
    await expect(copyShoppingText('список', { clipboard })).resolves.toBe('unavailable');
  });
});
