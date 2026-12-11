import { expect, test, type Page } from '@playwright/test';
import savedPlan from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };
import { openSyntheticPlan } from './plan-fixtures';

const activeKey = 'mealplan:guest:active-plan:v1';
const reminderKey = 'mealplan:guest:nutrition-reminder:v1';
const week = 7 * 24 * 60 * 60 * 1000;

async function openMenu(page: Page) {
  await page.addInitScript(({ activeKey, savedPlan }) => {
    if (!localStorage.getItem(activeKey)) localStorage.setItem(activeKey, JSON.stringify(savedPlan));
    const now = Date.now.bind(Date);
    Date.now = () => now() + Number(sessionStorage.getItem('reminder-clock-offset') ?? '0');
  }, { activeKey, savedPlan });
  await page.goto('/menu');
}

test('баннер открывает ручной ввод и исчезает после сохранения нормы', async ({ page }) => {
  await page.addInitScript(raw => {
    const key = 'mealplan:guest:draft:v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, draft: {
        ...raw, step: 4, people: '5',
        manualNutrition: { calories: '1'.repeat(257), protein: '90', fat: '70', carbohydrates: '240' },
      },
    }));
  }, savedPlan.plan.inputs.appliedSettings.raw);
  await openMenu(page);
  const active = await page.evaluate(key => localStorage.getItem(key), activeKey);
  const banner = page.getByRole('region', { name: 'Профиль питания' });
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(banner).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await banner.getByRole('button', { name: 'Заполните профиль питания' }).click();
  await expect(page).toHaveURL('/plan/new');
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('Калории, ккал')).toBeFocused();
  await page.getByLabel('Калории, ккал').fill('2000');
  await page.getByLabel('Белки, г').fill('90');
  await page.getByLabel('Жиры, г').fill('70');
  await page.getByLabel('Углеводы, г').fill('240');
  await expect(page.getByText('Сохранено на этом устройстве', { exact: true })).toBeVisible();
  await page.goto('/menu');
  await expect(banner).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBe(active);
});

test('после закрытия срок сохраняется до истечения семи суток', async ({ page }) => {
  await openMenu(page);
  const banner = page.getByRole('region', { name: 'Профиль питания' });
  const start = await page.evaluate(() => Date.now());
  await banner.getByRole('button', { name: 'Скрыть напоминание на 7 дней' }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  const expiry = await page.evaluate(key => Number(localStorage.getItem(key)), reminderKey);
  expect(expiry).toBeGreaterThanOrEqual(start + week);
  expect(expiry).toBeLessThan(start + week + 5_000);
  await page.reload();
  await expect(banner).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('reminder-clock-offset', String(8 * 24 * 60 * 60 * 1000)));
  await page.reload();
  await expect(banner).toBeVisible();
});

test('применённая норма исключает напоминание', async ({ page }) => {
  await openSyntheticPlan(page, { target: 'exact-ten' });
  await expect(page.getByRole('region', { name: 'Профиль питания' })).toHaveCount(0);
});

test('отказ записи скрывает напоминание до закрытия страницы', async ({ page }) => {
  await page.addInitScript(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Storage full', 'QuotaExceededError');
      setItem.call(this, name, value);
    };
  }, reminderKey);
  await openMenu(page);
  const banner = page.getByRole('region', { name: 'Профиль питания' });
  await banner.getByRole('button', { name: 'Скрыть напоминание на 7 дней' }).click();
  await expect(banner).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Основные разделы' }).getByRole('link', { name: 'Запасы' }).click();
  await page.getByRole('navigation', { name: 'Основные разделы' }).getByRole('link', { name: 'Меню', exact: true }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(banner).toBeVisible();
});
