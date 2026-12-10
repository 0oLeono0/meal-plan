import { expect, test } from '@playwright/test';

test('shows missing quantities, updates confirmed stock and returns from a recipe', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('mealplan:guest:pantry:v1')) return;
    localStorage.setItem('mealplan:guest:pantry:v1', JSON.stringify({
      schemaVersion: 1, token: 'a'.repeat(32),
      rows: [
        { productId: 'carrot', quantity: '0.05', unit: 'kg', expiresSoon: false },
        { productId: 'potato', quantity: '0.4', unit: 'kg', expiresSoon: false },
      ],
    }));
  });
  await page.goto('/pantry');
  const section = page.getByRole('region', { name: 'Можно приготовить' });
  const name = 'Минтай с картофелем и морковью';
  const recipe = section.getByRole('article', { name });
  const more = section.getByText('Другие рецепты', { exact: false });
  if (!await recipe.isVisible()) await more.click();
  await expect(recipe).toContainText('17%');
  await expect(recipe).toContainText(/Морковь.*150\s*г/);

  await page.getByRole('button', { name: 'Изменить количество: Морковь' }).click();
  await page.getByRole('textbox', { name: 'Количество', exact: true }).fill('0.2');
  await page.getByRole('button', { name: 'Сохранить количество' }).click();
  await expect(recipe).toContainText('33%');
  await expect(recipe).not.toContainText('Морковь');

  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await recipe.getByRole('link', { name }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await recipe.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.getByRole('link', { name: 'К запасам' }).click();
  await expect(page).toHaveURL(/\/pantry$/);
  await expect(section).toBeVisible();
});

test('explains how to get suggestions when the fridge is empty', async ({ page }) => {
  await page.goto('/pantry');
  await expect(page.getByRole('region', { name: 'Можно приготовить' }))
    .toContainText('Добавьте продукты и укажите их количество');
});

test('keeps recommendations usable when a valid stock quantity exceeds the calculation precision', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mealplan:guest:pantry:v1', JSON.stringify({
      schemaVersion: 1, token: 'a'.repeat(32),
      rows: [
        { productId: 'carrot', quantity: `0.${'0'.repeat(253)}1`, unit: 'g', expiresSoon: false },
        { productId: 'potato', quantity: '400', unit: 'g', expiresSoon: false },
      ],
    }));
  });
  await page.goto('/pantry');
  const section = page.getByRole('region', { name: 'Можно приготовить' });
  await expect(section.getByRole('status')).toContainText('Для части рецептов не удалось рассчитать совпадение');
  await expect(section.getByRole('article').first()).toBeVisible();
});
