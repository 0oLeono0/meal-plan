import { add, decimal, divide, multiply, rational, roundHalfUp } from './quantities';
import type { ManualNutrition, TargetSource } from './settings';

export const maintenanceFormulaVersion = 'dri-2023-adult-maintenance-v1';
export const maintenanceSource = 'https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html';
export const activityLevels = ['inactive', 'low-active', 'active', 'very-active'] as const;
type Activity = typeof activityLevels[number];

export function isMaintenanceEstimate(source: TargetSource): boolean {
  return source.kind === 'calculated' && source.formulaVersion === maintenanceFormulaVersion;
}

export interface CalculatorInput {
  sex: string;
  age: string;
  height: string;
  weight: string;
  activity: string;
  eligible: boolean;
}

type CalculatorResult = { status: 'invalid'; errors: Partial<Record<keyof CalculatorInput, string>> }
  | { status: 'ready'; target: ManualNutrition };

// Each equation is a constant plus coefficients for age in years, height in cm and weight in kg.
const equations = {
  male: {
    inactive: ['753.07', '-10.83', '6.50', '14.10'],
    'low-active': ['581.47', '-10.83', '8.30', '14.94'],
    active: ['1004.82', '-10.83', '6.52', '15.91'],
    'very-active': ['-517.88', '-10.83', '15.61', '19.11'],
  },
  female: {
    inactive: ['584.90', '-7.01', '5.72', '11.71'],
    'low-active': ['575.77', '-7.01', '6.60', '12.14'],
    active: ['710.25', '-7.01', '6.54', '12.34'],
    'very-active': ['511.83', '-7.01', '9.07', '12.56'],
  },
} as const satisfies Record<'male' | 'female', Record<Activity, readonly [string, string, string, string]>>;

function readNumber(raw: string, min: number, max: number, whole = false) {
  const text = raw.trim();
  const format = whole ? /^\d{1,3}$/ : /^\d{1,3}(?:[.,]\d)?$/;
  if (!format.test(text)) return null;
  const normalized = text.replace(',', '.');
  const number = Number(normalized);
  return number >= min && number <= max ? decimal(normalized) : null;
}

export function calculateMaintenanceTarget(input: CalculatorInput): CalculatorResult {
  const sex = input.sex === 'male' || input.sex === 'female' ? input.sex : null;
  const activity = activityLevels.find(level => level === input.activity);
  const age = readNumber(input.age, 19, 100, true);
  const height = readNumber(input.height, 120, 220);
  const weight = readNumber(input.weight, 35, 250);
  if (!sex || !age || !height || !weight || !activity || !input.eligible) {
    const errors: Extract<CalculatorResult, { status: 'invalid' }>['errors'] = {};
    if (!sex) errors.sex = 'Выберите пол для формулы';
    if (!age) errors.age = 'Укажите возраст от 19 до 100 полных лет';
    if (!height) errors.height = 'Укажите рост от 120 до 220 см, до одной цифры после запятой';
    if (!weight) errors.weight = 'Укажите вес от 35 до 250 кг, до одной цифры после запятой';
    if (!activity) errors.activity = 'Выберите уровень активности';
    if (!input.eligible) errors.eligible = 'Подтвердите, что расчёт вам подходит, или введите цель вручную';
    return { status: 'invalid', errors };
  }

  const [constant, ageFactor, heightFactor, weightFactor] = equations[sex][activity];
  const energy = add(add(decimal(constant), multiply(decimal(ageFactor), age)),
    add(multiply(decimal(heightFactor), height), multiply(decimal(weightFactor), weight)));
  const calories = roundHalfUp(divide(energy, rational(50n))) * 50n;
  if (calories <= 0n) {
    return { status: 'invalid', errors: { weight: 'Не удалось рассчитать ориентир. Проверьте рост и вес' } };
  }
  function grams(percent: bigint, caloriesPerGram: bigint) {
    return String(roundHalfUp(rational(calories * percent, 100n * caloriesPerGram)));
  }
  return { status: 'ready', target: {
    calories: String(calories),
    protein: grams(20n, 4n),
    fat: grams(30n, 9n),
    carbohydrates: grams(50n, 4n),
  } };
}
