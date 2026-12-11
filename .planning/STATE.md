---
gsd_state_version: "1.0"
milestone: v1.15
milestone_name: Календарь меню
status: Awaiting next milestone
last_updated: "2026-12-10T10:58:18.346Z"
last_activity: 2026-12-11
last_activity_desc: Published and verified clearer actions in MealPlan v1.15
state_head: 4287461d511d3e10fb971d75645d7719f3fc4220
progress:
  total_phases: 1
  completed_phases: 1
  total_plans: 1
  completed_plans: 1
  percent: 100
current_phase: 25
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-12-10)

**Core value:** Допустимое меню с прозрачным бюджетом и согласованные покупки с количественным учётом домашних запасов.
**Current focus:** v1.15 с календарём и визуальными поправками опубликована и проверена

## Current Position

Phase: Milestone v1.15 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-12-11 — обновлены кнопки и навигация v1.15, проверена публикация

## Performance Metrics

**Velocity:**
- Total execution plans completed: 62
- Historical active durations for first 7 plans: 76 min (10.9 min/plan).
- Plan 01-08 recorded wall window: 877 min, including overnight usage-limit interruption; exact active duration unknown and excluded from active-time averages.

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 8 | - | - |
| 2 | 10 | - | - |
| 03 | 12 | - | - |
| 03.1 | 8 | - | - |
| 4 | 5 | - | - |
| 05 | 6 | - | - |
| 06 | 3 | - | - |
| 07 | 2 | - | - |
| 10 | 1 | - | - |
| 08 | 1 | - | - |
| 09 | 1 | - | - |
| 16 | 1 | - | - |
| 17 | 1 | - | - |
| 18 | 1 | - | - |
| 19 | 1 | - | - |
| 20 | 1 | - | - |
| 21 | 1 | - | - |
| 22 | 1 | - | - |
| 23 | 1 | - | - |
| 24 | 1 | - | - |
| 25 | 1 | - | - |

**Recent Trend:**
- Last plan: 06-03. Проверены передача списка и сквозной сценарий на production-сборке.
- Trend: Фазы 1–5 и 03.1 приняты. Фаза 6 принята. Фаза 7 открыта.

**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 01 P01 | 12 min | 2 tasks | 10 files |
| Phase 01 P02 | 13 min | 2 tasks | 9 files |
| Phase 01 P03 | 14 min | 2 tasks | 10 files |
| Phase 01 P04 | 11 min | 2 tasks | 9 files |
| Phase 01 P05 | 9 min | 2 tasks | 6 files |
| Phase 01 P07 | 5min | 2 tasks | 18 files |
| Phase 01 P06 | 12 min | 2 tasks | 8 files |
| Phase 01 P08 | 877min | 2 tasks | 8 files |
| Phase 02 P01 | 6min | 2 tasks | 6 files |
| Phase 02 P02 | 8min | 2 tasks | 4 files |
| Phase 02 P03 | 10min | 2 tasks | 4 files |
| Phase 02 P04 | 12min | 2 tasks | 4 files |
| Phase 02 P05 | 10min | 2 tasks | 4 files |
| Phase 02 P06 | 463min wall; active unknown | 2 tasks | 9 files |
| Phase 02 P07 | 13min observed; initial reads not timed | 2 tasks | 8 files |
| Phase 02 P08 | 10min observed; initial reads not timed | 2 tasks | 7 files |
| Phase 02 P09 | 18min observed; initial reads not separately timed | 3 tasks | 8 files |
| Phase 02 P10 | 1379min observed wall through assessment; active unknown | 3 tasks | 15 range files including metadata/assessment |
| Phase 03 P01 | 1398min observed wall; active unknown due to usage-limit interruption | 3 tasks | 11 files |
| Phase 03 P02 | 25 min observed; initial reads not timed | 3 tasks | 10 files |
| Phase 03 P03 | 1324min observed wall; active unknown due to overnight interruption | 3 tasks | 9 files |
| Phase 03 P04 | 12min observed | 2 tasks | 9 files |
| Phase 03 P07 | 1300min wall; active unknown; resumed8min | 3 tasks | 16 files |
| Phase 03 P08 | 12min observed; initial reads not timed | 3 tasks | 16 files |
| Phase 03 P10 | 28min observed wall; initial reads untimed; interruption included | 2 tasks | 10 files |
| Phase 03 P09 | 18min observed; initial reads not separately timed | 3 tasks | 17 files |
| Phase 03 P11 | 1194min wall; active unknown; resumed27min | 3 tasks | 10 files |
| Phase 03 P12 | 1510min wall; active unknown; resumed25min | 2 tasks | 18 files |
| Phase 03.1 P01 | 30min | 3 tasks | 23 files |
| Phase 03.1 P02 | 19min | 2 tasks | 19 files |
| Phase 03.1 P03 | 1166min wall; interruption included; active unknown | 2 tasks | 11 files |
| Phase 03.1 P04 | 18min | 2 tasks | 18 files |
| Phase 03.1 P05 | 21min observed; initial reads unrecorded | 2 tasks | 7 files |
| Phase 03.1 P06 | 4days wall;22min resumed observed; active unknown | 2 tasks | 15 files |
| Phase 03.1 P07 | 27min observed; initial reads untimed | 2 tasks | 25 files |

## Accumulated Context

### Decisions

Полный журнал — PROJECT.md и SUMMARY; распределение C/Q — ROADMAP.md.

- Phase 1 принята: гостевой мастер и версия draft отдельно от confirmed settings и глобального pantry; retry без редактирования восстанавливает сохранённый снимок без перезаписи.
- C-04: ручная норма person-day — P0/WIZ-09; автоматический калькулятор — P1/NEXT-10, формула не выдумывается.
- Точный бюджет ≥500 — источник истины; slider — отдельная проекция, а не скрытое ограничение суммы.
- Products — стабильные names-only IDs и raw количества; H9 принимает добавление выбором результата без отдельной кнопки.
- Автоматизированные результаты и пользовательские pass H1–H9 записаны раздельно; весь P0 ещё не завершён.
- [Phase 02]: Exact source decimals use normalized BigInt rationals and bounded string JSON codec; unknown price/safety remain explicit in the USDA tracer.
- [Phase 02]: Applied settings use exact raw strings and detached snapshots; local date-only plan instances and canonical generation contracts are validated independently of later price/safety projection.
- [Phase 02]: Whole-period projection spends pantry once and preserves exact nutrients; canonical period/day product rows and exact/displayed budget checks serve shared presentation.
- [Phase 02]: Bounded deterministic search uses explicit safety evidence and shared pantry-budget projection; incomplete search never proves impossibility. Local generation yields macrotasks and enforces cancellation/30s timeout.
- [Phase 02]: Validated active snapshots use recomputed projections and final guarded serialized writes; memory-only retry never repeats search; active revision advances only upon installation.
- [Phase 02]: Source-gated twelve-profile plant-based corpus has52 original recipes and real28-slot default proof; nutrition adequacy is not claimed. Source scopes and unknown safety remain explicit.
- [Phase 02]: Real source-gated wizard and quick start promote only a whole guarded saved active plan; editable draft stays independent, skip retains constraints and stock.
- [Phase 02]: Menu and shopping share one saved projection and PlanSummary; missing rows retain dated instance sources, pantry coverage is whole-period once, unknown categories use Map fallback.
- [Phase 02]: Phase1 invariants remain asserted through real submit; native summary shares navigation scroll margins and actual sequential Tab recovery is verified. Synthetic operation and data ports remain test-only.
- [Phase 02]: Orchestrator auto-mode approved only continuing independent phase checks after plain-HTML WebKit reproduction (45777d6). Two failed native linkTab cases remain manual-unverified; no user pass or phase completion.
- [Phase 03]: Retain semantic top3 in one bounded search; output exclusions preserve transitions and hard gates
- [Phase 03]: Selection and shortage cardinality publish only after saved acknowledgement; reloading its base cancels selection ownership
- [Phase 03]: Append preserves exact saved inputs and prior identities; only saved acknowledgement installs its merged candidate
- [Phase 03]: Reuse independently validated immutable bundles in frozen controller snapshots; metadata remains bounded without widening trust limits at cap12
- [Phase 03]: Recipe routes require exact active triple; canonical ingredient allocation feeds recipe and aggregate shopping without double stock subtraction
- [Phase 03]: Cap12 validates full envelope and reuses only detached deeply frozen plan/projections without widening trust limits
- [Phase 03]: Local recipe media stays outside factual catalog and persisted snapshots; original sample hash verified, fresh included-tool rice illustration records actual invocation; remaining51assets pending.
- [Phase 03]: Preserve ten accepted images across usage interruption; generate only the two missing outputs; batch03 complete12 and total37/52, shared requirements pending
- [Phase 03]: Exact source ingredients and final textures govern batch04 generation and visual acceptance;12new native images,total49/52,previous37preserved;shared requirements pending
- [Phase 03]: Validated URL day/mode and exact instance projection drive semantic actual-date menu/cards;1280grid independent from1200nav;baseline cancellationfocus remains WINDOWS23 for03-11
- [Phase 03]: Current52 actualPNG/provenance and noexternal52localhero decode verified; fullnetworkoffline no-cache unsupported; Phase03.1 requires separate catalog-aware gate
- [Phase 03]: Route-bound cancellation focus and keyboard-only panel scroll preserve native pointer links; real quota recovery24/24, seed15/15, recipes23/24 with WindowsWebKitTab limitation; next03-12 and shared requirements Pending
- [Phase 03]: Preserve acknowledged succeeded navigation and stable initiator focus; explicit keyboard scroll uses existing sticky margins with pointer guard.
- [Phase 03]: Retain initial960 failure report separately from scoped60pass; nativeWebKit15/16/24/25 and human26 remain open; shared requirements and phase acceptance pending.
- [Phase 03.1]: Решение пользователя10.11.2026 допускает явно размеченные ориентировочные цены и КБЖУ с обоснованным базисом. Если нужна география новых оценок, целевой город Санкт-Петербург. Источники сохраняются в данных, UI показывает краткую сноску и Как считаем.
- [Phase 03.1]: 03.1-01 shipped current56/20 alongside immutable historical52/12; generation dispatch uses compiled release ports and bounded mixed starts, CAT acceptance remains pending.
- [Phase 03.1]: 03.1-02 ships current68/26 alongside immutable issued56 and historical52; label-derived tvorog and separate drained legume IDs preserve sourced basis and pantry units.
- [Phase 03.1]: Current75 preserves issued52/56/68 snapshots. Fish95percent assumption affects estimated edible price only, raw nutrition uses weighed thawed deboned flesh.
- [Phase 03.1]: Final82 preserves issued75 bytes and source facts while52/56/68/75 remain trusted and version-dispatched
- [Phase 03.1]: Raw lean pork USDA168249 uses explicit600RUB/kg estimate from SPb549RUB/kg observation; reviewed D2/D3 durations35/45min
- [Phase 03.1]: Existing current82 bounded search verified by seven-seed independent mixed-week matrix; preserve production implementation and hard limits
- [Phase 03.1]: Media source-version and support versions are separate. Historical aggregate provenance is pinned and all five compiled release manifests resolve local assets.
- [Phase 03.1]: All30new native illustrations and82physicalPNG pass actual hashes, exact5release audits and Chromium decode; preserve52historical assets and first10accepted outputs.

### Pending Todos

Проверить путь от мастера до скачивания по всем критериям P0.

### Blockers/Concerns

- Phase 1: implementation/review fixes и пользовательская UAT 9/9 завершены; отдельная ручная проверка логики CR-01 также закрыта независимым verifier. Q-03 о будущих формулах/роли целей не закрыт.
- Build: upstream react-router MODULE_LEVEL_DIRECTIVE warning; сборка прошла, предупреждение зарегистрировано в WINDOWS.md.
- Phase2–4: source/corpus gate Q-14 пройден для ограниченной версии2026-10-28-1; интегрированные меню/покупки, варианты/отказы и QA остаются воротами.
- C-03 реализован и проверен автоматически. Для фаз 6–7 остаются Q-09/Q-12 (ручные покупки и категории), Q-13 (PDF) и Q-17 (QA).

-52 авторских рецепта содержательно проверены, кухонная/медицинская оценка не заявлена. Цены имеют разные явные scopes, права ограничены фактическим цитированием; неизвестные gluten/lactose/halal исключают запросы. Safari15 принят поH2; это не подменяется автоматическим WebKit.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 261110-m4g | Понятная сноска примерных цен и КБЖУ в меню, покупках и рецептах. Поправка CAT-02 для оценок с обоснованным базисом. | 2026-11-10 | 90dccec | [261110-m4g-ponyatnye-poyasneniya-primernyh-tsen-i-k](./quick/261110-m4g-ponyatnye-poyasneniya-primernyh-tsen-i-k/) |

### Roadmap Evolution

- Phase 03.1 inserted after Phase 3: Обязательное расширение каталога привычных блюд до приёмки MVP; пользователь подтвердил07.11.2026 (URGENT)

## Deferred Items

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| P1 | NEXT-01–NEXT-10 (NEXT-10 по human-confirmed amendment C-04 от 26.10.2026) | После приёмки всего P0 | 2026-10-25 / amendment 2026-10-26 | После v1.0 |
| P2 | Семья/realtime, экономия за период, персонаж, drag-and-drop, свои рецепты, сохранённые приёмы, штрихкоды | Только отдельный запрос | 2026-10-25 | Не назначен |

## Session Continuity

Текущая локальная и опубликованная версия — v1.15 с обновлёнными кнопками и навигацией, сборка `e72f5e6`. [MealPlan](https://mealplan-e26d2.web.app)
Архив — .planning/milestones/v1.15-phases/.

## Operator Next Steps

- v1.15 проверена на Firebase Hosting в мобильных профилях. Можно перейти к следующему этапу. [Отчёт QA](../docs/qa/v1.15.md)
- Выпущены поправки поиска, калькулятора, аккаунта, рабочей копии и календаря по итогам аудита экранов v1.11–v1.15. [Визуальный аудит](../docs/qa/2026-12-10-ui-review-v1.11-v1.15.md)
- На сайте доступны «Вход и аккаунт», прямая замена блюда, «Открыть календарь», «Скачать список» и уточнённые подписи навигации. Переходы и скачивание проверены в мобильных профилях iPhone 13 и Pixel 7. [Отчёт QA](../docs/qa/v1.15.md)
