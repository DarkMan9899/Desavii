import { beforeEach, describe, test, expect, jest } from '@jest/globals';

const config = { isProduction: false };
const info = jest.fn();

jest.unstable_mockModule('../../../../src/config/index.js', () => ({
  default: config,
}));
jest.unstable_mockModule('../../../../src/logging/logger.js', () => ({
  getModuleLogger: () => ({ info }),
}));

const { ConsoleEmailProvider } =
  await import('../../../../src/modules/notifications/channels/consoleEmailProvider.js');

const MESSAGE = { subject: 'Hi', body: 'Open https://example.test/reset/abc' };
const RECIPIENT = 'traveler@example.com';

describe('ConsoleEmailProvider', () => {
  beforeEach(() => {
    info.mockClear();
    config.isProduction = false;
  });

  test('reports a delivered result without contacting any external service', async () => {
    const result = await new ConsoleEmailProvider().send(MESSAGE, RECIPIENT);
    expect(result).toEqual({ delivered: true, provider: 'console' });
  });

  test('logs the whole message outside production', async () => {
    await new ConsoleEmailProvider().send(MESSAGE, RECIPIENT);
    expect(info.mock.calls[0][0]).toEqual({
      recipientEmail: RECIPIENT,
      ...MESSAGE,
    });
  });

  test('never logs the body in production, where it could hold a reset link', async () => {
    config.isProduction = true;
    await new ConsoleEmailProvider().send(MESSAGE, RECIPIENT);
    expect(info.mock.calls[0][0]).toEqual({
      recipientEmail: RECIPIENT,
      subject: MESSAGE.subject,
    });
  });

  test('says it can deliver only outside production, where nobody reads the log for a link', () => {
    expect(new ConsoleEmailProvider().canDeliver).toBe(true);
    config.isProduction = true;
    expect(new ConsoleEmailProvider().canDeliver).toBe(false);
  });
});
