import { expect, test, type Page } from '@playwright/test';
import savedPlanFixture from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };
import { activeKey } from './generation-fixtures';

async function fillNewProduct(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill(name);
  const create = page.getByRole('button', { name: 'Добавить свой продукт' });
  await expect(create).toBeVisible();
  await expect(page.getByRole('button', { name: 'Добавить выбранный продукт' })).toBeHidden();
  await create.click();
  const form = page.getByRole('form', { name: 'Свой продукт' });
  await expect(form.getByLabel('Название')).toBeFocused();
  await expect(page.getByRole('combobox', { name: 'Найти продукт' })).toBeHidden();
  await form.getByLabel('Вес', { exact: true }).fill('0,25');
  await form.getByLabel('Единица веса').selectOption('kg');
  await form.getByLabel('Калории').fill('120');
  await form.getByLabel('Белки').fill('0');
  await form.getByLabel('Жиры').fill('0');
  await form.getByLabel('Углеводы').fill('30');
  return form;
}

test('панель запасов сохраняет продукт с этикетки и находит его после перезагрузки', async ({ page }) => {
  const name = 'Домашний яблочный конфитюр';
  await page.goto('/pantry');
  const form = await fillNewProduct(page, name);
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  const row = page.getByRole('region', { name: `Домашний продукт ${name}` });
  await expect(row).toContainText('0,25 кг');
  await expect(row).toContainText('120 ккал');
  await expect(row).toContainText('на 100 г');

  await page.reload();
  await expect(row).toContainText('0,25 кг');
  await row.getByRole('button', { name: /Изменить количество/ }).click();
  await row.getByLabel('Количество', { exact: true }).fill('0,5');
  await row.getByRole('button', { name: 'Сохранить количество' }).click();
  await expect(row).toContainText('0,5 кг');
  await row.getByRole('button', { name: /Удалить продукт/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить продукт' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill('конфитюр');
  await expect(page.getByRole('option', { name })).toBeVisible();
});

test('мастер сохраняет справочник, а количество оставляет в черновике', async ({ page }) => {
  const name = 'Смесь для завтрака';
  await page.goto('/plan/new');
  for (let step = 2; step <= 4; step++) {
    await page.getByRole('button', { name: 'Далее' }).click();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(step));
    if (step < 4) await page.waitForTimeout(260);
  }
  const form = await fillNewProduct(page, name);
  const generate = page.getByRole('button', { name: 'Составить меню', exact: true });
  await expect(generate).toBeHidden();
  await expect(page.getByRole('button', { name: 'Пропустить', exact: true })).toBeHidden();
  await form.getByLabel('Белки').fill('');
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  await expect(form.getByLabel('Белки')).toBeFocused();
  await expect(form.getByLabel('Белки')).toHaveAttribute('aria-invalid', 'true');
  await form.getByLabel('Белки').fill('0');
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  const row = page.getByRole('region', { name: `Домашний продукт ${name}` });
  await expect(row.getByLabel(`Количество ${name}`)).toHaveValue('0,25');
  await expect(generate).toBeVisible();
  await expect(page.getByText('Сохранено на этом устройстве', { exact: true })).toBeVisible();
  await page.reload();
  await expect(row.getByLabel(`Количество ${name}`)).toHaveValue('0,25');
  await page.getByRole('link', { name: 'На главную' }).click();
  await page.getByRole('button', { name: 'Выйти из мастера', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/pantry');
  await expect(row).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill('Смесь для завтрака');
  await expect(page.getByRole('option', { name })).toBeVisible();
});

test('после отказа записи запасов повтор сохраняет одну позицию с тем же продуктом', async ({ page }) => {
  const name = 'Яблочная пастила';
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'mealplan:guest:pantry:v1' && sessionStorage.getItem('allow-stock-save') !== 'yes') {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      setItem.call(this, key, value);
    };
  });
  await page.goto('/pantry');
  const form = await fillNewProduct(page, name);
  const row = page.getByRole('region', { name: `Домашний продукт ${name}` });
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  await expect(form.getByRole('alert')).toContainText('Не удалось сохранить продукт');
  await expect(form.getByLabel('Вес', { exact: true })).toHaveValue('0,25');
  await expect(row).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('allow-stock-save', 'yes'));
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  await expect(row).toHaveCount(1);
  const ids = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('mealplan:guest:custom-product:v1:')));
  expect(ids).toHaveLength(1);
});

test('поиск различает одинаковые названия, а быстрый старт описывает расчётные запасы', async ({ page }) => {
  await page.goto('/pantry');
  const form = await fillNewProduct(page, 'Сорт с грядки');
  await form.getByLabel('Название').fill('Помидоры');
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  await expect(page.getByRole('region', { name: 'Домашний продукт Помидоры' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill('Помидоры');
  await expect(page.getByRole('option', { name: 'Помидоры', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Помидоры · Свой продукт', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Меню за 1 клик' })).toBeVisible();
  await expect(page.getByText('Для подбора используем запасы из холодильника')).toHaveCount(0);
});

test('свои продукты сохраняют покрытие покупок из мастера', async ({ page }) => {
  const pantryKey = 'mealplan:guest:pantry:v1';
  await page.addInitScript(({ activeKey, pantryKey, savedPlanFixture }) => {
    const token = 'b'.repeat(32);
    const plan = {
      ...savedPlanFixture.plan,
      inputs: { ...savedPlanFixture.plan.inputs, pantrySnapshot: [{
        productId: 'carrot', expiresSoon: false,
        quantity: { status: 'known', value: { amount: { numerator: '250', denominator: '1' }, unit: 'g' } },
      }] },
    };
    if (!localStorage.getItem(activeKey)) localStorage.setItem(activeKey, JSON.stringify({ schemaVersion: 2, plan, wizardPantryToken: token }));
    if (!localStorage.getItem(pantryKey)) localStorage.setItem(pantryKey, JSON.stringify({ schemaVersion: 1, token, rows: [] }));
  }, { activeKey, pantryKey, savedPlanFixture });
  await page.goto('/shopping');
  const budget = page.getByRole('region', { name: 'Бюджет меню' });
  await expect(budget).toBeVisible();
  const priorBudget = await budget.innerText();
  await page.goto('/pantry');
  const form = await fillNewProduct(page, 'Сироп домашний');
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  await expect(page.getByRole('region', { name: 'Домашний продукт Сироп домашний' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Пересчитать меню' })).toHaveCount(0);
  await page.goto('/shopping');
  await expect(budget).toBeVisible();
  expect(await budget.innerText()).toBe(priorBudget);
  await page.getByText(/^Уже есть дома ·/).click();
  await expect(page.getByText('Морковь', { exact: true }).last()).toBeVisible();
  await expect(page.getByText(/Покрытие рассчитано по запасам, применённым в мастере/)).toBeVisible();
});
