import { formatCount } from '../../domain/presentation';
import { menuTemplates, type MenuTemplate } from '../../domain/menuTemplates';
import { Button } from '../../shared/ui';
import { goalLabels } from './copy';

const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });

export function MenuTemplates({ people, onUse, headingId }: { people: string; onUse(template: MenuTemplate): void; headingId?: string }) {
  const count = /^\d+$/.test(people) ? Number(people) : 0;
  const household = count >= 1 && count <= 10 ? formatCount(count, 'person') : 'на всех';
  const CardHeading = headingId ? 'h2' : 'h3';
  return <section className={headingId ? 'min-w-0' : 'mx-auto mt-8 max-w-[960px] min-w-0'} aria-labelledby={headingId ?? 'menu-templates-title'}>
    {!headingId && <h2 id="menu-templates-title" className="scroll-mt-4" tabIndex={-1}>Готовые настройки</h2>}
    <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
      {menuTemplates.map(template => {
        const { goal, days, budget } = template.settings;
        return <li className="card !m-0 flex min-w-0 flex-col items-start gap-3" key={template.id}>
          <CardHeading className="!m-0 !text-lg font-semibold">{template.title}</CardHeading>
          {goal ? <p className="!m-0">Цель · {goalLabels[goal]}</p> : <div>
            {days && <p className="!m-0">{formatCount(Number(days), 'day')} · {household}</p>}
            {budget && <p className="hint !m-0">{rubles.format(Number(budget))} на весь период</p>}
          </div>}
          <Button className="mt-auto" aria-label={`Использовать «${template.title}»`} onClick={() => onUse(template)}>Использовать</Button>
        </li>;
      })}
    </ul>
  </section>;
}
