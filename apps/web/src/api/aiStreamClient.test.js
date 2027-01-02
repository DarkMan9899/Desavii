import { afterEach, describe, expect, test, vi } from 'vitest';
import { streamAssistantMessage } from './aiStreamClient.js';

const ask = () => streamAssistantMessage({ message: 'Hi' }).next();

describe('streamAssistantMessage', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('a refusal keeps the server’s own code', async () => {
    const body = {
      error: { code: 'COMPANY_AI_NOT_AVAILABLE', message: 'server text' },
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify(body), { status: 403 })),
    );
    await expect(ask()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'COMPANY_AI_NOT_AVAILABLE',
      status: 403,
    });
  });

  test('a page of a proxy is a failure of the server, not a broken reply', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })),
    );
    await expect(ask()).rejects.toMatchObject({ status: 502 });
  });

  test('a request that never arrives is a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')));
    await expect(ask()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
