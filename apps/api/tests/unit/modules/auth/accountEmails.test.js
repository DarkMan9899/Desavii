/**
 * Phase 1.8 closure: account emails are never claimed when they cannot be
 * sent, and one address receives only a few of them per hour. TD-086: a
 * security notice never fails the change it reports.
 */

import { describe, test, expect, jest } from '@jest/globals';
import { AccountEmailSender } from '../../../../src/modules/auth/services/accountEmailSender.js';
import { AccountSecurityNotifier } from '../../../../src/modules/auth/services/accountSecurityNotifier.js';
import {
  EMAIL_PURPOSE,
  EmailSendLimiter,
} from '../../../../src/modules/auth/services/emailSendLimiter.js';
import { ConsoleEmailProvider } from '../../../../src/modules/notifications/channels/consoleEmailProvider.js';
import { ResendEmailProvider } from '../../../../src/modules/notifications/channels/resendEmailProvider.js';

const EMAIL = {
  template: 'auth.registration_confirm',
  paths: { confirmUrl: '/auth/verify-email/link-token' },
  locale: 'ru',
  recipient: 'ani@example.test',
};
const EMAILS_PER_HOUR = 5;
const SECONDS_PER_HOUR = 3600;

describe('AccountEmailSender', () => {
  test('puts the link of the chosen language into the message', async () => {
    const emailAdapter = {
      canDeliver: true,
      send: jest.fn().mockResolvedValue({ delivered: true }),
    };
    await new AccountEmailSender({ emailAdapter }).send(EMAIL);
    const [{ body }, recipient] = emailAdapter.send.mock.calls[0];
    expect(recipient).toBe(EMAIL.recipient);
    expect(body).toMatch(
      /https?:\/\/[^\s]+\/ru\/auth\/verify-email\/link-token/,
    );
  });

  test('a message the provider did not accept is an error', async () => {
    const emailAdapter = {
      canDeliver: true,
      send: jest.fn().mockResolvedValue({ delivered: false, error: 'refused' }),
    };
    await expect(
      new AccountEmailSender({ emailAdapter }).send(EMAIL),
    ).rejects.toMatchObject({
      code: 'EMAIL_DELIVERY_FAILED',
      httpStatus: 503,
    });
  });

  test('a provider without credentials is refused before anything is written', () => {
    const sender = new AccountEmailSender({
      emailAdapter: new ResendEmailProvider({}),
    });
    expect(() => sender.assertAvailable()).toThrow(
      expect.objectContaining({
        code: 'EMAIL_DELIVERY_UNAVAILABLE',
        httpStatus: 503,
      }),
    );
  });

  test('the console provider and a configured one can deliver outside production', () => {
    [
      new ConsoleEmailProvider(),
      new ResendEmailProvider({ apiKey: 'key', fromAddress: 'a@example.test' }),
    ].forEach((emailAdapter) => {
      expect(() =>
        new AccountEmailSender({ emailAdapter }).assertAvailable(),
      ).not.toThrow();
    });
  });
});

describe('EmailSendLimiter', () => {
  test('allows five emails per address and hour', async () => {
    let count = 0;
    const redis = {
      incr: jest.fn(async () => {
        count += 1;
        return count;
      }),
      expire: jest.fn(),
    };
    const limiter = new EmailSendLimiter({
      purpose: EMAIL_PURPOSE.VERIFICATION,
      redis,
    });
    const answers = [];
    for (let sent = 0; sent <= EMAILS_PER_HOUR; sent += 1) {
      // eslint-disable-next-line no-await-in-loop -- the count is consecutive
      answers.push(await limiter.allow('ani@example.test'));
    }
    expect(answers).toEqual([...Array(EMAILS_PER_HOUR).fill(true), false]);
    expect(redis.expire).toHaveBeenCalledTimes(1);
    expect(redis.expire).toHaveBeenCalledWith(
      expect.stringContaining('ani@example.test'),
      SECONDS_PER_HOUR,
    );
  });

  test('a Redis outage does not stop registration', async () => {
    const redis = { incr: jest.fn().mockRejectedValue(new Error('down')) };
    const limiter = new EmailSendLimiter({
      purpose: EMAIL_PURPOSE.PASSWORD_RESET,
      redis,
    });
    await expect(limiter.allow('ani@example.test')).resolves.toBe(true);
  });

  test('each purpose has its own count', async () => {
    const redis = { incr: jest.fn().mockResolvedValue(1), expire: jest.fn() };
    await Promise.all(
      Object.values(EMAIL_PURPOSE).map((purpose) =>
        new EmailSendLimiter({ purpose, redis }).allow('ani@example.test'),
      ),
    );
    const keys = redis.incr.mock.calls.map(([key]) => key);
    expect(new Set(keys).size).toBe(Object.values(EMAIL_PURPOSE).length);
  });
});

describe('AccountSecurityNotifier', () => {
  const USER = { id: 7, email: 'ani@example.test', preferredLanguageId: null };

  function buildNotifier(outboxOverrides = {}) {
    const emailOutboxService = {
      registerComposer: jest.fn(),
      enqueue: jest.fn().mockResolvedValue(1),
      deliver: jest.fn().mockResolvedValue('SENT'),
      ...outboxOverrides,
    };
    const notifier = new AccountSecurityNotifier({
      emailOutboxService,
      resolveLanguageCode: async (id) => (id ? 'ru' : 'en'),
    });
    const [[, compose]] = emailOutboxService.registerComposer.mock.calls;
    return { notifier, emailOutboxService, compose };
  }

  test.each([
    ['the profile language first', 3, 'hy', '/ru/'],
    ['the request language without one', null, 'hy', '/hy/'],
    ['the default language without either', null, null, '/en/'],
  ])('uses %s', async (_, preferredLanguageId, locale, expected) => {
    const { notifier, emailOutboxService, compose } = buildNotifier();
    await notifier.notify({
      user: { ...USER, preferredLanguageId },
      change: 'PASSWORD_CHANGED',
      locale,
    });
    const [[email]] = emailOutboxService.enqueue.mock.calls;
    expect(email.recipientEmail).toBe(USER.email);
    const { body } = await compose(email);
    expect(body).toContain(`${expected}auth/forgot-password`);
  });

  test.each([
    ['it cannot be stored', 'enqueue'],
    ['it cannot be sent', 'deliver'],
  ])('does not reject when %s', async (_, failing) => {
    const { notifier } = buildNotifier({
      [failing]: jest.fn().mockRejectedValue(new Error('down')),
    });
    await expect(
      notifier.notify({ user: USER, change: 'PASSWORD_CHANGED' }),
    ).resolves.toBeUndefined();
  });
});
