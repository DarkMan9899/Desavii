/**
 * Phase 1.8 — `AuthProvider`: no session before the second factor, recovery
 * codes before the session shows, a sign-out finished once the server is
 * back, and an explanation when a session ended by itself.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from './AuthProvider.jsx';
import ToastProvider from './ToastProvider.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import * as authApi from '../api/auth.js';
import * as partnersApi from '../api/partners.js';
import { getAccessToken } from '../api/tokenStore.js';
import { emitSessionExpired } from '../api/authEvents.js';
import { AUTH_SIGNAL } from '../api/authChannel.js';
import { isSignOutPending, markSignOutPending } from '../api/pendingSignOut.js';
import { SESSION_NOTICE } from '../constants/sessionNotice.js';
import hyCommon from '../../public/locales/hy/common.json';

vi.mock('../api/auth.js');
vi.mock('../api/partners.js');

const { logout: LOGOUT_TEXT } = hyCommon.auth;
const HTTP_UNAUTHORIZED = 401;
let auth;

function Consumer() {
  auth = useAuth();
  if (auth.isBootstrapping) return null;
  return <p>{auth.user?.email ?? 'signed-out'}</p>;
}

async function renderProvider({ hasSession = false } = {}) {
  if (hasSession) {
    document.cookie = 'session_hint=1; path=/';
    authApi.refresh.mockResolvedValue({ data: { access_token: 'restored' } });
  }
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AuthProvider>
            <Consumer />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await screen.findByText(hasSession ? 'user@example.com' : 'signed-out');
}

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  document.cookie = 'session_hint=; Max-Age=0; path=/';
  partnersApi.getMyPartnerships.mockResolvedValue({ data: [] });
  authApi.me.mockResolvedValue({
    data: {
      user: { id: 1, email: 'user@example.com' },
      roles: [],
      permissions: [],
    },
  });
});

describe('second factor', () => {
  test('a password that is not enough opens no session and names the next step', async () => {
    await renderProvider();
    authApi.login.mockResolvedValue({
      data: { next_step: 'TWO_FACTOR_VERIFICATION', challenge_token: 'c-1' },
    });

    const result = await act(() =>
      auth.login({ email: 'user@example.com', password: 'x' }),
    );

    expect(result).toEqual({
      challenge: { step: 'TWO_FACTOR_VERIFICATION', token: 'c-1' },
    });
    expect(auth.isAuthenticated).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(authApi.me).not.toHaveBeenCalled();
  });

  test('the second factor opens the session and reports the recovery codes left', async () => {
    await renderProvider();
    authApi.verifyTwoFactorLogin.mockResolvedValue({
      data: { access_token: 'full', recovery_codes_remaining: 9 },
    });

    const result = await act(() =>
      auth.verifyTwoFactor({
        challengeToken: 'c-1',
        secondFactor: { recovery_code: 'R' },
      }),
    );

    expect(result).toEqual({ recoveryCodesRemaining: 9 });
    expect(await screen.findByText('user@example.com')).toBeInTheDocument();
  });

  test('after enrollment the session shows only when the sign-in is completed', async () => {
    await renderProvider();
    authApi.confirmTwoFactorEnrollment.mockResolvedValue({
      data: { access_token: 'full', recovery_codes: ['A', 'B'] },
    });

    const result = await act(() =>
      auth.confirmTwoFactorEnrollment({ challengeToken: 'c-1', code: '1' }),
    );
    expect(result.recoveryCodes).toEqual(['A', 'B']);
    expect(auth.isAuthenticated).toBe(false);

    await act(() => result.completeSignIn());
    expect(auth.isAuthenticated).toBe(true);
  });
});

describe('a sign-out the server has not confirmed (TD-062)', () => {
  test('is remembered, and finished when the browser is back online', async () => {
    await renderProvider({ hasSession: true });
    authApi.logout.mockRejectedValue(new Error('offline'));
    await act(() => auth.logout());
    expect(isSignOutPending()).toBe(true);

    authApi.retryPendingLogout.mockResolvedValue(true);
    act(() => window.dispatchEvent(new Event('online')));

    expect(
      await screen.findByText(LOGOUT_TEXT.confirmedLater),
    ).toBeInTheDocument();
  });

  test('is never undone by a session hint that is still there on the next load', async () => {
    markSignOutPending();
    document.cookie = 'session_hint=1; path=/';
    authApi.retryPendingLogout.mockRejectedValue(new Error('offline'));

    await renderProvider();

    expect(authApi.refresh).not.toHaveBeenCalled();
    expect(authApi.retryPendingLogout).toHaveBeenCalled();
    expect(screen.queryByText(LOGOUT_TEXT.confirmedLater)).toBeNull();
  });

  test('signing out everywhere is not called confirmed when the server refused it', async () => {
    await renderProvider({ hasSession: true });
    authApi.logoutAll.mockRejectedValue(
      Object.assign(new Error('refused'), { status: HTTP_UNAUTHORIZED }),
    );

    const result = await act(() => auth.logoutAll());

    expect(result).toEqual({ serverConfirmed: false });
    expect(
      await screen.findByText(LOGOUT_TEXT.allNotConfirmed),
    ).toBeInTheDocument();
  });
});

describe('why a session ended (TD-064)', () => {
  let otherTab;
  beforeEach(() => {
    otherTab = new BroadcastChannel('desavii-auth');
  });
  afterEach(() => otherTab.close());

  test.each([
    ['refused by the server', true, SESSION_NOTICE.ENDED],
    ['not reachable', false, SESSION_NOTICE.UNREACHABLE],
  ])('a renewal %s is explained', async (_name, rejectedByServer, notice) => {
    await renderProvider({ hasSession: true });
    act(() => emitSessionExpired({ rejectedByServer }));
    expect(auth).toMatchObject({
      isAuthenticated: false,
      sessionNotice: notice,
    });
  });

  test('a sign-out in another tab is explained, one chosen here is not', async () => {
    await renderProvider({ hasSession: true });
    otherTab.postMessage({ type: AUTH_SIGNAL.SIGNED_OUT });
    await waitFor(() =>
      expect(auth.sessionNotice).toBe(SESSION_NOTICE.ENDED_IN_OTHER_TAB),
    );

    authApi.login.mockResolvedValue({ data: { access_token: 'again' } });
    await act(() => auth.login({ email: 'user@example.com', password: 'x' }));
    expect(auth.sessionNotice).toBeNull();
    authApi.logout.mockResolvedValue({});
    await act(() => auth.logout());
    await waitFor(() => expect(auth.isAuthenticated).toBe(false));
    expect(auth.sessionNotice).toBeNull();
  });
});
