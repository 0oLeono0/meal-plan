import type { SettingsDraft } from './settings';

type TemplateSettings = Readonly<Partial<Pick<SettingsDraft, 'goal' | 'days' | 'budget'>>>;

export interface MenuTemplate {
  readonly id: string;
  readonly title: string;
  readonly settings: TemplateSettings;
}

export const menuTemplates: readonly MenuTemplate[] = [
  { id: 'weight-loss', title: 'Снижение веса', settings: { goal: 'lose' } },
  { id: 'weight-gain', title: 'Набор массы', settings: { goal: 'gain' } },
  { id: 'budget-week', title: 'Бюджетная неделя', settings: { days: '7', budget: '2000' } },
];

export function applyMenuTemplate(draft: SettingsDraft, template: MenuTemplate): SettingsDraft {
  return { ...draft, ...template.settings, step: 1 };
}
