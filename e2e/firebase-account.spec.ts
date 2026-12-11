import { expect, test } from '@playwright/test';

const demoOrigin = 'http://127.0.0.1:9099';
const demoProject = 'demo-mealplan';

test('регистрация, восстановление пароля и повторный вход через Firebase Auth', async ({ page, request }) => {
  const email = `demo-${crypto.randomUUID()}@example.test`;
  const password = 'Demo-pass-Alpha7';
  const updatedPassword = 'Demo-pass-Beta8';
  await page.goto('/profile');
  const entry = page.getByRole('link', { name: 'Вход и аккаунт', exact: true });
  await expect(entry).toBeVisible();
  expect((await entry.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await entry.click();
  const account = page.getByRole('region', { name: 'Учётная запись' });
  await account.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await expect(account.getByRole('heading', { name: 'Регистрация' })).toBeFocused();
  await account.getByLabel('Электронная почта').fill(email);
  await account.getByLabel('Пароль').fill(password);
  await account.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(account.getByRole('status').filter({ hasText: 'Вы вошли' })).toContainText(email);
  await page.reload();
  await expect(account.getByRole('status').filter({ hasText: 'Вы вошли' })).toContainText(email);
  await account.getByRole('button', { name: 'Выйти', exact: true }).click();
  await account.getByRole('button', { name: 'Забыли пароль?' }).click();
  await expect(account.getByRole('heading', { name: 'Восстановление пароля' })).toBeFocused();
  await account.getByLabel('Электронная почта').fill(email);
  const [resetRequest] = await Promise.all([
    page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/accounts:sendOobCode')),
    account.getByRole('button', { name: 'Отправить ссылку' }).click(),
  ]);
  expect(await resetRequest.headerValue('x-firebase-locale')).toBe('ru');
  await expect(account.getByRole('status')).toContainText('ссылка для сброса пароля');

  const messages = await request.get(`${demoOrigin}/emulator/v1/projects/${demoProject}/oobCodes`);
  expect(messages.ok()).toBe(true);
  const { oobCodes }: { oobCodes: { email: string; oobLink: string; requestType: string }[] } = await messages.json();
  const reset = oobCodes.find(entry => entry.email === email && entry.requestType === 'PASSWORD_RESET');
  expect(reset).toBeDefined();
  const url = new URL(reset!.oobLink);
  expect(url.origin).toBe(demoOrigin);
  url.searchParams.set('newPassword', updatedPassword);
  expect((await request.get(url.toString())).ok()).toBe(true);

  await account.getByRole('button', { name: 'Ко входу' }).click();
  await account.getByLabel('Пароль').fill(password);
  await account.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(account.getByRole('alert')).toHaveText('Проверьте почту и пароль.');
  await account.getByLabel('Пароль').fill(updatedPassword);
  await account.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(account.getByRole('status').filter({ hasText: 'Вы вошли' })).toContainText(email);
});

test('форма входа помещается на пяти целевых ширинах и доступна с клавиатуры', async ({ page }) => {
  await page.goto('/account');
  const account = page.getByRole('region', { name: 'Учётная запись' });
  const field = account.getByLabel('Электронная почта');
  await expect(field).toBeVisible();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await account.getByRole('heading', { name: 'Учётная запись', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(field).toBeFocused();
});

test('кнопка Google открывает официальный сценарий эмулятора и устанавливает сессию', async ({ page }) => {
  const email = `google-${crypto.randomUUID()}@example.test`;
  await page.goto('/account');
  const account = page.getByRole('region', { name: 'Учётная запись' });
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    account.getByRole('button', { name: 'Войти через Google' }).click(),
  ]);
  await popup.waitForURL(url => url.origin === demoOrigin);
  await popup.getByText('Add new account', { exact: true }).click();
  await popup.locator('#email-input').fill(email);
  await popup.getByRole('button', { name: /Sign in with/ }).click();
  await expect(account.getByRole('status').filter({ hasText: 'Вы вошли' })).toContainText(email);
  await account.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(account.getByRole('button', { name: 'Войти через Google' })).toBeVisible();
});
