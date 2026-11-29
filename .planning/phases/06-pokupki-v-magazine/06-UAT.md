---
status: testing
phase: 06-pokupki-v-magazine
source: [06-03-SUMMARY.md, 06-VERIFICATION.md]
started: 2026-11-29T11:17:19.8417262Z
updated: 2026-11-29T11:17:19.8417262Z
---

## Current Test

number: 1
name: Передача актуального списка покупок
expected: |
  В переданном или скопированном тексте видны ручной товар, его количество
  и отметка о покупке.
awaiting: user response

## Tests

### 1. Передача актуального списка покупок

expected: Откройте http://127.0.0.1:4180/shopping. Если меню отсутствует, составьте его. Добавьте ручной товар, отметьте его и нажмите «Поделиться». В системном окне или в скопированном тексте проверьте название, количество и отметку.
result: [pending]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps

[none yet]
