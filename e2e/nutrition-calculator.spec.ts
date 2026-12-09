import { expect, test, type Page } from '@playwright/test';
import savedPlan from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };
import { activeKey } from './generation-fixtures';

async function openCalculator(page: Page) {
  await page.goto('/plan/new');
  await page.getByRole('button', { name: 'Норма КБЖУ', exact: true }).click();
  await page.getByRole('button', { name: 'Рассчитать мою норму КБЖУ' }).click();
  return page.getByRole('form', { name: 'Расчёт для поддержания веса' });
}

test('калькулятор применяет результат только по кнопке и сохраняет источник без личных полей', async ({ page }) => {
  await page.addInitScript(({ key, plan }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(plan));
  }, { key: activeKey, plan: savedPlan });
  const form = await openCalculator(page);
  const active = await page.evaluate(key => localStorage.getItem(key), activeKey);
  await form.getByLabel('Пол для расчёта').selectOption('male');
  await form.getByLabel('Возраст, лет').fill('35');
  await form.getByLabel('Рост, см').fill('175');
  await form.getByLabel('Вес, кг').fill('75');
  await form.getByLabel('Активность', { exact: true }).selectOption('inactive');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByRole('status')).toContainText('2550 ккал');
  const calories = page.getByLabel('Калории, ккал', { exact: true });
  await expect(calories).toHaveValue('');
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await form.getByRole('button', { name: 'Использовать', exact: true }).click();
  await expect(calories).toHaveValue('2550');
  await expect(calories).toBeFocused();
  await expect(page.getByText('Сохранённая норма из расчёта', { exact: true })).toBeVisible();
  await expect(page.getByText('Сохранено на этом устройстве', { exact: true })).toBeVisible();
  await page.reload();
  await expect(calories).toHaveValue('2550');
  await expect(page.getByLabel('Белки, г', { exact: true })).toHaveValue('128');
  await expect(page.getByLabel('Жиры, г', { exact: true })).toHaveValue('85');
  await expect(page.getByLabel('Углеводы, г', { exact: true })).toHaveValue('319');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mealplan:guest:draft:v1')!).draft);
  expect(saved.targetSource).toMatchObject({ kind: 'calculated', formulaVersion: 'dri-2023-adult-maintenance-v1' });
  for (const key of ['sex', 'age', 'height', 'weight', 'activity', 'eligible']) expect(saved).not.toHaveProperty(key);
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBe(active);
  await calories.fill('2500');
  await expect(page.getByText('Введено вручную', { exact: true })).toBeVisible();
});

test('частичная или неприменимая форма сохраняет ручную цель и сбрасывает предыдущую выдачу', async ({ page }) => {
  const form = await openCalculator(page);
  const calories = page.getByLabel('Калории, ккал', { exact: true });
  await calories.fill('2200');
  await page.getByLabel('Белки, г', { exact: true }).fill('100');
  await page.getByLabel('Жиры, г', { exact: true }).fill('70');
  await page.getByLabel('Углеводы, г', { exact: true }).fill('275');
  await form.getByLabel('Пол для расчёта').selectOption('female');
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByLabel('Возраст, лет')).toBeFocused();
  await expect(form.getByRole('button', { name: 'Использовать' })).toHaveCount(0);
  await form.getByLabel('Возраст, лет').fill('35');
  await form.getByLabel('Рост, см').fill('165,0');
  await form.getByLabel('Вес, кг').fill('65');
  await form.getByLabel('Активность', { exact: true }).selectOption('inactive');
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByRole('checkbox')).toBeFocused();
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByRole('status')).toContainText('2050 ккал');
  await form.getByLabel('Рост, см').fill('165,11');
  await expect(form.getByLabel('Рост, см')).toHaveValue('165,11');
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByLabel('Рост, см')).toBeFocused();
  await form.getByLabel('Рост, см').fill('165,0');
  await form.getByLabel('Возраст, лет').fill('18');
  await expect(form.getByRole('button', { name: 'Использовать' })).toHaveCount(0);
  await form.getByRole('button', { name: 'Рассчитать', exact: true }).click();
  await expect(form.getByLabel('Возраст, лет')).toBeFocused();
  await expect(calories).toHaveValue('2200');
  await page.getByRole('button', { name: 'Свернуть калькулятор' }).click();
  await expect(form).toHaveCount(0);
  await page.getByRole('radio', { name: 'Похудение' }).check();
  await expect(page.getByRole('button', { name: 'Рассчитать мою норму КБЖУ' })).toHaveCount(0);
  await expect(calories).toHaveValue('2200');
  await page.getByRole('radio', { name: 'Набор массы' }).check();
  await expect(page.getByRole('button', { name: 'Рассчитать мою норму КБЖУ' })).toHaveCount(0);
  await expect(page.getByText('Введено вручную', { exact: true })).toBeVisible();
});
