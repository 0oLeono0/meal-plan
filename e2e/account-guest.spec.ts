import { expect, test } from '@playwright/test';

test('без настроек Firebase гость открывает профиль и мастер', async ({ page }) => {
  await page.goto('/account');
  await expect(page.getByText(/Вход на этой установке MealPlan пока недоступен/)).toBeVisible();
  await page.getByRole('link', { name: 'К настройкам питания' }).click();
  await expect(page.getByRole('heading', { name: 'Профиль', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Вход и аккаунт' })).toHaveCount(0);
  await page.goto('/plan/new');
  await expect(page.getByRole('heading', { name: 'Для кого составляем меню' })).toBeVisible();
});
