import { expect, test } from '@playwright/test';
import { openSyntheticPlan } from './plan-fixtures';

for (const channel of ['native', 'clipboard', 'cancel', 'failure'] as const) {
  test(`shopping-share: ${channel} handles the current list`, async ({ page }) => {
    await page.addInitScript(channel => {
      const share = channel === 'clipboard' ? undefined : async (data: ShareData) => {
        if (channel === 'cancel') throw new DOMException('cancelled', 'AbortError');
        if (channel === 'failure') throw new DOMException('denied', 'NotAllowedError');
        sessionStorage.setItem('shopping-test-shared', data.text ?? '');
      };
      Object.defineProperty(navigator, 'share', { configurable: true, value: share });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => {
        if (channel === 'failure') throw new DOMException('denied', 'NotAllowedError');
        sessionStorage.setItem('shopping-test-copied', text);
      } } });
    }, channel);
    await openSyntheticPlan(page, {}, '/shopping');
    await page.getByRole('button', { name: 'Добавить товар' }).click();
    await page.getByLabel('Название', { exact: true }).fill('Пакеты');
    await page.getByLabel('Количество', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Сохранить товар' }).click();
    await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Пакеты' }) }).getByRole('checkbox').check();
    const share = page.getByRole('button', { name: 'Поделиться', exact: true });
    await expect(share).toBeVisible({ timeout: 2500 });
    await share.click();

    const fallback = page.getByRole('textbox', { name: 'Текст списка покупок' });
    if (channel === 'failure') {
      await expect(fallback).toHaveValue(/☑ Пакеты — 2 шт\./);
      await expect(fallback).toHaveValue(/☐ Синтетический продукт — 300 г/);
      await page.getByRole('button', { name: 'Скопировать список' }).click();
      await expect(page.getByRole('alert')).toContainText('Не удалось скопировать автоматически');
      await expect(fallback).toBeVisible();
    } else if (channel === 'cancel') {
      await expect(share).toBeEnabled();
      await expect(page.getByText('Список передан', { exact: true })).toHaveCount(0);
      await expect(fallback).toHaveCount(0);
      expect(await page.evaluate(() => sessionStorage.getItem('shopping-test-copied'))).toBeNull();
    } else {
      await expect(page.getByText(channel === 'native' ? 'Список передан' : 'Список скопирован', { exact: true })).toBeVisible();
      const recorded = await page.evaluate(key => sessionStorage.getItem(key), channel === 'native' ? 'shopping-test-shared' : 'shopping-test-copied');
      expect(recorded).toContain('☐ Синтетический продукт — 300 г');
      expect(recorded).toContain('☑ Пакеты — 2 шт.');
    }
  });
}

for (const width of [360, 390, 430, 768, 1280]) {
  test(`shopping-responsive: ${width} px keeps controls and long rows reachable`, async ({ page, browserName }, testInfo) => {
    await page.setViewportSize({ width, height: 800 });
    await openSyntheticPlan(page, { many: true, long: true }, '/shopping');
    const nav = page.getByRole('navigation', { name: 'Основные разделы' });
    const add = page.getByRole('button', { name: 'Добавить товар' });
    const share = page.getByRole('button', { name: 'Поделиться', exact: true });

    for (const control of [add, share]) {
      await expect(control).toBeVisible();
      const bounds = await control.boundingBox();
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (browserName === 'chromium' && [360, 768, 1280].includes(width)) {
      const shot = await page.screenshot({ path: testInfo.outputPath(`shopping-${width}.png`), fullPage: true });
      await testInfo.attach(`shopping-${width}`, { body: shot, contentType: 'image/png' });
    }

    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await add.focus();
    await expect(add).toBeFocused();
    await expect.poll(async () => {
      const control = await add.boundingBox();
      const navigation = await nav.boundingBox();
      return control !== null && navigation !== null && control.y >= 0
        && (width >= 1200 || control.y + control.height <= navigation.y);
    }).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Название', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(add).toBeFocused();
  });
}

test('shopping-controls preserves totals while filtering and can finish or reset shopping', async ({ page }) => {
  await openSyntheticPlan(page, { many: true }, '/shopping');
  const filters = page.getByRole('group', { name: 'Отделы магазина' });
  await expect(filters).toBeVisible({ timeout: 2500 });
  const rows = page.locator('[data-shopping-id]');
  const estimate = page.getByRole('region', { name: 'Оценка списка покупок' });
  await filters.getByRole('button', { name: 'Хлеб', exact: true }).click();
  await expect(page.locator('[data-category]:visible')).toHaveCount(1);
  await expect(estimate).toContainText('6 товаров');
  await filters.getByRole('button', { name: 'Все', exact: true }).click();
  const group = page.locator('[data-category]').first();
  await group.locator('summary').first().click();
  await expect(group.getByRole('checkbox')).toBeHidden();
  await group.locator('summary').first().click();
  await rows.first().getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Показать только нужное' }).click();
  await expect(rows).toHaveCount(5);
  await page.getByRole('button', { name: 'Сбросить отметки' }).click();
  await expect(rows).toHaveCount(6);
  await page.getByRole('button', { name: 'Показать только нужное' }).click();
  for (const id of await rows.evaluateAll(elements => elements.map(row => row.getAttribute('data-product-id')))) {
    await page.locator('[data-product-id=' + JSON.stringify(id) + ']').getByRole('checkbox').check();
  }
  const finished = page.getByRole('region', { name: 'Всё куплено!' });
  await expect(finished).toBeVisible();
  await finished.getByRole('link', { name: 'Новое меню' }).click();
  await expect(page).toHaveURL(/\/plan\/new$/);
});
