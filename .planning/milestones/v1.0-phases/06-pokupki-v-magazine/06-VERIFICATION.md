---
phase: 06-pokupki-v-magazine
verified: 2026-11-29T11:17:19.8417262Z
status: passed
score: 5/5
covered_files: [".planning/phases/06-pokupki-v-magazine/06-01-PLAN.md",".planning/phases/06-pokupki-v-magazine/06-01-SUMMARY.md",".planning/phases/06-pokupki-v-magazine/06-02-PLAN.md",".planning/phases/06-pokupki-v-magazine/06-02-SUMMARY.md",".planning/phases/06-pokupki-v-magazine/06-03-PLAN.md",".planning/phases/06-pokupki-v-magazine/06-03-SUMMARY.md",".planning/phases/06-pokupki-v-magazine/06-CONTEXT.md",".planning/phases/06-pokupki-v-magazine/06-REVIEW.md",".planning/phases/06-pokupki-v-magazine/06-SECURITY.md",".planning/phases/06-pokupki-v-magazine/06-UI-SPEC.md",".planning/phases/06-pokupki-v-magazine/06-VALIDATION.md","docs/qa/phase06-shopping.md","e2e/shopping-share.spec.ts","e2e/shopping.spec.ts","src/adapters/activePlan.test.ts","src/adapters/activePlan.ts","src/adapters/shoppingList.test.ts","src/adapters/shoppingList.ts","src/app/App.tsx","src/domain/generatePlan.test.ts","src/domain/shoppingList.test.ts","src/domain/shoppingList.ts","src/features/generation/controller.ts","src/features/shopping/ShoppingPage.tsx","src/features/shopping/ShoppingShare.tsx","src/features/shopping/shareShoppingList.test.ts","src/features/shopping/shareShoppingList.ts"]
covered_digest: "v3:sha256:b19e8ed09c41709508927c481e73368f3a5588ce1036d6faf5944da523fec49f"
release_revalidated: 2026-11-30
historical_covered_digest: "v3:sha256:765dc32bb85636f55bd022f2efbe0d321334d608a03e6e693c68eb6849322603"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "В покупках добавьте товар, отметьте покупку и нажмите «Поделиться»."
    expected: "В переданном или скопированном тексте видны добавленная позиция, количество и отметка."
    why_human: "В тестах канал передачи подменён проверяемым интерфейсом. Системное действие на устройстве подтверждает пользователь."
---

# Проверка фазы 6

1. Отделы, раскрытие деталей и фильтрация сохраняют количество и оценку списка. Подтверждено тестами покупок на пяти ширинах.
2. Купленные позиции перемещаются вниз. Проверены прогресс, перезагрузка, скрытие купленных, сброс и фокус.
3. Ручные правки сохраняются. После изменения потребности отображается 700 г вместо устаревших 300 г, добавленная отдельно позиция сохраняется. Проверены конфликты, пересоздание и свайп.
4. Передача списка подтверждена в тестах успешной передачи, копирования, отмены и отказа с резервным текстом.
5. Проверены итог списка, отсутствие меню и переход к новому меню после последней покупки.

Проверены SHOP-02, SHOP-03, SHOP-05, SHOP-06, SHOP-07 и SHOP-08. Chromium, Firefox и WebKit прошли 99 сценариев покупок. Chromium прошёл 48 регрессий. Vitest прошёл 676 тестов, TypeScript, ESLint и сборка прошли. Сенсорный свайп проверен на собранном приложении. Системное действие передачи оставлено на пользовательскую приёмку. [Отчёт QA](../../../docs/qa/phase06-shopping.md)

Сверка v1.0 от 30.11.2026 сопоставила изменения закрытой фазы с текущими регрессиями и результатами интеграции. Исходная дата и пользовательские результаты относятся к первоначальной приёмке. [Итоговый аудит](../../v1.0-MILESTONE-AUDIT.md)
