import { test, expect } from '@playwright/test';
import { generateRealPlan, openSyntheticPlan } from './plan-fixtures';

for (const [width, height] of [[360, 640], [390, 844]]) test(`mobile menu and shopping show content at ${width} × ${height}`, async ({page}) => {
  test.setTimeout(45_000);
  await page.setViewportSize({width,height});
  await openSyntheticPlan(page, {days: 7});
  await page.evaluate(() => window.scrollTo(0, 0));
  const firstMeal = page.locator('.meal-card-link:visible .meal-card-name').first();
  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  const trip = page.locator('.menu-shopping');
  await expect(trip).toHaveCSS('position', height === 640 ? 'static' : 'fixed');
  await expect(firstMeal).toBeInViewport({ratio: 0.3});
  const mealBounds = (await firstMeal.boundingBox())!;
  expect(mealBounds.y + mealBounds.height).toBeLessThan((await (height === 640 ? nav : trip).boundingBox())!.y);
  if (height === 640) {
    const firstCard = page.locator('.meal-card:visible').first();
    const navTop = (await nav.boundingBox())!.y;
    for (const control of [firstCard.locator('.meal-card-meta p').first(), firstCard.getByRole('button', { name: 'Заменить блюдо', exact: true }), firstCard.getByRole('button', { name: 'Увеличить число порций' })]) {
      const bounds = (await control.boundingBox())!;
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(navTop);
    }
  }
  await expect(page.getByRole('region', {name:'Бюджет меню'})).not.toBeInViewport();
  await nav.getByRole('link', {name: 'Покупки'}).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  const firstProduct = page.locator('.shopping-row h3').first();
  await expect(firstProduct).toBeInViewport();
  const productBounds = (await firstProduct.boundingBox())!;
  expect(productBounds.y + productBounds.height).toBeLessThan((await nav.boundingBox())!.y);
  await expect(page.getByRole('region', {name:'Оценка списка покупок'})).toBeInViewport();
  await expect(page.getByRole('button', {name:'Скачать список'})).toBeInViewport();
  const filter = page.getByRole('combobox', {name:'Отдел магазина'});
  await filter.selectOption('Овощи и фрукты');
  await expect(page.getByRole('region', {name:'Овощи и фрукты', exact:true})).toBeVisible();
});

test('a short desktop menu keeps its first meal details next to the photo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openSyntheticPlan(page);
  const firstMeal = page.locator('.meal-card-link').first();
  const photo = (await firstMeal.locator('figure').boundingBox())!;
  const description = (await firstMeal.locator('.meal-card-content').boundingBox())!;
  expect(description.x).toBeGreaterThanOrEqual(photo.x + photo.width);
  await expect(firstMeal.locator('.meal-card-name')).toBeInViewport();
});

test('a generated week keeps the first meal actions above mobile navigation', async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12));
  await page.addInitScript(() => Object.defineProperty(Crypto.prototype, 'randomUUID', { configurable: true, value: () => 'mealplan-mobile-week' }));
  await generateRealPlan(page);
  await expect(page.getByRole('region', { name: 'Варианты меню' }).getByRole('button', { name: /^Вариант [123] / })).toHaveCount(3);
  await page.evaluate(() => window.scrollTo(0, 0));

  const nav = page.getByRole('navigation', { name: 'Основные разделы' });
  const firstMeal = page.locator('.meal-card:visible').first();
  const navTop = (await nav.boundingBox())!.y;
  for (const control of [firstMeal.getByRole('button', { name: 'Увеличить число порций' }), firstMeal.getByRole('button', { name: 'Заменить блюдо', exact: true })]) {
    const bounds = (await control.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(navTop);
  }
});
