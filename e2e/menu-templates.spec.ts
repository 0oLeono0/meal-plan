import { expect, test } from '@playwright/test';
import savedPlan from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };
import type { SettingsDraft } from '../src/domain/settings';

const draftKey = 'mealplan:guest:draft:v1';
const activeKey = 'mealplan:guest:active-plan:v1';

test('приветствие открывает мастер с шаблоном и сохраняет цель', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Меню за 1 клик' })).toBeVisible();
  const jump = page.getByRole('link', { name: 'Шаблоны меню', exact: true });
  await expect(jump).toBeInViewport();
  await jump.click();
  const templates = page.getByRole('region', { name: 'Готовые настройки' });
  await expect(templates.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(templates.getByRole('heading', { level: 3 })).toHaveCount(3);
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await templates.getByRole('button', { name: 'Использовать «Набор массы»' }).click();
  await expect(page).toHaveURL('/plan/new');
  await expect(page.getByRole('radio', { name: 'Набор массы' })).toBeChecked();
  await expect(page.getByRole('status')).toContainText('Сохранено на этом устройстве');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Набор массы' })).toBeChecked();
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBeNull();
});

test('«Моё» сохраняет ограничения, запасы и действующее меню при применении шаблона', async ({ page }) => {
  const draft: SettingsDraft = {
    step: 4, people: '3', days: '2', budget: '4500', goal: 'maintain', cookingTime: '15', variety: 'max',
    restrictions: ['no-fish'], exclusionIds: ['carrot'],
    home: [{ productId: 'rice', quantity: '0,5', unit: 'kg', expiresSoon: true }],
    manualNutrition: { calories: '2000', protein: '90', fat: '70', carbohydrates: '240' },
    targetSource: { kind: 'manual' },
  };
  await page.addInitScript(({ draftKey, activeKey, draft, savedPlan }) => {
    if (!localStorage.getItem(draftKey)) localStorage.setItem(draftKey, JSON.stringify({ schemaVersion: 1, draft }));
    if (!localStorage.getItem(activeKey)) localStorage.setItem(activeKey, JSON.stringify(savedPlan));
  }, { draftKey, activeKey, draft, savedPlan });
  await page.goto('/saved');
  await page.getByRole('link', { name: 'Шаблоны', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Шаблоны меню', level: 1 })).toBeVisible();
  const budgetTemplate = page.getByRole('listitem').filter({ hasText: 'Бюджетная неделя' });
  await expect(budgetTemplate.getByText('7 дней · 3 человека', { exact: true })).toBeVisible();
  await expect(budgetTemplate.getByText(/2\s*000\s*₽ на весь период/)).toBeVisible();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const activeBefore = await page.evaluate(key => localStorage.getItem(key), activeKey);
  await page.getByRole('button', { name: 'Использовать «Бюджетная неделя»' }).click();
  await expect(page.getByLabel('Число дней', { exact: true })).toHaveValue('7');
  await expect(page.getByRole('status')).toContainText('Сохранено на этом устройстве');
  const current = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), draftKey);
  expect(current).toMatchObject({ homeEdited: true, draft: { ...draft, budget: '2000', days: '7', step: 1 } });
  expect(await page.evaluate(key => localStorage.getItem(key), activeKey)).toBe(activeBefore);
});

test('при отказе записи применённый шаблон доступен для повтора', async ({ page }) => {
  await page.addInitScript(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && !sessionStorage.getItem('allow-template-save')) throw new DOMException('Storage full', 'QuotaExceededError');
      setItem.call(this, name, value);
    };
  }, draftKey);
  await page.goto('/');
  await page.getByRole('button', { name: 'Использовать «Снижение веса»' }).click();
  await expect(page.getByRole('radio', { name: 'Похудение' })).toBeChecked();
  await expect(page.getByRole('status')).toContainText('Не удалось сохранить');
  await page.evaluate(() => sessionStorage.setItem('allow-template-save', 'yes'));
  await page.getByRole('button', { name: 'Повторить сохранение' }).click();
  await expect(page.getByRole('status')).toContainText('Сохранено на этом устройстве');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Похудение' })).toBeChecked();
});

test('мастер с шаблоном убирает сообщение от предыдущего запуска', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mealplan:guest:pantry:v1', '{bad'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Меню за 1 клик' }).click();
  const priorWarning = page.getByText('Не удалось проверить запасы для нового меню');
  await expect(priorWarning).toBeVisible();
  await page.getByRole('button', { name: 'Использовать «Набор массы»' }).click();
  await expect(page.getByRole('radio', { name: 'Набор массы' })).toBeChecked();
  await expect(priorWarning).toHaveCount(0);
});

test('реальная бюджетная неделя на двоих укладывается в лимит', async ({ page }) => {
  test.setTimeout(55_000);
  await page.addInitScript(() => Object.defineProperty(Crypto.prototype, 'randomUUID', { configurable: true, value: () => 'budget-week-default' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Использовать «Бюджетная неделя»' }).click();
  await expect(page.getByLabel('Число людей', { exact: true })).toHaveValue('2');
  for (let step = 2; step <= 4; step++) {
    await page.getByRole('button', { name: 'Далее', exact: true }).click();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(step));
    if (step < 4) await page.waitForTimeout(260);
  }
  await page.getByRole('button', { name: 'Составить меню', exact: true }).click();
  await expect(page).toHaveURL(/\/menu$/, { timeout: 35_000 });
  const result = await page.evaluate(async () => {
    const adapterPath = '/src/adapters/activePlan.ts';
    const { createActivePlanAdapter } = await import(adapterPath) as typeof import('../src/adapters/activePlan');
    const loaded = await createActivePlanAdapter().load();
    if (loaded.status !== 'loaded') throw new Error('Expected a saved menu');
    const { plan, projections } = loaded.bundle;
    const purchase = projections[0].costs.exact.purchase;
    return {
      budget: plan.inputs.appliedSettings.raw.budget, days: plan.inputs.dates.length,
      meals: plan.variants[0].instances.length,
      withinBudget: purchase.numerator <= 2000n * purchase.denominator,
    };
  });
  expect(result).toEqual({ budget: '2000', days: 7, meals: 28, withinBudget: true });
});
