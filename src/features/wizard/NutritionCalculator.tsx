import { useState, type FormEvent } from 'react';
import { activityLevels, calculateMaintenanceTarget, maintenanceSource, type CalculatorInput } from '../../domain/nutritionCalculator';
import type { ManualNutrition } from '../../domain/settings';
import { Button, Field } from '../../shared/ui';

const initialInput: CalculatorInput = { sex: '', age: '', height: '', weight: '', activity: '', eligible: false };
const activityOptions = {
  inactive: { label: 'Низкая', example: 'Повседневные дела, короткие прогулки и работа по дому.' },
  'low-active': { label: 'Небольшая', example: 'Повседневные дела и дополнительно около часа быстрой ходьбы.' },
  active: { label: 'Активная', example: 'Помимо повседневных дел — быстрая ходьба, велосипед и другая умеренная нагрузка.' },
  'very-active': { label: 'Очень активная', example: 'Помимо повседневных дел — длительные тренировки, например велосипед, бег и теннис за день.' },
} as const;
const numberFields = [
  { field: 'age', label: 'Возраст, лет', hint: '19–100 полных лет', inputMode: 'numeric' },
  { field: 'height', label: 'Рост, см', hint: '120–220 см', inputMode: 'decimal' },
  { field: 'weight', label: 'Вес, кг', hint: '35–250 кг', inputMode: 'decimal' },
] as const;

interface CalculatorProps {
  disabled: boolean;
  onApply(target: ManualNutrition): void;
}

export function NutritionCalculatorPanel({ disabled, onApply }: CalculatorProps) {
  const [open, setOpen] = useState(false);
  return <div className="nutrition-calculator-entry">
    <Button disabled={disabled} aria-expanded={open} aria-controls="nutrition-calculator-panel" onClick={() => setOpen(!open)}>
      {open ? 'Свернуть калькулятор' : 'Рассчитать мою норму КБЖУ'}
    </Button>
    <div id="nutrition-calculator-panel" hidden={!open}>
      {open && <NutritionCalculator disabled={disabled} onApply={target => {
        setOpen(false);
        onApply(target);
      }} />}
    </div>
  </div>;
}

function NutritionCalculator({ disabled, onApply }: CalculatorProps) {
  const [input, setInput] = useState(initialInput);
  const [result, setResult] = useState<ReturnType<typeof calculateMaintenanceTarget> | null>(null);
  const errors = result?.status === 'invalid' ? result.errors : {};
  const target = result?.status === 'ready' ? result.target : null;
  const chosenActivity = activityLevels.find(level => level === input.activity);

  function change<K extends keyof CalculatorInput>(field: K, value: CalculatorInput[K]) {
    setInput(previous => ({ ...previous, [field]: value }));
    setResult(null);
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const next = calculateMaintenanceTarget(input);
    setResult(next);
    if (next.status === 'invalid') {
      const field = event.currentTarget.elements.namedItem(Object.keys(next.errors)[0]);
      if (field instanceof HTMLElement) field.focus();
    }
  }

  return <form className="nutrition-calculator grid gap-3" aria-labelledby="nutrition-calculator-title"
    autoComplete="off" noValidate onSubmit={calculate}>
    <h2 id="nutrition-calculator-title">Расчёт для поддержания веса</h2>
    <p id="nutrition-calculator-scope">Для взрослых от 19 лет со стабильным весом. При беременности, грудном вскармливании или лечебной диете введите свою цель вручную.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field id="nutrition-calc-sex" label="Пол для расчёта" error={errors.sex}>
        <select id="nutrition-calc-sex" name="sex" disabled={disabled} value={input.sex}
          aria-invalid={!!errors.sex} aria-describedby={errors.sex ? 'nutrition-calc-sex-error' : undefined}
          onChange={event => change('sex', event.target.value)}>
          <option value="">Выберите</option>
          <option value="female">Женский</option>
          <option value="male">Мужской</option>
        </select>
      </Field>
      {numberFields.map(({ field, label, hint, inputMode }) => {
        const id = `nutrition-calc-${field}`;
        return <Field key={field} id={id} label={label} hint={hint} error={errors[field]}>
          <input id={id} name={field} type="text" inputMode={inputMode} disabled={disabled}
            value={input[field]} aria-invalid={!!errors[field]}
            aria-describedby={`${id}-hint${errors[field] ? ` ${id}-error` : ''}`}
            onChange={event => change(field, event.target.value)} />
        </Field>;
      })}
    </div>
    <Field id="nutrition-calc-activity" label="Активность"
      hint={chosenActivity ? activityOptions[chosenActivity].example : 'Учитывайте нагрузку за весь день, включая работу и бытовые дела.'}
      error={errors.activity}>
      <select id="nutrition-calc-activity" name="activity" disabled={disabled} value={input.activity}
        aria-invalid={!!errors.activity} aria-describedby={`nutrition-calc-activity-hint${errors.activity ? ' nutrition-calc-activity-error' : ''}`}
        onChange={event => change('activity', event.target.value)}>
        <option value="">Выберите уровень</option>
        {activityLevels.map(level => <option key={level} value={level}>{activityOptions[level].label}</option>)}
      </select>
    </Field>
    <div>
      <label className="flex">
        <input type="checkbox" name="eligible" checked={input.eligible} disabled={disabled} aria-invalid={!!errors.eligible}
          aria-describedby={`nutrition-calculator-scope${errors.eligible ? ' nutrition-calc-eligible-error' : ''}`}
          onChange={event => change('eligible', event.target.checked)} />
        Этот расчёт мне подходит
      </label>
      {errors.eligible && <p className="field-error" id="nutrition-calc-eligible-error">{errors.eligible}</p>}
    </div>
    <Button type="submit" disabled={disabled}>Рассчитать</Button>
    <div className="nutrition-calculator-result" role="status" aria-atomic="true">{target && <dl>
      <div><dt>Калории</dt><dd>≈ {target.calories}&nbsp;ккал</dd></div>
      <div><dt>Белки</dt><dd>{target.protein}&nbsp;г</dd></div>
      <div><dt>Жиры</dt><dd>{target.fat}&nbsp;г</dd></div>
      <div><dt>Углеводы</dt><dd>{target.carbohydrates}&nbsp;г</dd></div>
    </dl>}</div>
    {target && <>
      <p>Оценка на человека в день. Доли энергии из белков, жиров и углеводов — 20%, 30% и 50%. Значения можно изменить после применения.</p>
      <Button variant="primary" disabled={disabled} onClick={() => onApply(target)}>Использовать</Button>
    </>}
    <p className="hint"><a href={maintenanceSource} target="_blank" rel="noreferrer">Методика расчёта Health Canada (англ.)</a></p>
  </form>;
}
