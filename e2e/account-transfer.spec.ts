import { expect, test, type Page } from '@playwright/test';
import savedPlan from '../src/test/fixtures/phase02-active-plan-v1.json' with { type: 'json' };

const appUrl = 'http://127.0.0.1:4175';
const demoNamespace = 'demo-mealplan-default-rtdb';
const emulatorAuth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const examplePassword = 'Demo-pass-Workspace7';
const pantryKey = 'mealplan:guest:pantry:v1';
const activeKey = 'mealplan:guest:active-plan:v1';
const historyKey = 'mealplan:guest:menu-history:v1';

function pantry(productId: string, quantity: string, unit: 'g' | 'pcs') {
  return JSON.stringify({ schemaVersion: 1, token: 'a'.repeat(32), rows: [{ productId, quantity, unit, expiresSoon: false }] });
}

async function enter(page: Page, email: string, register: boolean) {
  await page.goto('/account');
  const account = page.getByRole('region', { name: 'Учётная запись', exact: true });
  if (register) await account.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await account.getByLabel('Электронная почта').fill(email);
  await account.getByLabel('Пароль').fill(examplePassword);
  await account.getByRole('button', { name: register ? 'Создать аккаунт' : 'Войти', exact: true }).click();
  await expect(account.getByText(`Вы вошли как ${email}.`)).toBeVisible();
  return account.getByRole('region', { name: 'Копия данных в аккаунте' });
}

test('переносит меню и запасы между браузерами без замены гостевых данных', async ({ page, browser }) => {
  const email = `transfer-${crypto.randomUUID()}@example.test`;
  const initialPantry = pantry('tomato', '300', 'g');
  const date = '2026-09-11';
  const history = [{
    id: 'older-transfer-menu', start: date, end: date, purchaseKopecks: '50000', calories: '2000',
    settings: { ...savedPlan.plan.inputs.appliedSettings.raw, days: '1' },
    meals: [{ id: 'older-meal', recipeId: 'familiar-syrniki', date, slot: 'breakfast', name: 'Сырники из прошлой недели' }],
  }];
  await page.addInitScript(({ plan, activeKey, pantryKey, initialPantry, historyKey, history }) => {
    if (!localStorage.getItem(activeKey)) localStorage.setItem(activeKey, JSON.stringify(plan));
    if (!localStorage.getItem(pantryKey)) localStorage.setItem(pantryKey, initialPantry);
    if (!localStorage.getItem(historyKey)) localStorage.setItem(historyKey, JSON.stringify(history));
  }, { plan: savedPlan, activeKey, pantryKey, initialPantry, historyKey, history });
  const original = await enter(page, email, true);

  const other = await browser.newContext({ baseURL: appUrl });
  try {
    const second = await other.newPage();
    const secondPantry = pantry('egg', '2', 'pcs');
    await second.addInitScript(({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    }, { key: pantryKey, value: secondPantry });
    const backup = await enter(second, email, false);
    await expect(backup.getByRole('button', { name: 'Скопировать гостевые данные' })).toBeVisible();
    await original.getByRole('button', { name: 'Скопировать гостевые данные' }).click();
    await expect(original.getByText('Копия сохранена в аккаунте.')).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), pantryKey)).toBe(initialPantry);
    await backup.getByRole('button', { name: 'Скопировать гостевые данные' }).click();
    await expect(backup.getByText('В аккаунте уже есть копия. Она сохранена без изменений.')).toBeVisible();
    await expect(backup.getByText('В аккаунте есть сохранённая копия.')).toBeVisible();
    await backup.getByRole('button', { name: 'Открыть копию на этом устройстве' }).click();
    await expect(second).toHaveURL('/menu');
    await expect(second.getByText('Открыта рабочая копия аккаунта.')).toBeVisible();
    await second.goto('/saved?view=history');
    const olderMenu = second.getByRole('article').filter({ has: second.getByRole('button', { name: 'Удалить из истории' }) });
    await olderMenu.getByText('Блюда меню', { exact: true }).click();
    await expect(olderMenu.getByText('Сырники из прошлой недели')).toBeVisible();
    await second.getByRole('link', { name: 'Запасы', exact: true }).click();
    const tomato = second.getByRole('region', { name: 'Домашний продукт Помидоры' });
    await expect(tomato).toContainText('300 г');
    await second.getByRole('button', { name: 'Рис', exact: true }).click();
    const rice = second.getByRole('region', { name: 'Домашний продукт Рис' });
    await expect(rice).toBeVisible();
    await second.reload();
    await expect(rice).toBeVisible();
    await second.getByRole('button', { name: 'Вернуться к гостевым данным' }).click();
    await second.getByRole('link', { name: 'Запасы', exact: true }).click();
    await expect(second.getByRole('region', { name: 'Домашний продукт Яйца' })).toContainText('2 шт.');
    await expect(tomato).toHaveCount(0);
    expect(await second.evaluate(key => localStorage.getItem(key), pantryKey)).toBe(secondPantry);
    await second.goto('/account');
    await second.getByRole('button', { name: 'Открыть рабочую копию' }).click();
    await expect(second.getByText('Открыта рабочая копия аккаунта.')).toBeVisible();
    await second.goto('/account');
    await second.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(second.getByText('Открыта рабочая копия аккаунта.')).toHaveCount(0);
    await second.getByRole('link', { name: 'Запасы', exact: true }).click();
    await expect(second.getByRole('region', { name: 'Домашний продукт Яйца' })).toContainText('2 шт.');
  } finally { await other.close(); }
});

test('при потере сети оставляет гостевые данные и позволяет повторить перенос', async ({ page, context }) => {
  const initialPantry = pantry('tomato', '300', 'g');
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: pantryKey, value: initialPantry });
  const backup = await enter(page, `offline-${crypto.randomUUID()}@example.test`, true);
  const copy = backup.getByRole('button', { name: 'Скопировать гостевые данные' });
  await expect(copy).toBeVisible();
  await context.setOffline(true);
  await copy.click();
  await expect(backup.getByText('Не удалось сохранить копию. Проверьте подключение и повторите.')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), pantryKey)).toBe(initialPantry);
  await context.setOffline(false);
  await copy.click();
  await expect(backup.getByText('Копия сохранена в аккаунте.')).toBeVisible({ timeout: 15_000 });
});

test('правила эмулятора защищают копию владельца и запрещают замену', async ({ request }) => {
  async function demoUser() {
    const response = await request.post(`${emulatorAuth}/accounts:signUp?key=demo-mealplan-key`, {
      data: { email: `rules-${crypto.randomUUID()}@example.test`, password: examplePassword, returnSecureToken: true },
    });
    expect(response.ok()).toBe(true);
    return await response.json() as { idToken: string; localId: string };
  }
  const owner = await demoUser();
  const other = await demoUser();
  const url = `http://127.0.0.1:9000/mealplanSnapshots/${owner.localId}.json`;
  const payload = JSON.stringify({ version: 1, createdAt: 1, entries: [] });
  const denied = await request.put(url, {
    params: { ns: demoNamespace, auth: other.idToken }, data: JSON.stringify(payload),
  });
  expect(denied.status()).toBe(401);
  const created = await request.put(url, {
    params: { ns: demoNamespace, auth: owner.idToken }, data: JSON.stringify(payload),
  });
  expect(created.ok()).toBe(true);
  const anonymous = await request.get(url, { params: { ns: demoNamespace } });
  expect(anonymous.status()).toBe(401);
  const privateCopy = await request.get(url, { params: { ns: demoNamespace, auth: other.idToken } });
  expect(privateCopy.status()).toBe(401);
  const overwrite = await request.put(url, {
    params: { ns: demoNamespace, auth: owner.idToken }, data: JSON.stringify('replacement'),
  });
  expect(overwrite.status()).toBe(401);
  const preserved = await request.get(url, { params: { ns: demoNamespace, auth: owner.idToken } });
  expect(await preserved.json()).toBe(payload);
});
