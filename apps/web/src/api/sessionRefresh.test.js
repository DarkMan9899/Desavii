/**
 * `sessionRefresh.js` — a renewal survives the page that sent it, and the
 * next page gives an abandoned renewal time to be answered.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { sendSessionRefresh } from './sessionRefresh.js';

const STARTED_AT_KEY = 'desavii:sessionRefreshStartedAt';
const NOW = new Date('2026-12-24T10:00:00Z').getTime();
const WAIT_MS = 3_000;

function noteStartedAt(time) {
  window.localStorage.setItem(STARTED_AT_KEY, String(time));
}

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sendSessionRefresh', () => {
  test('sends a request that may outlive its page, and returns the answer', async () => {
    const send = vi.fn().mockResolvedValue('answer');

    await expect(sendSessionRefresh(send)).resolves.toBe('answer');

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        adapter: 'fetch',
        fetchOptions: { keepalive: true },
      }),
    );
  });

  test('notes the start while the request runs and removes the note once it worked', async () => {
    let noteDuringRequest;
    await sendSessionRefresh(async () => {
      noteDuringRequest = window.localStorage.getItem(STARTED_AT_KEY);
    });

    expect(noteDuringRequest).toBe(String(NOW));
    expect(window.localStorage.getItem(STARTED_AT_KEY)).toBeNull();
  });

  test('keeps the note when the request fails, as it does in a page being left', async () => {
    const failure = new Error('aborted');

    await expect(
      sendSessionRefresh(() => Promise.reject(failure)),
    ).rejects.toBe(failure);

    expect(window.localStorage.getItem(STARTED_AT_KEY)).toBe(String(NOW));
  });

  test('waits for the rest of the time an abandoned renewal may need', async () => {
    const elapsed = 1_000;
    noteStartedAt(NOW - elapsed);
    const send = vi.fn().mockResolvedValue('answer');

    const refresh = sendSessionRefresh(send);
    await vi.advanceTimersByTimeAsync(WAIT_MS - elapsed - 1);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(send).toHaveBeenCalledTimes(1);
    await expect(refresh).resolves.toBe('answer');
  });

  test.each([
    ['is too old to matter', NOW - WAIT_MS],
    ['lies in the future because the clock was changed', NOW + WAIT_MS],
    ['is not a time', 'broken'],
  ])('does not wait when the note %s', async (_case, startedAt) => {
    noteStartedAt(startedAt);
    const send = vi.fn().mockResolvedValue('answer');

    await sendSessionRefresh(send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(Date.now()).toBe(NOW);
  });

  test('still sends the renewal when storage cannot be used', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('denied');
    });

    await expect(sendSessionRefresh(async () => 'answer')).resolves.toBe(
      'answer',
    );
  });
});
