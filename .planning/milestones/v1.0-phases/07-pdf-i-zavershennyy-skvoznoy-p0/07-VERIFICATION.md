---
phase: 07-pdf-i-zavershennyy-skvoznoy-p0
verified: 2026-11-30T15:41:08.059Z
status: passed
score: 5/5
covered_files: [".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-01-PLAN.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-01-SUMMARY.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-02-PLAN.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-02-SUMMARY.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-CONTEXT.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-SECURITY.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-UI-SPEC.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-VALIDATION.md","docs/qa/phase07-p0.md","docs/qa/phase07-pdf.md","e2e/p0-journey.spec.ts","e2e/phase02-presentation.spec.ts","e2e/phase03-acceptance.spec.ts","e2e/phase03-media.spec.ts","e2e/phase03-recipes.spec.ts","e2e/phase03-recovery.spec.ts","e2e/shopping-pdf.spec.ts","package-lock.json","public/fonts/NotoSans-Regular.ttf","src/app/App.tsx","src/features/generation/GenerationPage.tsx","src/features/menu/MenuPage.tsx","src/features/shopping/ShoppingPage.tsx","src/features/shopping/ShoppingPdfDialog.tsx","src/features/shopping/shoppingPdf.ts","src/shared/styles/tokens.css"]
covered_digest: "v3:sha256:c6872bd957c817128173ad858dce71c7b5de52778a89bc534ada50c754b2f0bf"
behavior_unverified: 0
overrides_applied: 0
human_verification: []
---

# Проверка фазы 7

1. Из меню доступны настройки, пересоздание, переход в покупки с актуальным счётчиком и выгрузка. Опции и предпросмотр используют тот же список, что файл.
2. Скачанный PDF подтверждён как A4 с читаемым русским текстом и встроенным Noto Sans. Длинный список сохраняет строки целиком на страницах.
3. Загрузка, ошибки, повтор и восстановление проверены в сценариях генерации, сохранения, запасов, покупок и экспорта. Уход и возврат к прерванному подбору проверены отдельно.
4. Пройдены проверки на 360, 390, 430, 768 и 1280 px, клавиатурная навигация, фокус и контраст выбранных контролов.
5. Сквозной путь подтверждён в пяти средах браузера Windows и в эмуляции iPhone 13. В Chromium совокупно прошли 472 сценария, Vitest прошёл 676 тестов. TypeScript, ESLint и сборка прошли.

Пользователь подтвердил выгрузку PDF и сквозной путь в Safari на физическом iPhone. Ограничения матрицы браузеров и измерения LCP указаны в [отчёте QA](../../../docs/qa/phase07-p0.md).
