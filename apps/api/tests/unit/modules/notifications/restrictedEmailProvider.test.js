/**
 * Real email outside production reaches only people who agreed to it, and
 * an automated test reaches nobody, whatever the local settings say.
 */

import { describe, test, expect, jest, afterEach } from '@jest/globals';
import { RestrictedEmailProvider } from '../../../../src/modules/notifications/channels/restrictedEmailProvider.js';

const EMAIL = { subject: 'Subject', body: 'Body' };
const OPTIONS = { idempotencyKey: 'key-1' };
const ALLOWED = 'owner@example.test';
// Loading the whole module afresh, with its queue library, takes a while.
const MODULE_LOAD_TIMEOUT_MS = 30_000;

function buildProvider() {
  const provider = {
    canDeliver: true,
    send: jest.fn().mockResolvedValue({ delivered: true, provider: 'resend' }),
  };
  const heldBy = {
    send: jest.fn().mockResolvedValue({ delivered: true, provider: 'outbox' }),
  };
  return {
    provider,
    heldBy,
    restricted: new RestrictedEmailProvider({
      provider,
      heldBy,
      allowedRecipients: [ALLOWED],
    }),
  };
}

describe('RestrictedEmailProvider', () => {
  test.each([[ALLOWED], [' Owner@Example.test ']])(
    'sends for real to an allowed address (%s)',
    async (recipient) => {
      const { restricted, provider, heldBy } = buildProvider();
      const result = await restricted.send(EMAIL, recipient, OPTIONS);
      expect(result.provider).toBe('resend');
      expect(provider.send).toHaveBeenCalledWith(EMAIL, recipient, OPTIONS);
      expect(heldBy.send).not.toHaveBeenCalled();
    },
  );

  test.each([
    ['customer@example.test'],
    ['owner+tag@example.test'],
    ['owner@example.test.example.org'],
  ])('keeps a message for anybody else (%s)', async (recipient) => {
    const { restricted, provider, heldBy } = buildProvider();
    const result = await restricted.send(EMAIL, recipient, OPTIONS);
    expect(result).toEqual({ delivered: true, provider: 'outbox' });
    expect(heldBy.send).toHaveBeenCalledWith(EMAIL, recipient, OPTIONS);
    expect(provider.send).not.toHaveBeenCalled();
  });

  test('can deliver only when the real provider can', () => {
    const { provider, restricted } = buildProvider();
    expect(restricted.canDeliver).toBe(true);
    provider.canDeliver = false;
    expect(restricted.canDeliver).toBe(false);
  });
});

describe('the provider chosen with real Resend settings', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
    jest.resetModules();
  });

  async function chooseProvider(env) {
    jest.resetModules();
    Object.assign(process.env, {
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 'synthetic-key',
      RESEND_FROM_ADDRESS: 'Desavii <info@example.test>',
      EMAIL_ALLOWED_RECIPIENTS: `someone@example.test, ${ALLOWED.toUpperCase()}`,
      ...env,
    });
    const { createEmailAdapter } =
      await import('../../../../src/modules/notifications/module.container.js');
    const network = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'message-1' })));
    return { adapter: createEmailAdapter(), network };
  }

  test(
    'development: the listed address only',
    async () => {
      const { adapter, network } = await chooseProvider({
        NODE_ENV: 'development',
      });
      expect((await adapter.send(EMAIL, ALLOWED)).provider).toBe('resend');
      expect((await adapter.send(EMAIL, 'seed@example.test')).provider).toBe(
        'outbox',
      );
      expect(network).toHaveBeenCalledTimes(1);
    },
    MODULE_LOAD_TIMEOUT_MS,
  );

  test(
    'automated tests: nobody, even a listed address',
    async () => {
      const { adapter, network } = await chooseProvider({ NODE_ENV: 'test' });
      expect((await adapter.send(EMAIL, ALLOWED)).provider).toBe('outbox');
      expect(network).not.toHaveBeenCalled();
    },
    MODULE_LOAD_TIMEOUT_MS,
  );

  test(
    'production: everybody',
    async () => {
      const { adapter, network } = await chooseProvider({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'synthetic-access-secret-for-this-test',
        JWT_REFRESH_SECRET: 'synthetic-refresh-secret-for-this-test',
        CONNECTOR_CONFIG_ENCRYPTION_KEY: 'synthetic-connector-key',
        TWO_FACTOR_ENCRYPTION_KEY: 'synthetic-two-factor-key',
        WEB_APP_URL: 'https://example.test',
        CORS_ALLOWED_ORIGINS: 'https://example.test',
      });
      expect((await adapter.send(EMAIL, 'guest@example.test')).provider).toBe(
        'resend',
      );
      expect(network).toHaveBeenCalledTimes(1);
    },
    MODULE_LOAD_TIMEOUT_MS,
  );
});
