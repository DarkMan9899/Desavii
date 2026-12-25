/**
 * Phase 1.8: a production API refuses to start without a real
 * `TWO_FACTOR_ENCRYPTION_KEY` — with the public development value anyone
 * holding a database copy could read every authenticator secret. Same
 * mechanics as `jwtProductionGuard.test.js`.
 */

import { describe, test, expect, jest, afterEach } from '@jest/globals';

const CONFIG_MODULE_PATH = '../../../src/config/index.js';
const PLACEHOLDER = 'dev-only-two-factor-key-change-me';
const PRODUCTION_ENV = {
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'a-real-unique-production-secret-value-123',
  JWT_REFRESH_SECRET: 'another-real-unique-production-secret-456',
  CONNECTOR_CONFIG_ENCRYPTION_KEY: 'a-real-unique-connector-key-789',
  EMAIL_PROVIDER: 'console',
};
const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  jest.resetModules();
});

async function loadProductionConfig(twoFactorKey) {
  process.env = {
    ...originalEnv,
    ...PRODUCTION_ENV,
    TWO_FACTOR_ENCRYPTION_KEY: twoFactorKey,
  };
  jest.resetModules();
  return import(CONFIG_MODULE_PATH);
}

describe('config/index.js — TWO_FACTOR_ENCRYPTION_KEY production guard', () => {
  test.each([
    ['missing', ''],
    ['the development placeholder', PLACEHOLDER],
  ])('refuses to start when the key is %s', async (_case, key) => {
    await expect(loadProductionConfig(key)).rejects.toThrow(
      /TWO_FACTOR_ENCRYPTION_KEY/,
    );
  });

  test('starts with a real key', async () => {
    const { default: config } = await loadProductionConfig('a-real-key-012');
    expect(config.security.twoFactorEncryptionKey).toBe('a-real-key-012');
  });
});
