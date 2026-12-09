import { describe, expect, it } from 'vitest';
import { calculateMaintenanceTarget, type CalculatorInput } from './nutritionCalculator';

const male: CalculatorInput = {
  sex: 'male', activity: 'inactive', age: '35', height: '175', weight: '75', eligible: true,
};
const female: CalculatorInput = { ...male, sex: 'female', height: '165', weight: '65' };

describe('DRI 2023 adult maintenance target', () => {
  it.each([
    [male, 'inactive', '2550', '128', '85', '319'],
    [male, 'low-active', '2800', '140', '93', '350'],
    [male, 'active', '2950', '148', '98', '369'],
    [male, 'very-active', '3250', '163', '108', '406'],
    [female, 'inactive', '2050', '103', '68', '256'],
    [female, 'low-active', '2200', '110', '73', '275'],
    [female, 'active', '2350', '118', '78', '294'],
    [female, 'very-active', '2600', '130', '87', '325'],
  ] as const)('uses the published equation for %j / %s', (profile, activity, calories, protein, fat, carbohydrates) => {
    expect(calculateMaintenanceTarget({ ...profile, activity })).toEqual({
      status: 'ready', target: { calories, protein, fat, carbohydrates },
    });
  });

  it.each([
    ['age', '18'], ['age', '101'], ['age', '35.5'], ['age', ''],
    ['height', '1.75'], ['height', '220.1'], ['height', '1e2'],
    ['weight', '34.9'], ['weight', '250.1'], ['weight', '70,11'], ['weight', 'NaN'],
    ['sex', '__proto__'], ['activity', ''], ['activity', 'toString'],
  ] as const)('rejects invalid %s value %s', (field, value) => {
    const result = calculateMaintenanceTarget({ ...male, [field]: value });
    expect(result).toMatchObject({ status: 'invalid', errors: { [field]: expect.any(String) } });
  });

  it('accepts both decimal separators and the product boundaries', () => {
    for (const profile of [
      { age: '19', height: '120', weight: '35' },
      { age: '100', height: '220', weight: '250' },
    ]) expect(calculateMaintenanceTarget({ ...male, ...profile }).status).toBe('ready');
    const comma = calculateMaintenanceTarget({ ...female, height: '165,2', weight: '65,6' });
    expect(comma.status).toBe('ready');
    expect(comma).toEqual(calculateMaintenanceTarget({ ...female, height: '165.2', weight: '65.6' }));
  });

  it('requires confirming that the adult maintenance estimate applies', () => {
    expect(calculateMaintenanceTarget({ ...male, eligible: false }))
      .toMatchObject({ status: 'invalid', errors: { eligible: expect.any(String) } });
  });
});
