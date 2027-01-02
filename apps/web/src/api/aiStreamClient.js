/**
 * Fetch-based SSE reader for `POST /ai/assistant/stream` (Stage 15.3).
 * Not the `EventSource` API — that can't send a POST body or an
 * `Authorization` header, and this route needs both (mirrors Messaging's
 * own "simplest correct mechanism" transport precedent). Mirrors the
 * backend's `providers/httpStreamUtils.js` frame-parsing convention,
 * client-side.
 *
 * A request that is refused or never arrives rejects with the same
 * `ApiError` every other endpoint does.
 */

import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../translations/i18n.js';
import { normalizeError } from './ApiError.js';
import { getAccessToken } from './tokenStore.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

function resolveLocale() {
  const pathLocale = window.location.pathname.split('/')[1];
  return SUPPORTED_LOCALES.includes(pathLocale) ? pathLocale : DEFAULT_LOCALE;
}

async function request(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    throw normalizeError(error);
  }
}

async function toApiError(response) {
  // A proxy's own error page is not JSON.
  const data = await response.json().catch(() => undefined);
  return normalizeError({ response: { status: response.status, data } });
}

/**
 * @param {{message: string, companyId?: number, contextType?: string, contextId?: number, conversationId?: number}} input
 * @returns {AsyncGenerator<{delta: string, done: boolean, conversationId?: number}>}
 */
export async function* streamAssistantMessage(input) {
  const accessToken = getAccessToken();
  const response = await request(`${API_BASE_URL}/ai/assistant/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': resolveLocale(),
      'X-Client': 'web',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok || !response.body) throw await toApiError(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  // eslint-disable-next-line no-constant-condition -- bounded by `done` from reader.read()
  while (true) {
    // eslint-disable-next-line no-await-in-loop -- sequential stream reads by design
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    // eslint-disable-next-line no-restricted-syntax -- ordered frame parsing
    for (const frame of frames) {
      const dataLine = frame
        .split('\n')
        .find((line) => line.startsWith('data: '));
      if (dataLine) {
        yield JSON.parse(dataLine.slice('data: '.length));
      }
    }
  }
}

export default streamAssistantMessage;
