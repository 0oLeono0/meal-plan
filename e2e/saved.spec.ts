import { generateRealPlan } from './plan-fixtures';
import { expect, test } from '@playwright/test';
import type { SettingsDraft } from '../src/domain/settings';

test('guest favorites survive reload and can be removed from a recipe', async ({ page }) => {
  await page.goto('/recipe/familiar-syrniki');
  const favorite = page.getByRole('button', { name: 'Избранное', exact: true });
  await expect(favorite).toHaveAttribute('aria-pressed', 'false');
  await favorite.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Моё', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Избранные рецепты' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /Сырники/ }).click();
  await page.getByRole('link', { name: 'К избранному' }).click();
  await page.getByRole('main').getByRole('link', { name: /Сырники/ }).click();
  await favorite.click();
  await page.getByRole('link', { name: 'К избранному' }).click();
  await expect(page.getByText('В избранном пока нет рецептов')).toBeVisible();
});

test('saved views fit mobile and desktop and read existing cooking marks', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mealplan:guest:cooked:v1',
    JSON.stringify([{ recipeId: 'familiar-syrniki', completedAt: '2026-12-02T10:00:00.000Z' }])));
  await page.goto('/saved?view=history');
  await expect(page.getByRole('heading', { name: 'История меню' })).toBeVisible();
  await expect(page.getByText('Приготовлено блюд: 1')).toBeVisible();
  await expect(page.getByText('История меню пока пуста')).toBeVisible();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('favorite weeks survive history deletion and can restore settings or be removed', async ({ page }) => {
  const entry = {
    id: 'favorite-week-example', start: '2026-12-03', end: '2026-12-04',
    purchaseKopecks: '50000', calories: '1535',
    meals: [{ id: 'meal-1', recipeId: 'familiar-syrniki', date: '2026-12-03', slot: 'breakfast', name: 'Сырники' }],
    settings: {
      step: 4, people: '2', days: '2', goal: 'maintain', budget: '3000',
      cookingTime: '30', variety: 'medium', restrictions: [], exclusionIds: [], home: [],
      manualNutrition: { calories: '', protein: '', fat: '', carbohydrates: '' },
      targetSource: { kind: 'manual' },
    } satisfies SettingsDraft,
  };
  await page.goto('/saved?view=weeks');
  await expect(page.getByText('Избранных недель пока нет.')).toBeVisible();
  await page.evaluate(entry => localStorage.setItem('mealplan:guest:menu-history:v1', JSON.stringify([entry])), entry);
  await page.getByRole('link', { name: 'Открыть историю' }).click();
  const favorite = page.getByRole('button', { name: 'Избранная неделя' });
  await expect(favorite).toHaveAttribute('aria-pressed', 'false');
  await favorite.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Удалить из истории' }).click();
  await page.getByRole('button', { name: 'Удалить меню', exact: true }).click();
  await expect(page.getByText('История меню пока пуста')).toBeVisible();
  await page.getByRole('link', { name: 'Недели', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Избранные недели' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '3–4 декабря 2026 г.' })).toBeVisible();
  await expect(page.getByRole('article')).toContainText('Сырники');
  await expect(page.getByRole('article')).toContainText('1535 ккал');
  await page.setViewportSize({ width: 360, height: 640 });
  const sections = page.getByRole('navigation', { name: 'Сохранённое' });
  await expect(sections.getByRole('link', { name: 'Недели' })).toHaveAttribute('aria-current', 'page');
  const tabs = await sections.getByRole('link').evaluateAll(links => links.map(link => {
    const rect = link.getBoundingClientRect();
    return { top: rect.top, height: rect.height };
  }));
  expect(new Set(tabs.map(tab => tab.top)).size).toBe(2);
  expect(tabs.every(tab => tab.height >= 44)).toBe(true);
  const repeat = page.getByRole('button', { name: 'Повторить настройки' });
  const repeatBox = await repeat.boundingBox();
  const navigationBox = await page.getByRole('navigation', { name: 'Основные разделы' }).boundingBox();
  expect(repeatBox!.y + repeatBox!.height).toBeLessThan(navigationBox!.y);
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('button', { name: 'Повторить настройки' }).click();
  await page.getByRole('button', { name: 'Открыть мастер' }).click();
  await expect(page.getByLabel('Число дней', { exact: true })).toHaveValue('2');
  await page.goto('/saved?view=weeks');
  await page.getByRole('button', { name: 'Убрать из избранного' }).click();
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Убрать из избранного' }).click();
  await page.getByRole('button', { name: 'Убрать неделю', exact: true }).click();
  await expect(page.getByText('Избранных недель пока нет.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Избранных недель пока нет.')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('mealplan:guest:favorite-weeks:v1', '{}'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Не удалось прочитать избранные недели.');
  await page.evaluate(() => localStorage.removeItem('mealplan:guest:favorite-weeks:v1'));
  await page.getByRole('button', { name: 'Повторить загрузку недель' }).click();
  await expect(page.getByText('Избранных недель пока нет.')).toBeVisible();
});

test('previous menu survives replacement, restores settings and can be deleted', async ({ page }) => {
  test.setTimeout(95_000);
  await generateRealPlan(page, 1);
  await page.getByRole('link', { name: 'Новое меню' }).click();
  await page.getByLabel('Число дней', { exact: true }).fill('2');
  for (let step = 2; step <= 4; step++) {
    await page.getByRole('button', { name: 'Далее', exact: true }).click();
    await expect(page.getByText('Шаг ' + step + ' из 4')).toBeVisible();
    if (step === 2) await page.getByLabel('Бюджет на 2 дня').fill('5000');
    if (step < 4) await page.waitForTimeout(270);
  }
  await page.getByRole('button', { name: 'Составить меню', exact: true }).click();
  await page.getByRole('dialog', { name: 'Составить меню с новыми настройками?' })
    .getByRole('button', { name: /^Составить/ }).click();
  await expect(page.getByRole('heading', { name: 'Меню на 2 дня', exact: true })).toBeVisible({ timeout: 35_000 });
  await page.goto('/saved?view=history');
  const current = page.getByRole('article').filter({ hasText: 'Текущее меню' });
  const archived = page.getByRole('article').filter({ hasNotText: 'Текущее меню' });
  await expect(current).toHaveCount(1);
  await expect(archived).toHaveCount(1);
  const favoriteCurrent = current.getByRole('button', { name: 'Избранная неделя' });
  await favoriteCurrent.click();
  await expect(favoriteCurrent).toHaveAttribute('aria-pressed', 'true');
  await archived.getByText('Блюда меню').click();
  await expect(archived.getByRole('listitem')).toHaveCount(4);
  await archived.getByRole('button', { name: 'Повторить настройки' }).click();
  await page.getByRole('button', { name: 'Открыть мастер' }).click();
  await expect(page.getByLabel('Число дней', { exact: true })).toHaveValue('1');
  await page.goto('/saved?view=history');
  await archived.getByRole('button', { name: 'Удалить из истории' }).click();
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(archived).toHaveCount(1);
  await archived.getByRole('button', { name: 'Удалить из истории' }).click();
  await page.getByRole('button', { name: 'Удалить меню', exact: true }).click();
  await expect(archived).toHaveCount(0);
  await page.reload();
  await expect(current).toHaveCount(1);
  await expect(archived).toHaveCount(0);
});

test('direct recipes lead to the catalog and mobile navigation labels stay on one line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/recipe/familiar-syrniki');
  await expect(page.getByRole('heading', { level: 1, name: /Сырники/ })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  await expect(nav.getByRole('link', { name: 'Рецепты', exact: true })).toHaveClass(/nav-current-section/);
  const wrapped = () => nav.locator('a > span, button > span').evaluateAll(labels => labels.filter(label => {
    const range = document.createRange();
    range.selectNodeContents(label);
    return range.getClientRects().length > 1;
  }).map(label => label.textContent));
  expect(await wrapped()).toEqual([]);
  await page.getByRole('link', { name: 'К каталогу' }).click();
  await expect(page).toHaveURL('/recipes');
  await page.setViewportSize({ width: 390, height: 844 });
  await nav.getByRole('link', { name: 'Покупки' }).click();
  await expect(page).toHaveURL('/shopping');
  expect(await wrapped()).toEqual([]);
});

test('favorite card keeps the name and cooking time next to its photo on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(() => localStorage.setItem('mealplan:guest:favorites:v1', '["familiar-syrniki"]'));
  await page.goto('/saved');
  const recipe = page.getByRole('main').getByRole('link', { name: /Сырники/ });
  await expect(recipe).toBeVisible();
  const photo = await recipe.locator('figure').boundingBox();
  const duration = await recipe.getByText(/^\d+ мин$/).boundingBox();
  expect(duration!.x).toBeGreaterThan(photo!.x + photo!.width);
});

test('nutrition history shows current and archived nutrition and preserves legacy averages', async ({ page }) => {
  test.setTimeout(95_000);
  await generateRealPlan(page, 1);
  await page.goto('/saved?view=history');
  await page.getByRole('link', { name: 'История питания', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'История питания' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Калории по дням' }).getByRole('listitem')).toHaveCount(1);
  await page.getByLabel('Показатель').selectOption('protein');
  await expect(page.getByRole('list', { name: 'Белки по дням' })).toContainText(/\d.*г/);
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('link', { name: 'Меню', exact: true }).click();
  await page.getByRole('link', { name: 'Новое меню' }).click();
  await page.getByLabel('Число дней', { exact: true }).fill('2');
  for (let step = 2; step <= 4; step++) {
    await page.getByRole('button', { name: 'Далее', exact: true }).click();
    await expect(page.getByText('Шаг ' + step + ' из 4')).toBeVisible();
    if (step === 2) await page.getByLabel('Бюджет на 2 дня').fill('5000');
    if (step < 4) await page.waitForTimeout(270);
  }
  await page.getByRole('button', { name: 'Составить меню', exact: true }).click();
  await page.getByRole('dialog', { name: 'Составить меню с новыми настройками?' })
    .getByRole('button', { name: /^Составить/ }).click();
  await expect(page.getByRole('heading', { name: 'Меню на 2 дня', exact: true })).toBeVisible({ timeout: 35_000 });
  await page.goto('/saved?view=nutrition');
  const menu = page.getByLabel('Меню', { exact: true });
  const archived = await menu.locator('option').nth(1).getAttribute('value');
  expect(archived).toBeTruthy();
  const calories = page.getByRole('list', { name: 'Калории по дням' }).getByRole('listitem');
  await expect(calories).toHaveCount(2);
  await menu.selectOption(archived!);
  await expect(calories).toHaveCount(1);

  await page.evaluate(() => {
    const key = 'mealplan:guest:menu-history:v1';
    const entries = JSON.parse(localStorage.getItem(key) ?? '[]');
    delete entries[0].nutritionDays;
    localStorage.setItem(key, JSON.stringify(entries));
  });
  await page.reload();
  await menu.selectOption(archived!);
  await expect(page.getByText('В этой записи сохранилось только среднее за период.')).toBeVisible();
  await expect(page.getByText(/В среднем на человека в день: .* ккал/)).toBeVisible();
  await expect(calories).toHaveCount(0);
});

test('nutrition history provides an empty state and recovers after an archive read error', async ({ page }) => {
  await page.goto('/saved?view=nutrition');
  await expect(page.getByText('История питания пока пуста')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('mealplan:guest:menu-history:v1', '{}'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Не удалось прочитать историю меню.');
  await page.evaluate(() => localStorage.removeItem('mealplan:guest:menu-history:v1'));
  await page.getByRole('button', { name: 'Повторить загрузку истории' }).click();
  await expect(page.getByText('История питания пока пуста')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('mealplan:guest:active-plan:v1', '{}'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Не удалось прочитать текущее меню.');
  await page.evaluate(() => localStorage.removeItem('mealplan:guest:active-plan:v1'));
  await page.getByRole('button', { name: 'Повторить загрузку меню' }).click();
  await expect(page.getByText('История питания пока пуста')).toBeVisible();
});

test('nutrition chart labels saved targets and distinguishes them from daily plan values', async ({ page, browserName }, testInfo) => {
  const settings: SettingsDraft = {
    step: 4, people: '2', days: '2', goal: 'maintain', budget: '3000',
    cookingTime: '30', variety: 'medium', restrictions: [], exclusionIds: [], home: [],
    manualNutrition: { calories: '1800', protein: '80', fat: '60', carbohydrates: '220' },
    targetSource: { kind: 'manual' },
  };
  const entry = {
    id: 'target-example', start: '2026-12-03', end: '2026-12-04',
    purchaseKopecks: '50000', calories: '1535', meals: [],
    settings,
    nutritionDays: [
      { date: '2026-12-03', calories: 1450, protein: 75.4, fat: 45, carbohydrates: 170 },
      { date: '2026-12-04', calories: 1620, protein: 87, fat: 61, carbohydrates: 199 },
    ],
  };
  await page.addInitScript(entry => localStorage.setItem('mealplan:guest:menu-history:v1', JSON.stringify([entry])), entry);
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/saved?view=nutrition');
  await expect(page.getByRole('list', { name: 'Калории по дням' }).getByRole('listitem')).toHaveCount(2);
  const metric = page.getByLabel('Показатель');
  await metric.focus();
  await expect(metric).toBeFocused();
  await metric.selectOption('protein');
  await expect(page.getByText('Норма из настроек меню · 80 г')).toBeVisible();
  const bars = page.getByRole('list', { name: 'Белки по дням' });
  await expect(bars.getByText('75,4 г')).toBeVisible();
  await expect(bars.getByText('87 г')).toBeVisible();
  if (browserName === 'chromium') await page.screenshot({ path: testInfo.outputPath('nutrition-360.png') });
});
