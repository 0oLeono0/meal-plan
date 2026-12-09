import { expect, test } from '@playwright/test';

test('поиск с главной находит рецепт и сохраняет запрос при возврате', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Поиск', exact: true }).click();
  const field = page.getByRole('searchbox', { name: 'Рецепт или продукт' });
  await expect(page.getByRole('heading', { name: 'Поиск', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(field).toBeFocused();
  await field.fill('сырники');
  await expect(page.getByRole('region', { name: 'Рецепты', exact: true }).getByRole('link').first()).toBeVisible();
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('region', { name: 'Рецепты', exact: true }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/recipe\//);
  await page.getByRole('link', { name: 'К поиску' }).click();
  await expect(field).toHaveValue('сырники');
  await page.reload();
  await expect(field).toHaveValue('сырники');
  await field.fill('блюдо-без-совпадений');
  await expect(page.getByRole('region', { name: 'Поиск', exact: true }).getByRole('status')).toHaveText('Ничего не найдено');
});

test('один запрос находит рецепты по ингредиенту и ведёт к записи в запасах', async ({ page }) => {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Помидоры', exact: true }).click();
  const row = page.getByRole('region', { name: 'Домашний продукт Помидоры' });
  await expect(row).toBeVisible();
  await page.getByRole('link', { name: 'Поиск', exact: true }).click();
  await page.getByRole('searchbox').fill('томат');
  await expect(page.getByRole('region', { name: 'Рецепты', exact: true }).getByRole('link').first()).toBeVisible();
  await page.getByRole('region', { name: 'Продукты дома', exact: true }).getByRole('link', { name: 'Помидоры' }).click();
  await expect(row).toBeFocused();
});

test('поиск находит собственный продукт, добавленный в домашние запасы', async ({ page }) => {
  const name = 'Домашнее печенье';
  await page.goto('/pantry');
  await page.getByRole('combobox', { name: 'Найти продукт' }).fill(name);
  await page.getByRole('button', { name: 'Добавить свой продукт' }).click();
  const form = page.getByRole('form', { name: 'Свой продукт' });
  await form.getByLabel('Вес', { exact: true }).fill('100');
  await form.getByLabel('Калории').fill('350');
  await form.getByLabel('Белки').fill('5');
  await form.getByLabel('Жиры').fill('10');
  await form.getByLabel('Углеводы').fill('60');
  await form.getByRole('button', { name: 'Сохранить продукт' }).click();
  const row = page.getByRole('region', { name: `Домашний продукт ${name}` });
  await expect(row).toBeVisible();
  await page.getByRole('link', { name: 'Поиск', exact: true }).click();
  await page.getByRole('searchbox').fill('ПЕЧЕНЬЕ');
  await page.getByRole('link', { name: `${name} Свой продукт` }).click();
  await expect(row).toBeFocused();
});

test('при ошибке каталога поиск показывает запасы и позволяет повторить загрузку', async ({ page }) => {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Помидоры', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Домашний продукт Помидоры' })).toBeVisible();
  await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(entry => entry.name);
    const reactUrl = resources.find(url => /\/react\.js\?/.test(url))!;
    const rootUrl = resources.find(url => /\/react-dom_client\.js\?/.test(url))!;
    const { default: { createElement } } = await import(reactUrl);
    const { default: { createRoot } } = await import(rootUrl);
    const appPath = '/src/app/App.tsx';
    const catalogPath = '/src/data/catalog.ts';
    const { App } = await import(appPath);
    const { bundledCatalogPort } = await import(catalogPath);
    let reads = 0;
    const catalogPort = { load: () => ++reads === 1
      ? Promise.resolve({ status: 'invalid', diagnostics: [] }) : bundledCatalogPort.load() };
    document.getElementById('root')?.remove();
    const container = document.createElement('div');
    document.body.append(container);
    history.replaceState({}, '', '/search?q=' + encodeURIComponent('томат'));
    createRoot(container).render(createElement(App, { catalogPort }));
  });
  await expect(page.getByText('Каталог рецептов недоступен.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Помидоры', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  await expect(page.getByRole('region', { name: 'Рецепты', exact: true }).getByRole('link').first()).toBeVisible();
});
