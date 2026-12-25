/**
 * Emailed sign-up and password-reset links are built from `WEB_APP_URL`. A
 * deployed API that sends real email refuses to start unless they open the
 * web app it serves, over HTTPS. Same mechanics as
 * `emailOutboxProductionGuard.test.js`.
 */

import { describe, test, expect, jest, afterEach } from '@jest/globals';

const CONFIG_MODULE_PATH = '../../../src/config/index.js';
const SITE = 'https://desavii.example';
const DEPLOYED_ENV = {
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'a-real-unique-production-secret-value-123',
  JWT_REFRESH_SECRET: 'another-real-unique-production-secret-456',
  CONNECTOR_CONFIG_ENCRYPTION_KEY: 'a-real-unique-connector-key-789',
  TWO_FACTOR_ENCRYPTION_KEY: 'a-real-unique-two-factor-key-012',
  EMAIL_PROVIDER: 'resend',
  WEB_APP_URL: SITE,
  CORS_ALLOWED_ORIGINS: SITE,
};
const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  jest.resetModules();
});

async function loadConfig(env) {
  process.env = { ...originalEnv, ...DEPLOYED_ENV, ...env };
  jest.resetModules();
  const { default: config } = await import(CONFIG_MODULE_PATH);
  return config;
}

describe('config/index.js — origin of emailed links', () => {
  test.each([
    ['left on localhost', { WEB_APP_URL: 'http://localhost:5173' }],
    ['without https', { WEB_APP_URL: 'http://desavii.example' }],
    ['another site', { WEB_APP_URL: 'https://desavii.other' }],
    [
      'another site on staging',
      { NODE_ENV: 'staging', WEB_APP_URL: 'https://desavii.other' },
    ],
  ])('refuses to start with real email: %s', async (_, env) => {
    await expect(loadConfig(env)).rejects.toThrow(/WEB_APP_URL/);
  });

  test('starts with the web app, and drops a trailing slash or path', async () => {
    const config = await loadConfig({ WEB_APP_URL: `${SITE}/en/` });
    expect(config.webAppUrl).toBe(SITE);
  });

  test.each([
    ['production without real email', { EMAIL_PROVIDER: 'console' }],
    ['development with real email', { NODE_ENV: 'development' }],
  ])('does not concern %s', async (_, env) => {
    const config = await loadConfig({
      WEB_APP_URL: 'http://localhost:5173',
      ...env,
    });
    expect(config.webAppUrl).toBe('http://localhost:5173');
  });
});
