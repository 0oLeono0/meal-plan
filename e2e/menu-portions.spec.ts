import { expect, test } from '@playwright/test';
import { generateRealPlan, openSyntheticPlan } from './plan-fixtures';

const activeKey = 'mealplan:guest:active-plan:v1';

test('menu rejects a portion increase that exceeds the shopping budget', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openSyntheticPlan(page, { pricePerKg: '9000' });
  const dinner = page.locator('article[data-slot="dinner"]');
  const before = await page.evaluate(key => localStorage.getItem(key), activeKey);
  await dinner.getByRole('button', { name: /Увеличить число порций/ }).click();
  const alert = dinner.getByRole('alert');
  await expect(alert).toContainText('Эти порции превышают бюджет покупок. Выберите меньше порций');
  await expect(alert).toBeInViewport();
  await expect(dinner).toContainText('Порций для семьи: 2');
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBe(before);
});

test('menu portion stepper recalculates the meal, family nutrition, budget and shopping', async ({ page }) => {
  await openSyntheticPlan(page);
  const breakfast = page.locator('article[data-slot="breakfast"]');
  const decrease = breakfast.getByRole('button', { name: /Уменьшить число порций/ });
  const increase = breakfast.getByRole('button', { name: /Увеличить число порций/ });
  await decrease.click();
  await expect(page.getByText('Изменения сохранены', { exact: true })).toBeVisible();
  await expect(breakfast.getByText('Порций для семьи: 1', { exact: true })).toBeVisible();
  await expect(decrease).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Бюджет меню' }).locator('dd')).toHaveText(['43,75 ₽', '20,00 ₽', '23,75 ₽']);
  await expect(page.getByRole('heading', { name: 'Среднее на человека в день' }).locator('..')).toContainText('875 ккал');
  await expect(page.locator('article[data-slot="lunch"]')).toContainText('Порций для семьи: 2');
  await increase.click();
  await expect(breakfast).toContainText('Порций для семьи: 2');
  await increase.click();
  await expect(increase).toBeDisabled();
  await expect(breakfast).toContainText('Порций для семьи: 4');
  await breakfast.getByRole('link').click();
  await expect(page.getByText('Порций для семьи: 4', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Покупки', exact: true }).click();
  await expect(page.locator('[data-product-id]')).toContainText('Купить 425 г');
});

test('menu restores the saved portions after a write failure and retries', async ({ page }) => {
  await openSyntheticPlan(page);
  const before = await page.evaluate(key => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (target, value) {
      if (this === localStorage && target === key) {
        Storage.prototype.setItem = original;
        throw new DOMException('Test quota', 'QuotaExceededError');
      }
      return original.call(this, target, value);
    };
    return localStorage.getItem(key);
  }, activeKey);
  const breakfast = page.locator('article[data-slot="breakfast"]');
  await breakfast.getByRole('button', { name: /Увеличить число порций/ }).click();
  await expect(breakfast.getByRole('alert')).toContainText('Не удалось сохранить изменения. Восстановлено прежнее меню');
  await expect(breakfast).toContainText('Порций для семьи: 2');
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBe(before);
  await breakfast.getByRole('button', { name: 'Повторить сохранение' }).click();
  await expect(page.getByText('Изменения сохранены', { exact: true })).toBeVisible();
  await expect(breakfast).toContainText('Порций для семьи: 4');
});

test('menu portions fit in the weekly calendar at the target widths', async ({ page }) => {
  await openSyntheticPlan(page, { days: 7 });
  const breakfast = page.locator('article[data-slot="breakfast"]:visible').first();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 360 ? 640 : 844 });
    const buttons = breakfast.getByRole('group', { name: /Порции для семьи/ }).getByRole('button');
    await expect(buttons).toHaveCount(2);
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('a keyboard edit on a real menu survives reloading and retains focus', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 360, height: 640 });
  await generateRealPlan(page, 1);
  const breakfast = page.locator('article[data-slot="breakfast"]:visible').first();
  const decrease = breakfast.getByRole('button', { name: /Уменьшить число порций/ });
  await breakfast.getByRole('link').focus();
  await page.keyboard.press('Tab');
  await expect(decrease).toBeFocused();
  await decrease.press('Enter');
  await expect(page.getByText('Изменения сохранены', { exact: true })).toBeVisible();
  await expect(decrease).toBeFocused();
  await expect(breakfast).toContainText('Порций для семьи: 1');
  await page.reload();
  await expect(breakfast).toContainText('Порций для семьи: 1');
  await breakfast.getByRole('link').click();
  await expect(page.getByRole('button', { name: /^×0,5/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#recipe-portions')).toBeInViewport({ ratio: 1 });
});
