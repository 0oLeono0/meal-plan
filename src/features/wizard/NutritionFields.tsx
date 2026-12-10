import { useEffect, useState } from 'react';
import { isMaintenanceEstimate, maintenanceFormulaVersion, maintenanceSource } from '../../domain/nutritionCalculator';
import { nutritionKeys, parseManualTarget } from '../../domain/nutritionTarget';
import type { ManualNutrition } from '../../domain/settings';
import { Button, Field } from '../../shared/ui';
import type { PeopleStepProps } from './PeopleStep';
import { NutritionCalculatorPanel } from './NutritionCalculator';

const labels: Record<keyof ManualNutrition, string> = {
  calories: 'Калории, ккал', protein: 'Белки, г', fat: 'Жиры, г', carbohydrates: 'Углеводы, г',
};

export function NutritionFields({ draft, onChange, errors, disabled = false, focusNutrition }: PeopleStepProps) {
  const result = parseManualTarget(draft.manualNutrition);
  const [expanded, setExpanded] = useState(focusNutrition || result.status !== 'absent');
  useEffect(() => {
    if (!focusNutrition) return;
    const frame = requestAnimationFrame(() => document.getElementById('calories')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusNutrition]);
  // Invalid submit reveals the fields even if the user collapsed the disclosure.
  const open = expanded || !!errors.manualNutrition;
  return <div className="card nutrition-card">
    <Button className="nutrition-toggle" aria-expanded={open} aria-controls="nutrition-fields" disabled={disabled} onClick={() => setExpanded(!open)}>
      Норма КБЖУ
      <svg className="nutrition-chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </Button>
    <p className="hint">На человека в день</p>
    {result.status === 'absent' && <p>Норма не задана</p>}
    {result.status === 'invalid' && !errors.manualNutrition && !nutritionKeys.some(key => errors[key]) && <p>Норма заполнена не полностью или содержит ошибку</p>}
    {result.status === 'valid' && <p>{draft.targetSource.kind === 'manual' ? 'Введено вручную' : 'Сохранённая норма из расчёта'}</p>}
    {result.status === 'valid' && draft.goal !== 'maintain' && isMaintenanceEstimate(draft.targetSource)
      && <p>Сохранённый ориентир рассчитан для поддержания веса.</p>}
    <div id="nutrition-fields" hidden={!open}>
      {draft.goal !== 'maintain' && <p>Для этой цели укажите значения вручную.</p>}
      <div className="nutrition-field-grid">
        {nutritionKeys.map(key => {
          const error = errors[key];
          const sharedError = error && errors.manualNutrition && !draft.manualNutrition[key].trim();
          return <Field key={key} id={key} label={labels[key]} error={sharedError ? undefined : error}>
            <input id={key} name={key} type="text" inputMode="decimal" autoComplete="off" value={draft.manualNutrition[key]} disabled={disabled} aria-invalid={!!error} aria-describedby={sharedError ? 'nutrition-error' : error ? `${key}-error` : undefined} onChange={event => onChange({ type: 'manualNutrition', field: key, value: event.target.value })} />
          </Field>;
        })}
      </div>
      {errors.manualNutrition && <p className="field-error" id="nutrition-error">{errors.manualNutrition}</p>}
      <Button className="nutrition-clear" disabled={disabled || result.status === 'absent'} onClick={() => onChange({ type: 'clearManualNutrition' })}>Очистить норму</Button>
      {open && draft.goal === 'maintain' && <NutritionCalculatorPanel disabled={disabled} onApply={value => {
        onChange({ type: 'calculatedNutrition', value, formulaVersion: maintenanceFormulaVersion, sourceRef: maintenanceSource });
        document.getElementById('calories')?.focus();
      }} />}
    </div>
    <p className="hint">Планирование питания не является медицинской рекомендацией</p>
  </div>;
}
