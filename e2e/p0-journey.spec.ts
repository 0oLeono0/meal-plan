import { expect, test } from '@playwright/test';
import { openSyntheticPlan } from './plan-fixtures';

test('menu purchase counter agrees with manual shopping additions and removals', async ({ page }) => {
  await openSyntheticPlan(page, {}, '/shopping');
  await page.getByRole('button', { name: 'Добавить товар' }).click();
  await page.getByLabel('Название', { exact: true }).fill('Пакеты');
  await page.getByLabel('Количество', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Сохранить товар' }).click();
  await expect(page.getByRole('region', { name: 'Оценка списка покупок' })).toContainText('2 товара');
  await page.getByRole('link', { name: 'К меню', exact: true }).click();
  const shortcut = page.getByRole('link', { name: /^Список покупок ·/ });
  await expect(shortcut).toHaveText('Список покупок · 2 товара');
  await shortcut.click();
  const remove = page.getByRole('button', { name: 'Удалить «Пакеты»', exact: true });
  const confirmation = page.getByRole('dialog', { name: 'Удалить товар из покупок?' });
  const storageKey = 'mealplan:guest:shopping:v1';
  const saved = await page.evaluate(key => localStorage.getItem(key), storageKey);
  await remove.click();
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByRole('button', { name: 'Оставить товар' })).toBeFocused();
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe(saved);
  await page.keyboard.press('Escape');
  await expect(remove).toBeFocused();
  await remove.click();
  await confirmation.getByRole('button', { name: 'Удалить товар', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Оценка списка покупок' })).toContainText('1 товар ·');
  await page.getByRole('link', { name: 'К меню', exact: true }).click();
  await expect(shortcut).toHaveText('Список покупок · 1 товар');
});

test('selected shopping and menu controls meet text contrast AA', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await openSyntheticPlan(page);
  const selected = page.locator('main :is([aria-pressed=true], [role=tab][aria-selected=true])');
  await expect(selected.first()).toBeVisible();
  async function contrasts() {
    return selected.evaluateAll(elements => elements.map(element => {
      function luminance(color: string) {
        const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(value => {
          const srgb = Number(value) / 255;
          return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
        });
        if (!channels || channels.length !== 3) throw new Error('Missing computed color');
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      }
      const style = getComputedStyle(element);
      const colors = [luminance(style.color), luminance(style.backgroundColor)];
      return (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);
    }));
  }
  for (const ratio of await contrasts()) expect(ratio).toBeGreaterThanOrEqual(4.5);
  await page.getByRole('link', { name: /^Список покупок ·/ }).click();
  await expect(page.getByRole('combobox', { name: 'Отдел магазина' })).toHaveValue('Все');
  for (const ratio of await contrasts()) expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test('real P0 journey from guest settings to an edited shopping PDF', async ({ page }, info) => {
  test.setTimeout(95_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/plan/new');
  await page.getByLabel('Число дней', { exact: true }).fill('2');
  for (let step = 2; step <= 4; step++) {
    await page.getByRole('button', { name: 'Далее', exact: true }).click();
    await expect(page.getByText(`Шаг ${step} из 4`)).toBeVisible();
    if (step === 2) await page.getByLabel('Бюджет на 2 дня', { exact: true }).fill('5000');
    if (step < 4) await page.waitForTimeout(270); // The Continue button has a 250 ms duplicate-click guard.
  }
  await page.getByRole('button', { name: 'Составить меню', exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/, { timeout: 35_000 });
  await page.getByRole('button', { name: 'Следующий вариант', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Вариант 2 из/ })).toBeVisible();
  await page.getByRole('button', { name: 'Вся неделя', exact: true }).click();
  const lunch = page.locator('article[data-slot="lunch"]').first();
  const original = await lunch.getByRole('link').innerText();
  await lunch.getByRole('button', { name: /^Действия для блюда/ }).click();
  await lunch.getByRole('button', { name: 'Заменить блюдо', exact: true }).click();
  const choice = page.getByRole('dialog', { name: 'Заменить блюдо' }).getByRole('button').filter({ hasText: 'Покупки за период' }).first();
  await choice.click();
  await expect(page.getByRole('status').filter({ hasText: 'Изменения сохранены' })).toBeVisible();
  await expect(lunch.getByRole('link')).not.toHaveText(original);
  await lunch.getByRole('link').click();
  const half = page.getByRole('group', { name: 'Порции для семьи' }).getByRole('button', { name: /^×0,5/ });
  await half.click();
  await expect(half).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'К меню', exact: true }).click();
  await page.getByRole('link', { name: /^Список покупок ·/ }).click();

  const candidate = page.locator('article:is([data-product-id="rice"],[data-product-id="carrot"],[data-product-id="potato"],[data-product-id="cabbage"])').first();
  await expect(candidate).toBeVisible();
  const id = (await candidate.getAttribute('data-product-id'))!;
  const pantryNames: Record<string, string> = { rice: 'Рис', carrot: 'Морковь', potato: 'Картофель', cabbage: 'Капуста белокочанная' };
  const product = pantryNames[id];
  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  await nav.getByRole('link', { name: 'Дома', exact: true }).click();
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill(product);
  await page.getByRole('option', { name: product, exact: true }).click();
  await page.getByRole('button', { name: 'Добавить выбранный продукт' }).click();
  await page.getByRole('button', { name: 'Указать количество: ' + product, exact: true }).click();
  await page.getByLabel('Количество', { exact: true }).fill('1');
  await page.getByLabel('Единица', { exact: true }).selectOption('g');
  await page.getByRole('button', { name: 'Сохранить количество' }).click();
  await expect(page.getByText('Запасы сохранены', { exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Покупки', exact: true }).click();
  await expect(page.locator('article[data-product-id=' + JSON.stringify(id) + ']')).toContainText('Из запасов 1 г');
  await page.getByRole('button', { name: 'Добавить товар' }).click();
  await page.getByLabel('Название', { exact: true }).fill('Пакеты для заморозки');
  await page.getByLabel('Количество', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Сохранить товар' }).click();
  await page.getByRole('checkbox', { name: 'Куплено «Пакеты для заморозки»' }).check();

  await page.getByRole('button', { name: 'Экспорт PDF' }).click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт списка' });
  await expect(dialog.getByRole('region', { name: 'Предпросмотр' })).toContainText('Пакеты для заморозки · 2 шт.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const ready = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Скачать PDF' }).click();
  const download = await ready;
  expect(await download.failure()).toBeNull();
  await download.saveAs(info.outputPath('p0-journey.pdf'));
});
