/**
 * TD-096: an email is not lost in an outage of the provider or of Redis, is
 * not sent twice, and is not sent once it is no longer true — on real MySQL,
 * with a provider the test can switch off and a clock it can move.
 */

import { randomUUID } from 'node:crypto';
import {
  describe,
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  jest,
} from '@jest/globals';
import app from '../../../src/app.js';
import { EMAIL_KIND } from '../../../src/core/domain/emailKind.js';
import { hashSecretToken } from '../../../src/core/domain/secretToken.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { AccountSecurityNotifier } from '../../../src/modules/auth/services/accountSecurityNotifier.js';
import { PasswordResetService } from '../../../src/modules/auth/services/passwordResetService.js';
import { MySqlPasswordResetTokenRepository } from '../../../src/modules/auth/repositories/mysqlPasswordResetTokenRepository.js';
import { MySqlEmailDeliveryRepository } from '../../../src/modules/notifications/repositories/mysqlEmailDeliveryRepository.js';
import { MySqlEmailOutboxRepository } from '../../../src/modules/notifications/repositories/mysqlEmailOutboxRepository.js';
import { MySqlNotificationRepository } from '../../../src/modules/notifications/repositories/mysqlNotificationRepository.js';
import { EmailOutboxService } from '../../../src/modules/notifications/services/emailOutboxService.js';
import { NotificationDeliveryService } from '../../../src/modules/notifications/services/notificationDeliveryService.js';
import { registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const ACCEPTED = { delivered: true, provider: 'fake', messageId: 'message-1' };
const UNREACHABLE = {
  delivered: false,
  provider: 'fake',
  error: 'Failed to reach the provider.',
  reason: 'TimeoutError',
  isPermanent: false,
};
const REFUSED = {
  delivered: false,
  provider: 'fake',
  error: 'Invalid `to` field.',
  reason: 'validation_error',
  isPermanent: true,
};

const notifications = new MySqlNotificationRepository();
let user;

/** One API process: its own service objects over the shared database. */
function startProcess({ answer = ACCEPTED, repository, canDeliver } = {}) {
  const emailAdapter = {
    canDeliver: canDeliver ?? true,
    send: jest.fn(async () => answer),
  };
  const errorTracker = { captureException: jest.fn() };
  const outbox = new EmailOutboxService({
    repository: repository ?? new MySqlEmailOutboxRepository(),
    emailDeliveryRepository: new MySqlEmailDeliveryRepository(),
    emailAdapter,
    errorTracker,
  });
  const userService = {
    findById: async () => user,
    findByNormalizedEmail: async () => user,
  };
  const requestDelivery = jest.fn(async () => {});
  return {
    outbox,
    errorTracker,
    requestDelivery,
    send: emailAdapter.send,
    providerAnswers(next) {
      emailAdapter.send.mockImplementation(async () => next);
    },
    delivery: new NotificationDeliveryService({
      notificationRepository: notifications,
      preferenceService: { isChannelEnabled: async () => true },
      userService,
      emailOutboxService: outbox,
      requestDelivery,
      resolveLanguageCode: async () => 'en',
    }),
    notifier: new AccountSecurityNotifier({
      emailOutboxService: outbox,
      resolveLanguageCode: async () => 'en',
    }),
    passwordReset: new PasswordResetService({
      userService,
      passwordResetTokenRepository: new MySqlPasswordResetTokenRepository(),
      accountEmailSender: { assertAvailable: () => {} },
      emailOutboxService: outbox,
      emailSendLimiter: { allow: async () => true },
      auditLogger: { record: async () => {} },
    }),
  };
}

async function rows() {
  const [found] = await getMysqlPool().query(
    'SELECT * FROM email_outbox ORDER BY id',
  );
  return found;
}

async function onlyRow() {
  const found = await rows();
  expect(found).toHaveLength(1);
  return found[0];
}

function createNotification(eventId = randomUUID()) {
  return notifications.create({
    recipientUserId: user.id,
    eventId,
    eventType: 'booking.confirmed',
    categoryCode: 'BOOKING',
    priorityCode: 'HIGH',
    payload: { bookingReference: 'BK-OUTBOX', optionalSelections: [] },
  });
}

async function waitingEmail(process) {
  await process.delivery.dispatch(await createNotification());
  return (await rows()).at(-1).id;
}

function moveClock(ms) {
  jest.setSystemTime(Date.now() + ms);
}

function keysOf({ send }) {
  return send.mock.calls.map(([, , { idempotencyKey }]) => idempotencyKey);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  const email = `outbox-${randomUUID()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: 'Synthetic mountain pass 41',
    firstName: 'Outbox',
    lastName: 'Fixture',
  });
  user = { id: res.body.data.user.id, email, statusCode: 'ACTIVE' };
}, 60_000);

beforeEach(async () => {
  await getMysqlPool().query('DELETE FROM email_outbox');
  // Only the clock is moved; timers and the database driver stay real.
  jest.useFakeTimers({
    now: Date.now(),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterEach(() => jest.useRealTimers());

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a provider that is down', () => {
  test('a short failure: the email waits a minute and is then sent once', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    const id = await waitingEmail(api);

    expect(await api.outbox.deliver(id)).toBe('PENDING');
    expect(await onlyRow()).toMatchObject({
      attempts: 1,
      last_error: 'TimeoutError',
      finished_at: null,
    });

    api.providerAnswers(ACCEPTED);
    expect(await api.outbox.deliver(id)).toBeNull();
    expect((await api.outbox.sendDue()).due).toBe(0);

    moveClock(MINUTE_MS);
    expect(await api.outbox.sendDue()).toEqual({ due: 1, sent: 1, expired: 0 });
    expect(await onlyRow()).toMatchObject({
      status: 'SENT',
      attempts: 2,
      provider_message_id: 'message-1',
    });
    moveClock(DAY_MS);
    expect((await api.outbox.sendDue()).due).toBe(0);
    expect(api.send).toHaveBeenCalledTimes(2);

    const [history] = await getMysqlPool().query(
      `SELECT d.status, d.error_message FROM email_deliveries d
         JOIN email_outbox o ON o.notification_id = d.notification_id
        ORDER BY d.id`,
    );
    expect(history).toEqual([
      { status: 'FAILED', error_message: UNREACHABLE.error },
      { status: 'SENT', error_message: null },
    ]);
  });

  test('an outage over a weekend: tried at growing pauses, sent when it ends', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await waitingEmail(api);
    const start = Date.now();
    const triedAt = [];
    api.send.mockImplementation(async () => {
      triedAt.push(Math.round((Date.now() - start) / MINUTE_MS));
      return UNREACHABLE;
    });
    /* eslint-disable no-await-in-loop -- the sweeps follow one another */
    for (let sweeps = 0; sweeps < 60 * 12; sweeps += 1) {
      await api.outbox.sendDue();
      moveClock(5 * MINUTE_MS);
    }
    /* eslint-enable no-await-in-loop */
    // Sweeps five minutes apart: 0, +1→5, +5→10, +15→25, +30→55, +1 h, +3 h, then every 6 h.
    expect(triedAt.slice(0, 9)).toEqual([
      0, 5, 10, 25, 55, 115, 295, 655, 1015,
    ]);
    expect(new Set(keysOf(api)).size).toBe(1);

    api.providerAnswers(ACCEPTED);
    moveClock(6 * HOUR_MS);
    expect((await api.outbox.sendDue()).sent).toBe(1);
    expect((await onlyRow()).status).toBe('SENT');
  });

  test('longer than three days: given up, reported, and not sent afterwards', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    const id = await waitingEmail(api);
    await api.outbox.deliver(id);
    moveClock(3 * DAY_MS);
    api.providerAnswers(ACCEPTED);
    expect(await api.outbox.sendDue()).toEqual({ due: 0, sent: 0, expired: 1 });
    expect((await onlyRow()).status).toBe('EXPIRED');
    expect(api.send).toHaveBeenCalledTimes(1);
  });

  test('the last try before the end is reported as a lost email', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    const id = await waitingEmail(api);
    moveClock(3 * DAY_MS - 1000);
    expect(await api.outbox.deliver(id)).toBe('EXPIRED');
    expect(api.errorTracker.captureException).toHaveBeenCalledTimes(1);
    const [, context] = api.errorTracker.captureException.mock.calls[0];
    expect(JSON.stringify(context)).not.toContain(user.email);
  });

  test('many waiting emails: one try per sweep while it is down, all when it is back', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await waitingEmail(api);
    await waitingEmail(api);
    await waitingEmail(api);
    await api.outbox.sendDue();
    expect(api.send).toHaveBeenCalledTimes(1);

    api.providerAnswers(ACCEPTED);
    moveClock(MINUTE_MS);
    expect(await api.outbox.sendDue()).toMatchObject({ due: 3, sent: 3 });
    expect(new Set(keysOf(api)).size).toBe(3);
  });

  test('no provider configured: the email waits for one', async () => {
    const api = startProcess({ canDeliver: false });
    await waitingEmail(api);
    await api.outbox.sendDue();
    expect(await onlyRow()).toMatchObject({
      status: 'PENDING',
      last_error: 'NO_PROVIDER',
    });
    expect(api.send).not.toHaveBeenCalled();
  });
});

test('a message the provider will never accept is tried once and reported', async () => {
  const api = startProcess({ answer: REFUSED });
  const id = await waitingEmail(api);
  expect(await api.outbox.deliver(id)).toBe('FAILED');
  moveClock(DAY_MS);
  expect((await api.outbox.sendDue()).due).toBe(0);
  expect(api.send).toHaveBeenCalledTimes(1);
  expect(await onlyRow()).toMatchObject({
    status: 'FAILED',
    last_error: 'validation_error',
  });
  expect(api.errorTracker.captureException).toHaveBeenCalledTimes(1);
});

describe('no email twice', () => {
  test('an event published twice makes one email', async () => {
    const api = startProcess();
    const eventId = randomUUID();
    await api.delivery.dispatch(await createNotification(eventId));
    await api.delivery.dispatch(await createNotification(eventId));
    await onlyRow();
    expect(api.requestDelivery).toHaveBeenCalledTimes(1);
  });

  test('two API processes: only one sends it', async () => {
    const first = startProcess();
    const second = startProcess();
    const id = await waitingEmail(first);
    const statuses = await Promise.all([
      first.outbox.deliver(id),
      second.outbox.deliver(id),
      first.outbox.sendDue(),
      second.outbox.sendDue(),
    ]);
    expect(statuses.filter((status) => status === 'SENT').length).toBeLessThan(
      2,
    );
    expect(first.send.mock.calls.length + second.send.mock.calls.length).toBe(
      1,
    );
  });

  test('a process that dies right after sending: the next try carries the same key', async () => {
    const repository = new MySqlEmailOutboxRepository();
    repository.finish = async () => {
      throw new Error('the process died');
    };
    const dying = startProcess({ repository });
    const id = await waitingEmail(dying);
    await expect(dying.outbox.deliver(id)).rejects.toThrow('died');

    const restarted = startProcess();
    expect((await restarted.outbox.sendDue()).due).toBe(0);
    moveClock(5 * MINUTE_MS);
    expect((await restarted.outbox.sendDue()).sent).toBe(1);
    expect(keysOf(restarted)).toEqual(keysOf(dying));
  });
});

test('Redis is down and the API restarts: the event succeeds and the email is still sent', async () => {
  const before = startProcess();
  before.requestDelivery.mockRejectedValue(new Error('Redis is down'));
  await expect(waitingEmail(before)).resolves.toEqual(expect.any(Number));
  expect(before.send).not.toHaveBeenCalled();

  const restarted = startProcess();
  expect((await restarted.outbox.sendDue()).sent).toBe(1);
  const [[{ subject }, recipient]] = restarted.send.mock.calls;
  expect(subject).toBe('Booking confirmed');
  expect(recipient).toBe(user.email);
});

test('a security notice survives an outage and tells the time of the change', async () => {
  const api = startProcess({ answer: UNREACHABLE });
  await api.notifier.notify({ user, change: 'PASSWORD_CHANGED' });
  const first = api.send.mock.calls[0][0];

  const restarted = startProcess();
  moveClock(MINUTE_MS);
  expect((await restarted.outbox.sendDue()).sent).toBe(1);
  expect(restarted.send.mock.calls[0][0]).toEqual(first);
  expect(keysOf(restarted)).toEqual(keysOf(api));
});

describe('a password-reset link', () => {
  const LINK = /\/auth\/reset-password\/([\w-]+)/;

  async function requestReset(api) {
    const sends = api.send.mock.calls.length;
    await api.passwordReset.requestPasswordReset({
      email: user.email,
      locale: 'en',
    });
    const deadline = performance.now() + 3000;
    /* eslint-disable no-await-in-loop -- the answer does not wait for the email */
    while (
      api.send.mock.calls.length === sends &&
      performance.now() < deadline
    ) {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    }
    /* eslint-enable no-await-in-loop */
    expect(api.send).toHaveBeenCalledTimes(sends + 1);
    // The state after the try is written a moment after the try itself.
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  }

  function tokensOf({ send }) {
    return send.mock.calls.map(([{ body }]) => body.match(LINK)[1]);
  }

  async function isUsable(token) {
    const [[{ found }]] = await getMysqlPool().query(
      'SELECT COUNT(*) AS found FROM password_reset_tokens WHERE token_hash = ? AND expires_at > ?',
      [hashSecretToken(token), new Date()],
    );
    return found === 1;
  }

  test('is made at each try, lives a full hour from then, and is never stored', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await requestReset(api);
    api.providerAnswers(ACCEPTED);
    moveClock(30 * MINUTE_MS);
    expect((await api.outbox.sendDue()).sent).toBe(1);

    const [first, second] = tokensOf(api);
    expect(second).not.toBe(first);
    expect(await isUsable(first)).toBe(false);
    moveClock(59 * MINUTE_MS);
    expect(await isUsable(second)).toBe(true);
    // Different texts must not share a key: the provider would refuse one.
    const [firstKey, secondKey] = keysOf(api);
    expect(secondKey).not.toBe(firstKey);

    const stored = JSON.stringify(await onlyRow());
    [first, second].forEach((token) => {
      expect(stored).not.toContain(token);
      expect(stored).not.toContain(hashSecretToken(token));
    });
  });

  test('is not sent an hour after it was asked for', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await requestReset(api);
    api.providerAnswers(ACCEPTED);
    moveClock(HOUR_MS);
    expect(await api.outbox.sendDue()).toEqual({ due: 0, sent: 0, expired: 1 });
  });

  test('asked for again: only the newer request is still sent', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await requestReset(api);
    api.providerAnswers(ACCEPTED);
    await requestReset(api);
    moveClock(30 * MINUTE_MS);
    expect((await api.outbox.sendDue()).due).toBe(0);
    expect((await rows()).map(({ status }) => status)).toEqual([
      'OBSOLETE',
      'SENT',
    ]);
  });

  test('is not sent to an account suspended in the meantime', async () => {
    const api = startProcess({ answer: UNREACHABLE });
    await requestReset(api);
    const active = user;
    user = { ...active, statusCode: 'SUSPENDED' };
    moveClock(MINUTE_MS);
    await api.outbox.sendDue();
    user = active;
    expect(api.send).toHaveBeenCalledTimes(1);
    expect((await onlyRow()).status).toBe('OBSOLETE');
  });
});

test('finished emails are removed after thirty days, waiting ones are not', async () => {
  const api = startProcess();
  await waitingEmail(api);
  await api.outbox.sendDue();
  await waitingEmail(api);
  expect(await api.outbox.deleteOld()).toBe(0);
  moveClock(30 * DAY_MS);
  expect(await api.outbox.deleteOld()).toBe(1);
  expect((await onlyRow()).status).toBe('PENDING');
});

test('every kind of email has a text', () => {
  const kinds = [];
  const outbox = { registerComposer: (kind) => kinds.push(kind) };
  [
    NotificationDeliveryService,
    AccountSecurityNotifier,
    PasswordResetService,
  ].forEach((Service) => new Service({ emailOutboxService: outbox }));
  expect(kinds.sort()).toEqual(Object.values(EMAIL_KIND).sort());
});
