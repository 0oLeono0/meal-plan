import { expect, test } from '@playwright/test';
import { openSyntheticPlan } from './plan-fixtures';

test('downloads the PNG shown in the shopping preview', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openSyntheticPlan(page, {}, '/shopping');
  await page.getByRole('button', { name: 'Экспорт PDF и PNG', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт списка' });
  const formats = dialog.getByRole('group', { name: 'Формат экспорта' });
  await formats.getByRole('button', { name: 'PNG', exact: true }).click();
  const widths = await formats.getByRole('button').evaluateAll(buttons =>
    buttons.map(button => button.getBoundingClientRect().width));
  expect(Math.abs(widths[0] - widths[1])).toBeLessThan(1);

  const image = dialog.getByRole('img', { name: 'Предпросмотр списка покупок в PNG' });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1080, 1920]);

  const link = dialog.getByRole('link', { name: 'Скачать PNG' });
  await expect(link).toHaveAttribute('href', (await image.getAttribute('src'))!);
  const downloading = page.waitForEvent('download');
  await link.click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^shopping-list_\d{4}-\d{2}-\d{2}\.png$/);
  expect(await download.failure()).toBeNull();
  if (info.project.name === 'chromium') await download.saveAs(info.outputPath('shopping-preview.png'));
  const signature = await image.evaluate(async (img: HTMLImageElement) => {
    const blob = await (await fetch(img.src)).arrayBuffer();
    return Array.from(new Uint8Array(blob, 0, 8));
  });
  expect(signature).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
});

test('PNG keeps the beginning of a long list and shares the prepared file', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: (data: ShareData) => data.files?.[0].type === 'image/png' });
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
      document.documentElement.dataset.sharedPng = data.files?.[0].name;
    } });
  });
  await openSyntheticPlan(page, {}, '/shopping');
  await page.getByRole('button', { name: 'Добавить товар', exact: true }).click();
  await page.getByLabel('Название', { exact: true }).fill('Тестовый товар');
  await page.getByLabel('Количество', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Сохранить товар', exact: true }).click();
  const total = await page.evaluate(() => {
    const key = 'mealplan:guest:shopping:v1';
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error('Shopping snapshot missing');
    const state = JSON.parse(raw);
    const manual = Array.from({ length: 60 }, (_, index) => ({
      ...state.manual[0],
      id: 'manual:' + index.toString(16).padStart(32, '0'),
      name: 'Позиция ' + String(index + 1).padStart(2, '0'),
    }));
    localStorage.setItem(key, JSON.stringify({ ...state, manual }));
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
    return manual.length;
  });
  await expect(page.getByRole('heading', { name: /^Позиция / })).toHaveCount(total);

  await page.getByRole('button', { name: 'Экспорт PDF и PNG', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт списка' });
  const allRows = await dialog.getByRole('listitem').count();
  await dialog.getByRole('button', { name: 'PNG', exact: true }).click();
  const remaining = dialog.getByText(/^И ещё \d+ товаров$/);
  await expect(remaining).toBeVisible();
  expect(Number((await remaining.innerText()).match(/\d+/)?.[0])).toBe(allRows - await dialog.getByRole('listitem').count());

  await dialog.getByRole('button', { name: 'Поделиться PNG' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-shared-png', /^shopping-list_.*\.png$/);
});
