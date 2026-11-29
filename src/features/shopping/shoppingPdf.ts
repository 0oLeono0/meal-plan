import { formatCurrency, formatDateOnly, formatQuantity } from '../../domain/presentation';
import type { selectShoppingList, ShoppingDepartment } from '../../domain/shoppingList';

type ShoppingList = ReturnType<typeof selectShoppingList>;

export interface PdfOptions {
  grouped: boolean;
  prices: boolean;
  quantities: boolean;
  blankChecks: boolean;
}

export const defaultPdfOptions: PdfOptions = { grouped: true, prices: true, quantities: true, blankChecks: false };

export function shoppingPdfModel(list: ShoppingList, options: PdfOptions, brand: string, now = new Date()) {
  const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const groups = options.grouped ? list.groups : [{ category: null, rows: list.groups.flatMap(group => group.rows) }];
  return {
    filename: `shopping-list_${date}.pdf`,
    brand,
    title: 'Список покупок',
    date: formatDateOnly(date),
    total: options.prices ? `Оценка списка ≈ ${formatCurrency(list.totalKopecks)}` : null,
    partial: options.prices && list.hasUnknownPrices,
    groups: groups.map(group => ({
      category: group.category,
      rows: group.rows.map(row => ({
        id: row.id,
        name: row.name,
        checked: row.purchased && !options.blankChecks,
        quantity: options.quantities ? formatQuantity(row.quantity) : null,
        price: options.prices ? row.costKopecks === null ? 'Без оценки' : `≈ ${formatCurrency(row.costKopecks)}` : null,
      })),
    })),
  };
}

export type ShoppingPdfModel = ReturnType<typeof shoppingPdfModel>;

export const departmentIcon: Record<ShoppingDepartment, readonly (readonly [number, number])[]> = {
  'Овощи и фрукты': [[0, 3], [1, 1], [4, 0], [3, 3], [1, 4], [0, 3], [3, 1]],
  'Мясо и рыба': [[5, 1], [5, 4], [3.5, 2.5], [2, 1], [0, 2.5], [2, 4], [3.5, 2.5], [5, 1]],
  'Молочное': [[1, 0], [3, 0], [3, 1], [4, 2], [4, 5], [0, 5], [0, 2], [1, 1], [1, 0]],
  'Бакалея': [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0], [0, 1.5], [4, 1.5]],
  'Хлеб': [[0.5, 4], [0.5, 2], [0, 1], [1, 0], [3.5, 0], [4.5, 1], [4, 2], [4, 4], [0.5, 4]],
  'Прочее': [[0, 1.5], [5, 1.5], [5, 4.5], [0, 4.5], [0, 1.5], [1.5, 1.5], [1.5, 0], [3.5, 0], [3.5, 1.5]],
};

export async function createShoppingPdf(model: ShoppingPdfModel): Promise<Blob> {
  const [{ jsPDF }, response] = await Promise.all([
    import('jspdf'),
    fetch(`${import.meta.env.BASE_URL}fonts/NotoSans-Regular.ttf`),
  ]);
  if (!response.ok) throw new Error('PDF_FONT_UNAVAILABLE');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let font = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    font += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('NotoSans-Regular.ttf', btoa(font));
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  doc.setFont('NotoSans');
  doc.setProperties({ title: model.title, creator: model.brand });

  const margin = 16, line = 5, bottom = 279;
  let y = margin;

  function text(value: string, x: number, size = 10, width = 178) {
    doc.setFontSize(size);
    const lines: string[] = doc.splitTextToSize(value, width);
    doc.text(lines, x, y, { lineHeightFactor: line / (size * 25.4 / 72) });
    y += lines.length * line;
  }
  function newPage() {
    doc.addPage('a4', 'portrait');
    y = margin;
    text(model.title, margin, 12);
    y += 5;
  }
  function category(name: ShoppingDepartment) {
    const points = departmentIcon[name];
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i - 1], [x2, y2] = points[i];
      doc.line(margin + x1, y - 3.5 + y1, margin + x2, y - 3.5 + y2);
    }
    text(name, margin + 9, 11, 169);
    y += 2;
  }
  doc.setDrawColor(40, 86, 60);
  doc.setTextColor(26, 38, 31);
  text(model.brand, margin, 13);
  y += 5;
  text(model.title, margin, 20);
  y += 4;
  text(model.date, margin);
  if (model.total) text(model.total, margin);
  if (model.partial) text('Сумма неполная: у некоторых товаров нет оценки.', margin);
  y += 7;

  for (const group of model.groups) {
    let headingNeeded = group.category !== null;
    for (const row of group.rows) {
      doc.setFontSize(10);
      const lines: string[] = doc.splitTextToSize([row.name, row.quantity, row.price].filter(value => value !== null).join(' · '), 169);
      const height = lines.length * line + 3;
      if (y + height + (headingNeeded ? 7 : 0) > bottom) {
        newPage();
        headingNeeded = group.category !== null;
      }
      if (headingNeeded && group.category) category(group.category);
      headingNeeded = false;
      doc.rect(margin, y - 3.3, 3.6, 3.6);
      if (row.checked) {
        doc.line(margin + 0.7, y - 1.4, margin + 1.6, y - 0.6);
        doc.line(margin + 1.6, y - 0.6, margin + 3, y - 2.8);
      }
      doc.setFontSize(10);
      doc.text(lines, margin + 9, y, { lineHeightFactor: line / (10 * 25.4 / 72) });
      y += height;
    }
    y += 3;
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(9);
    doc.text(`${page} / ${pages}`, 194, 287, { align: 'right' });
  }
  return doc.output('blob');
}
