import { expect, test } from '@playwright/test';
import { openSyntheticPlan } from './plan-fixtures';

test('shopping PDF downloads the live list in A4 with selected options', async ({ page }, info) => {
  await openSyntheticPlan(page, { many: true }, '/shopping');
  await page.getByRole('button', { name: 'Добавить товар', exact: true }).click();
  await page.getByLabel('Название', { exact: true }).fill('Пакеты для заморозки');
  await page.getByLabel('Количество', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Сохранить товар', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Куплено «Пакеты для заморозки»' }).check();

  const open = page.getByRole('button', { name: 'Экспорт PDF и PNG', exact: true });
  await expect(open).toBeVisible({ timeout: 2500 });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт списка' });
  const preview = dialog.getByRole('region', { name: 'Предпросмотр' });
  await expect(preview).toContainText('Пакеты для заморозки');
  await expect(preview).toContainText('2 шт.');
  await dialog.getByRole('checkbox', { name: 'Показывать цены' }).uncheck();
  await expect(preview).not.toContainText('Без оценки');
  await dialog.getByRole('checkbox', { name: 'Пустые чекбоксы для печати' }).check();

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Скачать PDF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^shopping-list_\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(await download.failure()).toBeNull();
  await download.saveAs(info.outputPath('shopping-list.pdf'));
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

test('shopping PDF retries the font and keeps a long list on multiple pages', async ({ page }, info) => {
  await openSyntheticPlan(page, {}, '/shopping');
  await page.getByRole('button', { name: 'Добавить товар', exact: true }).click();
  await page.getByLabel('Название', { exact: true }).fill('Тестовая позиция');
  await page.getByLabel('Количество', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Сохранить товар', exact: true }).click();
  await page.evaluate(() => {
    const key = 'mealplan:guest:shopping:v1';
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error('Shopping snapshot missing');
    const state = JSON.parse(raw);
    const fixture = state.manual[0];
    const manual = Array.from({ length: 70 }, (_, index) => ({
      ...fixture,
      id: 'manual:' + index.toString(16).padStart(32, '0'),
      name: 'Позиция ' + String(index + 1).padStart(2, '0') + ' — ' + 'длинное название товара '.repeat(3).trim() + ' КОНЕЦ',
    }));
    localStorage.setItem(key, JSON.stringify({ ...state, manual }));
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
  });
  await expect(page.getByRole('heading', { name: /^Позиция / })).toHaveCount(70);
  await page.route('**/fonts/NotoSans-Regular.ttf', route => route.abort());
  await page.getByRole('button', { name: 'Экспорт PDF и PNG', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт списка' });
  await dialog.getByRole('checkbox', { name: 'Группировать по отделам' }).uncheck();
  await dialog.getByRole('checkbox', { name: 'Показывать количество' }).uncheck();
  await dialog.getByRole('button', { name: 'Скачать PDF' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Не удалось создать файл');
  await page.unroute('**/fonts/NotoSans-Regular.ttf');
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Повторить', exact: true }).click();
  const download = await downloading;
  expect(await download.failure()).toBeNull();
  await download.saveAs(info.outputPath('shopping-list-long.pdf'));
});

test('shopping PDF opens from menu actions and restores shopping focus', async ({ page }) => {
  await openSyntheticPlan(page);
  await page.getByText('Действия с меню', { exact: true }).click();
  await page.getByRole('link', { name: 'Экспорт PDF', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Экспорт списка' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Закрыть', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/shopping$/);
  await expect(page.getByRole('button', { name: 'Экспорт PDF' })).toBeFocused();
});
