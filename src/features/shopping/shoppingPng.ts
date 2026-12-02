import { departmentIcon, type ShoppingPdfModel } from './shoppingPdf';

const width = 1080;
const height = 1920;
const left = 96;
const right = width - left;
const rowHeight = 48;
const headingHeight = 60;
const endOfRows = 1778;

function writeFitted(context: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number) {
  if (context.measureText(text).width <= maxWidth) {
    context.fillText(text, x, y);
    return;
  }
  const characters = Array.from(text);
  while (characters.length && context.measureText(characters.join('') + '…').width > maxWidth) {
    characters.pop();
  }
  context.fillText(characters.join('').trimEnd() + '…', x, y);
}

export async function createShoppingPng(model: ShoppingPdfModel) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');

  context.fillStyle = '#24543c';
  context.font = 'bold 32px system-ui, sans-serif';
  writeFitted(context, model.brand, left, 106, right - left);
  context.font = 'bold 72px system-ui, sans-serif';
  context.fillText(model.title, left, 197);
  context.font = '34px system-ui, sans-serif';
  context.fillText(model.date, left, 248);

  let y = 316;
  let shown = 0;
  const visibleRows: Array<{ name: string; quantity: string | null; checked: boolean }> = [];
  for (const { category, rows } of model.groups) {
    if (!rows.length) continue;
    const heading = category ? headingHeight : 0;
    const count = Math.min(rows.length, Math.floor((endOfRows - y - heading) / rowHeight));
    if (count < 1) break;

    if (category) {
      context.fillStyle = '#24543c';
      context.strokeStyle = '#24543c';
      context.lineWidth = 3;
      context.beginPath();
      for (const [index, [x, dy]] of departmentIcon[category].entries()) {
        const px = left + x * 5;
        const py = y + 10 + dy * 5;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.stroke();
      context.font = 'bold 31px system-ui, sans-serif';
      context.fillText(category, left + 52, y + 34);
      y += heading;
    }

    for (const row of rows.slice(0, count)) {
      context.strokeStyle = '#597965';
      context.lineWidth = 2;
      context.strokeRect(left, y + 5, 24, 24);
      if (row.checked) {
        context.beginPath();
        context.moveTo(left + 4, y + 17);
        context.lineTo(left + 10, y + 23);
        context.lineTo(left + 21, y + 10);
        context.stroke();
      }
      context.fillStyle = '#25352a';
      context.font = '28px system-ui, sans-serif';
      const quantity = row.quantity ?? '';
      const quantityWidth = context.measureText(quantity).width;
      context.fillText(quantity, right - quantityWidth, y + 28);
      writeFitted(context, row.name, left + 52, y + 28, right - left - 76 - quantityWidth);
      y += rowHeight;
      visibleRows.push({ name: row.name, quantity: row.quantity, checked: row.checked });
      shown += 1;
    }
    if (count < rows.length) break;
  }

  const remaining = model.groups.reduce((total, group) => total + group.rows.length, 0) - shown;
  if (remaining > 0) {
    context.fillStyle = '#24543c';
    context.font = 'bold 32px system-ui, sans-serif';
    context.fillText(`И ещё ${remaining} товаров`, left, 1810);
  }

  // Paint behind the rows so the paper ends immediately after the content.
  context.globalCompositeOperation = 'destination-over';
  const paperLeft = 56;
  const paperRight = width - paperLeft;
  const paperTop = 292;
  const radius = 28;
  const paperBottom = remaining > 0 ? 1840 : Math.max(y + 24, paperTop + radius * 2);
  context.beginPath();
  context.moveTo(paperLeft + radius, paperTop);
  context.arcTo(paperRight, paperTop, paperRight, paperBottom, radius);
  context.arcTo(paperRight, paperBottom, paperLeft, paperBottom, radius);
  context.arcTo(paperLeft, paperBottom, paperLeft, paperTop, radius);
  context.arcTo(paperLeft, paperTop, paperRight, paperTop, radius);
  context.closePath();
  context.fillStyle = '#fffdf8';
  context.fill();

  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#e1eee1');
  gradient.addColorStop(1, '#faf1dc');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('PNG encoding failed')), 'image/png');
  });
  return { file: new File([blob], model.filename.replace(/\.pdf$/, '.png'), { type: blob.type }), remaining, visibleRows };
}
