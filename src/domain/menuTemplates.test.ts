import { expect, test } from 'vitest';
import { applyMenuTemplate, menuTemplates } from './menuTemplates';
import { buildAppliedSettings } from './appliedSettings';
import { createDraft, type SettingsDraft } from './settings';

const draft: SettingsDraft = {
  ...createDraft(), step: 4, people: '3', days: '2', budget: '4500', cookingTime: '15',
  restrictions: ['no-fish'], exclusionIds: ['carrot'],
  home: [{ productId: 'rice', quantity: '0,5', unit: 'kg', expiresSoon: true }],
  manualNutrition: { calories: '2000', protein: '90', fat: '70', carbohydrates: '240' },
};

test.each(menuTemplates)('template $id applies through the regular draft without changing other settings', template => {
  const next = applyMenuTemplate(draft, template);
  expect(next).toEqual({ ...draft, ...template.settings, step: 1 });
  expect(next.restrictions).toEqual(['no-fish']);
  expect(next.home).toEqual(draft.home);
  expect(next.manualNutrition).toEqual(draft.manualNutrition);
  expect(buildAppliedSettings(next).status).toBe('applied');
  expect(draft.step).toBe(4);
});
