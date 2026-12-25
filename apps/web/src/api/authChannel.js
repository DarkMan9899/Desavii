/**
 * Cross-tab session signals (FRONTEND_ARCHITECTURE.md §11.4, Phase 1.3).
 *
 * Every tab keeps its own in-memory access token and its own query cache,
 * while the refresh cookie is shared by all of them. When one tab signs in
 * or out, the others must follow, or they keep showing — and fetching —
 * the previous account's data. A BroadcastChannel carries only the event
 * type, never a token or any user data. A channel never receives its own
 * messages, so the tab that posts a signal does not react to it.
 */

const AUTH_CHANNEL_NAME = 'desavii-auth';

export const AUTH_SIGNAL = Object.freeze({
  SIGNED_IN: 'signed-in',
  SIGNED_OUT: 'signed-out',
});

const KNOWN_SIGNALS = new Set(Object.values(AUTH_SIGNAL));

/**
 * Opens this tab's end of the channel. `onSignal` receives the signal type
 * posted by another tab. Returns `post(signal)` and `close()`; both are
 * no-ops where BroadcastChannel is unavailable.
 */
export function openAuthChannel(onSignal) {
  if (typeof globalThis.BroadcastChannel !== 'function') {
    return { post: () => {}, close: () => {} };
  }
  const channel = new globalThis.BroadcastChannel(AUTH_CHANNEL_NAME);
  channel.onmessage = (event) => {
    const signal = event.data?.type;
    if (KNOWN_SIGNALS.has(signal)) onSignal(signal);
  };
  return {
    post: (signal) => channel.postMessage({ type: signal }),
    close: () => channel.close(),
  };
}
