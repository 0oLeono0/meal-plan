import { expect, test } from '@playwright/test';
import activePlan from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };

const activeKey = 'mealplan:guest:active-plan:v1';
const historyKey = 'mealplan:guest:menu-history:v1';
const purchaseKey = 'mealplan:guest:shopping:v1';
const archivedMenu = {
  id: 'calendar-history', start: '2026-10-28', end: '2026-10-28', purchaseKopecks: '50000', calories: '2000',
  settings: { ...activePlan.plan.inputs.appliedSettings.raw, days: '1' },
  meals: [{ id: 'old-breakfast', recipeId: 'familiar-syrniki', date: '2026-10-28', slot: 'breakfast', name: 'Сырники из прошлого меню' }],
};

test('календарь листает недели, открывает активный день и читает историю', async ({ page }) => {
  await page.addInitScript(({ plan, history, activeKey, historyKey, purchaseKey }) => {
    if (!localStorage.getItem(activeKey)) localStorage.setItem(activeKey, JSON.stringify(plan));
    if (!localStorage.getItem(historyKey)) localStorage.setItem(historyKey, JSON.stringify(history));
    if (!localStorage.getItem(purchaseKey)) localStorage.setItem(purchaseKey, '{"schemaVersion":1,"scope":"plan","manual":[],"edits":[],"resets":[]}');
  }, { plan: activePlan, history: [archivedMenu], activeKey, historyKey, purchaseKey });
  const saved = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [activeKey, historyKey, purchaseKey]);
  const open = async (target: ReturnType<typeof page.getByRole>) => {
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await target.tap();
    else await target.click();
  };

  await page.goto('/menu');
  const entry = page.getByRole('link', { name: 'Открыть календарь', exact: true });
  await expect(entry).toBeVisible();
  const before = await saved();
  await open(entry);
  const title = page.getByRole('heading', { name: 'Календарь меню', exact: true });
  await expect(title).toBeFocused();
  const calendar = page.getByRole('region', { name: 'Выбор даты и недели' });
  const field = calendar.getByLabel('Выбрать дату');
  await expect(field).toHaveValue('2026-11-04');
  await expect(page.getByRole('article', { name: '4 ноября 2026 г.' })).toContainText('Нежная манная каша');
  const days = calendar.getByRole('group', { name: 'Дни недели' });
  await expect(days.getByRole('button')).toHaveCount(7);
  await expect(days.getByRole('button', { name: '4 ноября 2026 г.' })).toHaveAccessibleDescription('Есть блюда');
  await expect(days.getByRole('button', { name: '2 ноября 2026 г.' })).not.toHaveAttribute('aria-describedby');
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const bounds = await days.getByRole('button').first().boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await open(calendar.getByRole('button', { name: 'Предыдущая неделя' }));
  await expect(field).toHaveValue('2026-10-28');
  await expect(page.getByRole('article')).toContainText('Сырники из прошлого меню');
  await open(calendar.getByRole('button', { name: 'Неделя', exact: true }));
  await expect(page.getByRole('article')).toHaveCount(7);
  await page.reload();
  await expect(field).toHaveValue('2026-10-28');
  await expect(calendar.getByRole('button', { name: 'Неделя', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await open(calendar.getByRole('button', { name: 'Следующая неделя' }));
  await expect(field).toHaveValue('2026-11-04');
  await field.fill('2026-11-10');
  await expect(page).toHaveURL(/[?&]calendar=2026-11-10(?:&|$)/);
  await open(days.getByRole('button', { name: '10 ноября 2026 г.' }));
  await expect(page.getByRole('article')).toHaveCount(1);
  await open(page.getByRole('link', { name: 'Открыть день в меню' }));
  await expect(page).toHaveURL('/menu?view=day&day=2026-11-10');
  await expect(page.getByRole('tabpanel', { name: /10 ноября/ })).toBeVisible();
  expect(await saved()).toEqual(before);
});

test('календарь без меню показывает пустую дату и управляется клавиатурой', async ({ page }) => {
  await page.goto('/menu?calendar=2027-01-02&view=day');
  const heading = page.getByRole('heading', { name: 'Календарь меню' });
  await expect(heading).toBeFocused();
  await expect(page.getByRole('article')).toContainText('На эту дату нет блюд.');
  const previous = page.getByRole('button', { name: 'Предыдущая неделя' });
  await previous.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Выбрать дату')).toHaveValue('2026-12-26');
  await expect(previous).toBeFocused();
  await page.getByRole('link', { name: 'К текущему меню' }).click();
  await expect(page.getByRole('heading', { name: 'Меню пока нет' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Открыть календарь', exact: true })).toBeVisible();
});
