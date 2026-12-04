import { useState } from 'react';
import type { MenuHistoryEntry } from '../../adapters/savedMeals';
import { nutrientKeys, type NutrientKey } from '../../domain/catalog';
import { parseManualTarget } from '../../domain/nutritionTarget';
import { formatDateOnly } from '../../domain/presentation';
import { Field } from '../../shared/ui';

const labels = { calories: 'Калории', protein: 'Белки', fat: 'Жиры', carbohydrates: 'Углеводы' };
const amount = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const norm = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 });
const shortDate = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC',
});

export function NutritionHistory({ entries, currentId }: { entries: MenuHistoryEntry[]; currentId?: string }) {
  const [selectedId, setSelectedId] = useState('');
  const [metric, setMetric] = useState<NutrientKey>('calories');
  const entry = entries.find(item => item.id === selectedId) ?? entries[0];
  if (!entry) return null;

  const days = entry.nutritionDays;
  const target = parseManualTarget(entry.settings.manualNutrition);
  const goal = target.status === 'valid' ? target.target[metric] : null;
  const max = Math.max(1, goal ?? 0, ...(days ?? []).map(day => day[metric]));
  const unit = metric === 'calories' ? 'ккал' : 'г';

  return <section className="card nutrition-history" aria-labelledby="nutrition-chart-title">
    <header>
      <h2 id="nutrition-chart-title">{days ? 'КБЖУ по дням' : 'Среднее за период'}</h2>
      {days && <p className="hint">Расчёт меню на одного человека</p>}
    </header>
    <div className="nutrition-history-controls" data-daily={days !== undefined || undefined}>
      <Field id="nutrition-menu" label="Меню">
        <select id="nutrition-menu" value={entry.id} onChange={event => setSelectedId(event.target.value)}>
          {entries.map((item, index) => {
            const start = shortDate.format(new Date(item.start));
            const date = item.start === item.end ? start : start + ' – ' + shortDate.format(new Date(item.end));
            return <option key={item.id} value={item.id}>{item.id === currentId ? 'Текущее' : 'Архив ' + (index + (currentId ? 0 : 1))} · {date}</option>;
          })}
        </select>
      </Field>
      {days && <Field id="nutrition-metric" label="Показатель">
        <select id="nutrition-metric" value={metric} onChange={event => {
          const value = event.target.value;
          const selected = nutrientKeys.find(key => key === value);
          if (selected) setMetric(selected);
        }}>
          {nutrientKeys.map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select>
      </Field>}
    </div>
    {days ? <div className="nutrition-history-results" aria-live="polite">
      {goal !== null && <p className="nutrition-history-goal">
        <span aria-hidden="true" />Норма из настроек меню · {norm.format(goal)} {unit}
      </p>}
      <ul className="nutrition-history-bars" aria-label={labels[metric] + ' по дням'}>
        {days.map(day => <li key={day.date}>
          <div className="nutrition-history-value">
            <time dateTime={day.date}>{formatDateOnly(day.date)}</time>
            <strong>{amount.format(day[metric])} {unit}</strong>
          </div>
          <div className="nutrition-history-track" aria-hidden="true">
            <span className="nutrition-history-bar" style={{ width: day[metric] / max * 100 + '%' }} />
            {goal !== null && <span className="nutrition-history-mark" style={{ left: goal / max * 100 + '%' }} />}
          </div>
        </li>)}
      </ul>
    </div> : <div className="nutrition-history-average" role="status">
      <p>В среднем на человека в день: <strong>{entry.calories} ккал</strong></p>
      <p className="hint">В этой записи сохранилось только среднее за период.</p>
    </div>}
  </section>;
}
