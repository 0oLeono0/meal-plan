import { useEffect, useState } from 'react';
import { NUTRITION_REMINDER_DELAY, readReminderUntil, storeReminderUntil } from '../../adapters/nutritionReminder';
import { Button } from '../../shared/ui';

export function useNutritionReminder() {
  const [until, setUntil] = useState(() => readReminderUntil(Date.now()));
  useEffect(() => {
    if (!until) return;
    const timer = window.setTimeout(() => setUntil(0), Math.max(0, until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [until]);
  function dismiss() {
    const deadline = Date.now() + NUTRITION_REMINDER_DELAY;
    setUntil(deadline);
    storeReminderUntil(deadline);
    document.getElementById('menu-title')?.focus();
  }
  return { hidden: until !== 0, dismiss };
}

export function NutritionReminder({ onOpen, onDismiss }: {
  onOpen(): void;
  onDismiss(): void;
}) {
  return <section className="nutrition-reminder" aria-label="Профиль питания">
    <Button className="nutrition-reminder-open" aria-label="Заполните профиль питания · Норма КБЖУ" onClick={onOpen}>
      <span className="nutrition-reminder-full">Заполните профиль питания</span>
      <span className="nutrition-reminder-short" aria-hidden="true">Норма<br />КБЖУ</span>
    </Button>
    <Button className="nutrition-reminder-close" aria-label="Скрыть напоминание на 7 дней" onClick={onDismiss}>
      <span aria-hidden="true">×</span>
    </Button>
  </section>;
}
