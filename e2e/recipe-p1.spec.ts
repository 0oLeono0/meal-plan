import { expect, test } from '@playwright/test';

test('cooking keeps the timer when switching steps and records completion', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/recipe/familiar-pollock-potato-carrot');
  await page.getByRole('link', { name: 'Начать готовить' }).click();
  await expect(page).toHaveURL(/\/cook$/);
  await expect(page.getByText('Шаг 1 из 4')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Основные разделы' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  await page.clock.install();
  await page.getByRole('button', { name: 'Запустить таймер' }).click();
  await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole('button', { name: 'Дальше', exact: true })).toBeInViewport({ ratio: 1 });
  const timer = page.getByRole('region', { name: 'Таймер шага 2' });
  if (info.project.name === 'chromium') await page.screenshot({ path: info.outputPath('cooking-360.png') });
  await timer.getByRole('button', { name: 'Пауза' }).click();
  await expect(timer.getByRole('button', { name: 'Запустить таймер' })).toBeVisible();
  await timer.getByRole('button', { name: 'Сбросить' }).click();
  await expect(timer.getByRole('timer')).toHaveText('3:00');
  await timer.getByRole('button', { name: 'Запустить таймер' }).click();
  await page.clock.fastForward(181_000);
  await expect(timer.getByRole('status')).toHaveText('Время вышло');
  await page.getByRole('button', { name: 'Закрыть готовку' }).click();
  await page.getByRole('button', { name: 'Продолжить готовить' }).click();
  await page.getByRole('button', { name: 'Дальше', exact: true }).click();
  await page.getByRole('button', { name: 'Готово!' }).click();
  await expect(page).toHaveURL(/\/recipe\/familiar-pollock-potato-carrot$/);
  expect(await page.evaluate(() => localStorage.getItem('mealplan:guest:cooked:v1'))).toContain('familiar-pollock-potato-carrot');
});

test('catalog opens a recipe for a guest and restores combined filters', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Рецепты', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Каталог рецептов' })).toBeVisible();
  const thumbnail = page.locator('.catalog-grid img').first();
  const bounds = await thumbnail.boundingBox();
  expect(bounds!.width / bounds!.height).toBeCloseTo(4 / 3, 1);
  await page.getByLabel('Поиск по названию').fill('Сырники');
  await page.getByLabel('Тип блюда').selectOption('breakfast');
  await page.getByRole('combobox', { name: 'Кухня', exact: true }).selectOption('russian');
  await page.getByLabel('Время приготовления').selectOption('30');
  await page.getByRole('link', { name: /Сырники/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /Сырники/ })).toBeVisible();
  await page.getByRole('link', { name: 'К каталогу' }).click();
  await expect(page.getByLabel('Поиск по названию')).toHaveValue('Сырники');
  await expect(page.getByLabel('Тип блюда')).toHaveValue('breakfast');
  await expect(page.getByRole('combobox', { name: 'Кухня', exact: true })).toHaveValue('russian');
  await expect(page.getByLabel('Время приготовления')).toHaveValue('30');
  await page.getByLabel('Поиск по названию').fill('нет такого блюда');
  await expect(page.getByText('Рецепты не найдены')).toBeVisible();
});

test('catalog fits the target widths', async ({ page }, info) => {
  await page.goto('/recipes?q=Сырники');
  await expect(page.getByRole('heading', { name: 'Каталог рецептов' })).toBeVisible();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (info.project.name === 'chromium' && (width === 360 || width === 1280)) {
      await page.screenshot({ path: info.outputPath('catalog-' + width + '.png') });
    }
  }
});
