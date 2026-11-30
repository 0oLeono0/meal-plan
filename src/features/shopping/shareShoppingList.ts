import { shoppingDepartments } from '../../domain/shoppingList';
import type { ShoppingDepartment } from '../../domain/shoppingList';

const title = 'Список покупок MealPlan';
type SharingPort = Partial<Pick<Navigator, 'share' | 'canShare'>> & { clipboard?: Pick<Clipboard, 'writeText'> };
type ShareResult = 'shared' | 'copied' | 'cancelled' | 'unavailable';

export function formatShoppingText(rows: readonly { name: string; department: ShoppingDepartment; quantity: string; purchased: boolean }[]): string {
  const sections = shoppingDepartments.flatMap(department => {
    const group = rows.filter(row => row.department === department);
    if (!group.length) return [];
    return [[department, ...group.map(row => `${row.purchased ? '☑' : '☐'} ${row.name} — ${row.quantity}`)].join('\n')];
  });
  return [title, ...sections].join('\n\n');
}

export async function copyShoppingText(text: string, port: SharingPort): Promise<'copied' | 'unavailable'> {
  try {
    if (!port.clipboard) return 'unavailable';
    await port.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'unavailable';
  }
}

export async function shareShoppingText(text: string, port: SharingPort): Promise<ShareResult> {
  const data = { title, text };
  try {
    if (!port.share || (port.canShare && !port.canShare(data))) return copyShoppingText(text, port);
    await port.share(data);
    return 'shared';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}
