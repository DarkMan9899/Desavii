import { describe, test, expect, jest } from '@jest/globals';
import { ResendEmailProvider } from '../../../../src/modules/notifications/channels/resendEmailProvider.js';

describe('ResendEmailProvider (P0.3)', () => {
  test('isConfigured is false without an apiKey/fromAddress', () => {
    const unconfigured = new ResendEmailProvider({});
    expect(unconfigured.isConfigured).toBe(false);

    const configured = new ResendEmailProvider({
      apiKey: 're_test_x',
      fromAddress: 'no-reply@desavii.com',
    });
    expect(configured.isConfigured).toBe(true);
  });

  test('send() returns a clear, non-throwing failure result when unconfigured — never blocks the caller', async () => {
    const provider = new ResendEmailProvider({});
    const result = await provider.send(
      { subject: 'Hi', body: 'Body' },
      'traveler@example.com',
    );
    expect(result.delivered).toBe(false);
    expect(result.provider).toBe('resend');
    expect(result.error).toMatch(/not configured/i);
  });

  test('send() posts the right payload and reports success on a 2xx response', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email_123' }),
    });
    const provider = new ResendEmailProvider({
      apiKey: 're_test_x',
      fromAddress: 'no-reply@desavii.com',
      fetchImpl,
    });

    const result = await provider.send(
      { subject: 'Booking confirmed', body: 'Your booking BK-1 is confirmed.' },
      'traveler@example.com',
    );

    expect(result).toEqual({
      delivered: true,
      provider: 'resend',
      messageId: 'email_123',
    });
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options.headers.Authorization).toBe('Bearer re_test_x');
    expect(JSON.parse(options.body)).toEqual({
      from: 'no-reply@desavii.com',
      to: ['traveler@example.com'],
      subject: 'Booking confirmed',
      text: 'Your booking BK-1 is confirmed.',
    });
  });

  test('send() reports a non-throwing failure on a non-OK response, never leaking a raw exception', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ message: 'Invalid `to` field.' }),
    });
    const provider = new ResendEmailProvider({
      apiKey: 're_test_x',
      fromAddress: 'no-reply@desavii.com',
      fetchImpl,
    });

    const result = await provider.send(
      { subject: 'Hi', body: 'Body' },
      'not-an-email',
    );
    expect(result.delivered).toBe(false);
    expect(result.provider).toBe('resend');
    expect(result.error).toBe('Invalid `to` field.');
  });

  test('send() reports a non-throwing failure when the network call itself fails', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const provider = new ResendEmailProvider({
      apiKey: 're_test_x',
      fromAddress: 'no-reply@desavii.com',
      fetchImpl,
      retryDelayMs: 0,
    });

    const result = await provider.send(
      { subject: 'Hi', body: 'Body' },
      'traveler@example.com',
    );
    expect(result.delivered).toBe(false);
    expect(result.provider).toBe('resend');
  });

  describe('trying again', () => {
    const accepted = {
      ok: true,
      status: 200,
      json: async () => ({ id: 'm1' }),
    };

    function refused(status, name) {
      return { ok: false, status, json: async () => ({ name, message: name }) };
    }

    async function send(...answers) {
      const fetchImpl = jest.fn();
      answers.forEach((answer) =>
        answer instanceof Error
          ? fetchImpl.mockRejectedValueOnce(answer)
          : fetchImpl.mockResolvedValueOnce(answer),
      );
      const provider = new ResendEmailProvider({
        apiKey: 're_test_x',
        fromAddress: 'no-reply@desavii.com',
        fetchImpl,
        retryDelayMs: 0,
      });
      const result = await provider.send(
        { subject: 'Hi', body: 'Body' },
        'traveler@example.com',
      );
      return { result, requests: fetchImpl.mock.calls.map(([, req]) => req) };
    }

    test.each([
      ['a server error', refused(500, 'application_error')],
      ['the per-second limit', refused(429, 'rate_limit_exceeded')],
      [
        'an unfinished earlier try',
        refused(409, 'concurrent_idempotent_requests'),
      ],
      ['no answer', new Error('ECONNRESET')],
    ])('after %s, with the same key and message', async (_, failure) => {
      const { result, requests } = await send(failure, accepted);
      expect(result.delivered).toBe(true);
      expect(requests).toHaveLength(2);
      const [first, second] = requests;
      expect(first.headers['Idempotency-Key']).toEqual(expect.any(String));
      expect(second.headers['Idempotency-Key']).toBe(
        first.headers['Idempotency-Key'],
      );
      expect(second.body).toBe(first.body);
    });

    test('stops after three tries', async () => {
      const down = refused(503, 'service_unavailable');
      const { result, requests } = await send(down, down, down, accepted);
      expect(result.delivered).toBe(false);
      expect(requests).toHaveLength(3);
    });

    test.each([
      ['an exhausted daily quota', refused(429, 'daily_quota_exceeded')],
      ['a refused key', refused(401, 'restricted_api_key')],
      ['an unverified sender', refused(403, 'validation_error')],
      ['a wrong sender address', refused(422, 'invalid_from_address')],
    ])(
      'not at once after %s: later it may have been corrected',
      async (_, failure) => {
        const { result, requests } = await send(failure, accepted);
        expect(result).toMatchObject({ delivered: false, isPermanent: false });
        expect(requests).toHaveLength(1);
      },
    );

    test.each([
      ['an invalid recipient', refused(422, 'validation_error')],
      [
        'a key used for another text',
        refused(409, 'invalid_idempotent_request'),
      ],
    ])('never after %s', async (_, failure) => {
      const { result, requests } = await send(failure, accepted);
      expect(result).toMatchObject({ delivered: false, isPermanent: true });
      expect(requests).toHaveLength(1);
    });

    test('a key given by the caller is used for every try', async () => {
      const fetchImpl = jest
        .fn()
        .mockRejectedValueOnce(new Error('ECONNRESET'))
        .mockResolvedValueOnce(accepted);
      await new ResendEmailProvider({
        apiKey: 're_test_x',
        fromAddress: 'no-reply@desavii.com',
        fetchImpl,
        retryDelayMs: 0,
      }).send({ subject: 'Hi', body: 'Body' }, 'traveler@example.com', {
        idempotencyKey: 'outbox-key',
      });
      expect(
        fetchImpl.mock.calls.map(
          ([, { headers }]) => headers['Idempotency-Key'],
        ),
      ).toEqual(['outbox-key', 'outbox-key']);
    });

    test('two messages never share a key', async () => {
      const keys = await Promise.all(
        [1, 2].map(async () => {
          const { requests } = await send(accepted);
          return requests[0].headers['Idempotency-Key'];
        }),
      );
      expect(keys[0]).not.toBe(keys[1]);
    });
  });
});
