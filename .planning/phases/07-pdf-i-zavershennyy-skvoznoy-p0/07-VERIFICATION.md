---
phase: 07-pdf-i-zavershennyy-skvoznoy-p0
verified: 2026-11-30T15:41:08.059Z
status: human_needed
score: 5/5
covered_files: [".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-01-PLAN.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-01-SUMMARY.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-02-PLAN.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-02-SUMMARY.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-CONTEXT.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-UI-SPEC.md",".planning/phases/07-pdf-i-zavershennyy-skvoznoy-p0/07-VALIDATION.md","docs/qa/phase07-p0.md","docs/qa/phase07-pdf.md","e2e/p0-journey.spec.ts","e2e/phase02-presentation.spec.ts","e2e/phase03-acceptance.spec.ts","e2e/phase03-media.spec.ts","e2e/phase03-recipes.spec.ts","e2e/phase03-recovery.spec.ts","e2e/shopping-pdf.spec.ts","package-lock.json","public/fonts/NotoSans-Regular.ttf","src/app/App.tsx","src/features/generation/GenerationPage.tsx","src/features/menu/MenuPage.tsx","src/features/shopping/ShoppingPage.tsx","src/features/shopping/ShoppingPdfDialog.tsx","src/features/shopping/shoppingPdf.ts","src/shared/styles/tokens.css"]
covered_digest: "v3:sha256:6dff4ccb623cb86e471e72d2b994c0716f94a51e5aaeafd0e6d847ff20497816"
behavior_unverified: 1
overrides_applied: 0
human_verification:
  - test: "Проверить сквозной путь на физическом iPhone в Safari."
    expected: "Меню создаётся, правки обновляют покупки, а PDF скачивается и читается."
    why_human: "На рабочей машине доступна эмуляция WebKit. Для подтверждения нативного поведения нужен Safari на устройстве."
---

# Проверка фазы 7

1. Из меню доступны настройки, пересоздание, переход в покупки с актуальным счётчиком и выгрузка. Опции и предпросмотр используют тот же список, что файл.
2. Скачанный PDF подтверждён как A4 с читаемым русским текстом и встроенным Noto Sans. Длинный список сохраняет строки целиком на страницах.
3. Загрузка, ошибки, повтор и восстановление проверены в сценариях генерации, сохранения, запасов, покупок и экспорта. Уход и возврат к прерванному подбору проверены отдельно.
4. Пройдены проверки на 360, 390, 430, 768 и 1280 px, клавиатурная навигация, фокус и контраст выбранных контролов.
5. Сквозной путь подтверждён в пяти средах браузера Windows и в эмуляции iPhone 13. В Chromium совокупно прошли 472 сценария, Vitest прошёл 676 тестов. TypeScript, ESLint и сборка прошли.

Пользователь принял выгрузку PDF. Проверка физического устройства и ограничения измерения LCP отмечены в [отчёте QA](../../../docs/qa/phase07-p0.md).
