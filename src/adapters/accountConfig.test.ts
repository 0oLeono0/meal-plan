import { describe, expect, it } from 'vitest';
import { readAccountConfig } from './accountConfig';

const cloud = {
  apiKey: 'example-api-key', authDomain: 'mealplan-example.firebaseapp.com',
  projectId: 'mealplan-example', appId: '1:123:web:example',
};

describe('account configuration', () => {
  it('leaves guest mode enabled without a complete cloud configuration', () => {
    expect(readAccountConfig({}, false, 'meal.example.com')).toBeNull();
    expect(readAccountConfig({ projectId: cloud.projectId }, false, 'meal.example.com')).toBeNull();
    expect(readAccountConfig({ ...cloud, appId: ' ' }, false, 'meal.example.com')).toBeNull();
  });

  it('uses the configured web app for cloud authentication', () => {
    expect(readAccountConfig(cloud, false, 'meal.example.com')).toEqual({ mode: 'cloud', options: cloud });
    expect(readAccountConfig({ ...cloud, authDomain: 'https://mealplan-example.firebaseapp.com' }, false, 'meal.example.com')).toBeNull();
    expect(readAccountConfig({ ...cloud, authDomain: 'mealplan-example.firebaseapp.com/path' }, false, 'meal.example.com')).toBeNull();
  });

  it('allows the demo project only in development on loopback', () => {
    const config = { ...cloud, emulator: 'true' };
    expect(readAccountConfig(config, true, '127.0.0.1')).toMatchObject({
      mode: 'emulator', options: { projectId: 'demo-mealplan', authDomain: '127.0.0.1' },
    });
    expect(readAccountConfig(config, true, 'localhost')).toMatchObject({ mode: 'emulator' });
    expect(readAccountConfig(config, true, 'meal.example.com')).toBeNull();
    expect(readAccountConfig(config, false, '127.0.0.1')).toBeNull();
  });
});
