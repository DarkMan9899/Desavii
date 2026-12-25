/**
 * Phase 1.8 closure: the outbox keeps live sign-up and password-reset links
 * in local files, so a production API refuses to start with it. Same
 * mechanics as `twoFactorKeyProductionGuard.test.js`.
 */

import { describe, test, expect, jest, afterEach } from '@jest/globals';

const CONFIG_MODULE_PATH = '../../../src/config/index.js';
const PRODUCTION_ENV = {
  JWT_ACCESS_SECRET: 'a-real-unique-production-secret-value-123',
  JWT_REFRESH_SECRET: 'another-real-unique-production-secret-456',
  CONNECTOR_CONFIG_ENCRYPTION_KEY: 'a-real-unique-connector-key-789',
  TWO_FACTOR_ENCRYPTION_KEY: 'a-real-unique-two-factor-key-012',
};
const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  jest.resetModules();
});

async function loadConfig(env) {
  process.env = { ...originalEnv, ...PRODUCTION_ENV, ...env };
  jest.resetModules();
  const { default: config } = await import(CONFIG_MODULE_PATH);
  return config;
}

describe('config/index.js — EMAIL_PROVIDER=outbox production guard', () => {
  test('refuses to start in production', async () => {
    await expect(
      loadConfig({ NODE_ENV: 'production', EMAIL_PROVIDER: 'outbox' }),
    ).rejects.toThrow(/EMAIL_PROVIDER=outbox/);
  });

  test('is available in development, in the chosen folder', async () => {
    const config = await loadConfig({
      NODE_ENV: 'development',
      EMAIL_PROVIDER: 'outbox',
      EMAIL_OUTBOX_DIR: 'C:/outbox',
    });
    expect(config.email).toMatchObject({
      provider: 'outbox',
      outbox: { directory: 'C:/outbox' },
    });
  });
});
