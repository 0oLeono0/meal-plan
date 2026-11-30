---
phase: 05-domashnie-zapasy-i-menyu-iz-ostatkov
plan: "06"
subsystem: pantry
tags: [react, accessibility, pantry, playwright, vitest]
requires:
  - phase: "05-05"
    provides: Подбор из остатков и пересчёт после изменения запасов
provides:
  - Сквозная клавиатурная проверка запасов на пяти ширинах в трёх движках
  - Видимый фокус после добавления, редактирования и удаления продуктов
  - Проверка совместимости сохранений, расчётов и production-сборки
affects: [pantry, shopping, "06"]
tech-stack:
  added: []
  patterns: [Фокус после обновления DOM]
key-files:
  created: [docs/qa/phase05-pantry.md, e2e/pantry-availability.spec.ts, e2e/pantry-accessibility.spec.ts]
  modified: [src/features/pantry/PantryPage.tsx, src/shared/ProductCombobox.tsx, e2e/pantry.spec.ts, e2e/navigation.spec.ts]
key-decisions:
  - Перевод фокуса выполняется после обновления DOM. Прокрутка держит поле в видимой области над нижней навигацией.
  - Исторические данные в браузерном тесте загружаются через типизированный импорт JSON.
requirements-completed: []
requirements-covered: [GEN-08, HOME-01, HOME-02, HOME-03]
coverage:
  - id: D1
    description: Запасы можно добавить и отредактировать с клавиатуры на пяти целевых ширинах.
    requirement: HOME-01
    verification:
      - {kind: e2e, ref: 'e2e/pantry.spec.ts#pantry-keyboard saves stock, synchronizes purchases and starts leftovers at 360px', status: pass}
    human_judgment: false
  - id: D2
    description: Покупки отражают сохранённый запас и тот же результат после перезагрузки.
    requirement: HOME-02
    verification:
      - {kind: e2e, ref: 'e2e/pantry.spec.ts#pantry-tracer saves 200 g of the 500 g requirement and buys 300 g after reload', status: pass}
    human_judgment: false
  - id: D3
    description: Понятно, что «Позже» сохраняет блюда, а подбор из остатков предлагает новый набор.
    requirement: HOME-03
    verification: []
    human_judgment: true
    rationale: Автоматизация подтверждает действия и расчёт. Пользователь оценивает понятность выбора.
actuals: {tokens: 16855, tasks: 2, commits: 9}
plan_head_before: b9de850
plan_head_after: 7037e033dbce856400e2fa70f3d5e91c49fbfd5f
completed: 2026-11-27
status: complete
---

# Фаза 5, план 06 — итоговая проверка домашних запасов

После клавиатурного сохранения фокус возвращается к кнопке количества, как только она готова. Контролы остаются видимыми над нижней навигацией. Устаревшее подтверждение удаления отбрасывается, а после прерывания подбора пользователь возвращается на исходный экран с пояснением. При недоступной основе расчёта суммы, зависящие от запасов, скрываются.

## Проверка

- Chromium, Firefox и WebKit прошли по 34 сценария запасов. В том числе проверены пять ширин, длинные названия, окно 320×360 для моделирования reflow и подбор с действующим адаптером.
- Chromium прошёл 16 сценариев правок меню, 6 проверок совместимости и 35 проверок навигации и общих полей. Две проверки доступности данных повторены во всех движках после изменения импорта тестового набора.
- Vitest прошёл 656 тестов в 24 файлах. TypeScript, ESLint и production build прошли. На локальной сборке в Chromium контрольное количество капусты сократилось с 2720 до 2620 г после ввода запаса 100 г и сохранилось после перезагрузки.
- Vite сообщил о размере основного чанка 802,75 кБ. Пользовательская оценка понятности сценария остаётся открытой.

## Проверки до и после

- До исправления в Firefox терялся фокус после сохранения количества, а на узком экране нижняя панель перекрывала поле единицы. После изменения прошёл весь клавиатурный набор 21/21.
- Проверки навигации при удвоенном тексте обновлены для текущей кнопки «Составить меню». В тестах чтения старого меню импорт JSON заменил вызов `node:fs`, недоступный в конфигурации TypeScript проекта.
- Фактические JUnit, логи, снимки и независимые расчёты перечислены в [отчёте QA](../../../docs/qa/phase05-pantry.md).
