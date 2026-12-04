import { expect, test } from '@playwright/test';

test('profile persists and fills a new wizard at mobile and desktop widths', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/saved');
  const sections = page.getByRole('navigation', { name: 'Сохранённое' });
  await expect(sections.getByRole('link')).toHaveCount(4);
  const widths = await sections.getByRole('link').evaluateAll(links => links.map(link => Math.round(link.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBe(1);
  await sections.getByRole('link', { name: 'Профиль', exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { name: 'Профиль' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сохранить профиль' })).toBeDisabled();
  await page.getByLabel('Количество человек').fill('11');
  const save = page.getByRole('button', { name: 'Сохранить профиль' });
  const primaryNavigation = page.getByRole('navigation', { name: 'Основные разделы' });
  await expect.poll(async () => {
    const { y, height } = (await save.boundingBox())!;
    return y >= 0 && y + height <= (await primaryNavigation.boundingBox())!.y;
  }).toBe(true);
  await save.click();
  await expect(page.getByText('Укажите от 1 до 10 человек')).toBeVisible();
  await expect(page.getByLabel('Количество человек')).toBeFocused();
  await page.getByLabel('Количество человек').fill('4');
  await page.getByLabel('Бюджет на меню, ₽').fill('4500');
  await page.getByLabel('Время приготовления').selectOption('15');
  await page.getByRole('checkbox', { name: 'Без рыбы' }).check();
  await page.getByRole('combobox', { name: 'Добавить исключение' }).fill('Рис');
  await page.getByRole('option', { name: 'Рис', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Профиль сохранён' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Количество человек')).toHaveValue('4');
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const group = page.getByRole('group', { name: 'Ограничения питания' });
    const checkbox = group.getByRole('checkbox', { name: 'Без рыбы' });
    const bounds = (await group.boundingBox())!;
    const control = (await checkbox.boundingBox())!;
    expect(control.x).toBeGreaterThanOrEqual(bounds.x);
    expect(control.x + control.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  }
  await page.goto('/plan/new');
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('4');
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.locator('#budget')).toHaveValue('4500');
  await expect(page.getByRole('radio', { name: 'до 15 мин' })).toBeChecked();
  // The wizard deliberately ignores a second activation during a short transition.
  await page.waitForTimeout(260);
  await page.getByRole('button', { name: 'Далее' }).click();
  await expect(page.getByRole('checkbox', { name: 'Без рыбы' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Удалить исключение Рис' })).toBeVisible();
});

test('saved drafts take precedence until profile preferences are applied explicitly', async ({ page }) => {
  await page.goto('/plan/new');
  await page.getByLabel('Число людей', { exact: true }).fill('3');
  await page.getByLabel('Число дней', { exact: true }).fill('5');
  await expect(page.getByText('Сохранено на этом устройстве')).toBeVisible();
  await page.goto('/profile');
  await page.getByLabel('Количество человек').fill('6');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect(page.getByText('Профиль сохранён')).toBeVisible();
  await page.goto('/plan/new');
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('3');
  await page.getByRole('button', { name: 'Загрузить настройки профиля' }).click();
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('3');
  await page.getByRole('button', { name: 'Загрузить настройки профиля' }).click();
  await page.getByRole('button', { name: 'Загрузить из профиля' }).click();
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('6');
  await expect(page.getByLabel('Число дней', { exact: true })).toHaveValue('5');
  await expect(page.getByText('Сохранено на этом устройстве')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('6');
  await expect(page.getByLabel('Число дней', { exact: true })).toHaveValue('5');
});

test('failed writes keep profile edits and show a retryable error', async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'mealplan:guest:profile:v1') throw new DOMException('Unavailable', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  });
  await page.goto('/profile');
  await page.getByLabel('Количество человек').fill('5');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await expect(page.getByRole('alert')).toContainText('Не удалось сохранить профиль');
  await expect(page.getByLabel('Количество человек')).toHaveValue('5');
  await expect(page.getByRole('button', { name: 'Сохранить профиль' })).toBeEnabled();
});

test('damaged profile is preserved until the user confirms replacement', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'mealplan:guest:profile:v1';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, '{');
  });
  await page.goto('/profile');
  await expect(page.getByRole('alert')).toContainText('Сохранённый профиль не читается');
  await page.getByLabel('Количество человек').fill('7');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await page.getByRole('button', { name: 'Отмена' }).click();
  expect(await page.evaluate(() => localStorage.getItem('mealplan:guest:profile:v1'))).toBe('{');
  await page.getByRole('button', { name: 'Сохранить профиль' }).click();
  await page.getByRole('button', { name: 'Заменить профиль', exact: true }).click();
  await expect(page.getByText('Профиль сохранён')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Количество человек')).toHaveValue('7');
});
