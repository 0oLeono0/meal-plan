import { formatCount } from '../../domain/presentation';
import { menuTemplates, type MenuTemplate } from '../../domain/menuTemplates';
import { Button } from '../../shared/ui';
import { goalLabels } from './copy';

const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });

export function MenuTemplates({ people, onUse }: { people: string; onUse(template: MenuTemplate): void }) {
  const count = /^\d+$/.test(people) ? Number(people) : 0;
  const household = count >= 1 && count <= 10 ? `на ${formatCount(count, 'person')}` : 'на всех';
  return <section className="mx-auto mt-8 max-w-[960px] min-w-0" aria-labelledby="menu-templates-title">
    <h2 id="menu-templates-title">Готовые настройки</h2>
    <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
      {menuTemplates.map(template => {
        const { goal, days, budget } = template.settings;
        return <li className="card !m-0 flex min-w-0 flex-col items-start gap-3" key={template.id}>
          <h3 className="m-0 text-lg font-semibold">{template.title}</h3>
          <p className="!m-0">
            {goal ? <>Цель · {goalLabels[goal]}</> : <>
              {days && formatCount(Number(days), 'day')}
              {budget && <> · {rubles.format(Number(budget))} {household} на весь период</>}
            </>}
          </p>
          <Button className="mt-auto" aria-label={`Использовать «${template.title}»`} onClick={() => onUse(template)}>Использовать</Button>
        </li>;
      })}
    </ul>
  </section>;
}
