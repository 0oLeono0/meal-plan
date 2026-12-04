import { createDraft, isSettingsDraft, validateStep, type SettingsDraft, type StepErrors } from './settings';

export type ProfilePreferences = Pick<SettingsDraft, 'people' | 'budget' | 'cookingTime' | 'restrictions' | 'exclusionIds'>;

export function profileFromDraft({ people, budget, cookingTime, restrictions, exclusionIds }: SettingsDraft): ProfilePreferences {
  return { people, budget, cookingTime, restrictions: [...restrictions], exclusionIds: [...exclusionIds] };
}

export function applyProfile(draft: SettingsDraft, profile: ProfilePreferences): SettingsDraft {
  return {
    ...draft, people: profile.people, budget: profile.budget, cookingTime: profile.cookingTime,
    restrictions: [...profile.restrictions], exclusionIds: [...profile.exclusionIds],
  };
}

export function validateProfile(profile: ProfilePreferences): StepErrors {
  const draft = applyProfile(createDraft(), profile);
  return { ...validateStep(draft, 1), ...validateStep(draft, 2), ...validateStep(draft, 3) };
}

export function parseProfile(value: unknown): ProfilePreferences | null {
  if (typeof value !== 'object' || value === null ||
    !('people' in value && 'budget' in value && 'cookingTime' in value && 'restrictions' in value && 'exclusionIds' in value)) return null;
  const { people, budget, cookingTime, restrictions, exclusionIds } = value;
  const draft = { ...createDraft(), people, budget, cookingTime, restrictions, exclusionIds };
  if (!isSettingsDraft(draft)) return null;
  const profile = profileFromDraft(draft);
  return Object.keys(validateProfile(profile)).length ? null : profile;
}
