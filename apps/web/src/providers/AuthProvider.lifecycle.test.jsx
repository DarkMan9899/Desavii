/**
 * Phase 1.3 — logout and session lifecycle of `AuthProvider`: late
 * responses never reverse a sign-out, cached data never outlives the
 * account it belongs to, an unconfirmed sign-out is reported, repeated
 * sign-outs share one request, and other tabs' sign-ins and sign-outs are
 * followed.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from './AuthProvider.jsx';
import ToastProvider from './ToastProvider.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import * as authApi from '../api/auth.js';
import * as partnersApi from '../api/partners.js';
import { getAccessToken, getSessionEpoch } from '../api/tokenStore.js';
import { emitSessionExpired } from '../api/authEvents.js';
import { AUTH_SIGNAL } from '../api/authChannel.js';
import { isSignOutPending } from '../api/pendingSignOut.js';
import hyCommon from '../../public/locales/hy/common.json';

vi.mock('../api/auth.js');
vi.mock('../api/partners.js');

const AUTH_CHANNEL_NAME = 'desavii-auth';
const NOT_CONFIRMED = hyCommon.auth.logout.notConfirmed;
const HTTP_UNAUTHORIZED = 401;

let queryClient;
let otherTab;
let otherTabMessages;
const logoutResults = [];

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function meResponse(email) {
  return { data: { user: { id: 1, email }, roles: [], permissions: [] } };
}

function hasSessionHintCookie() {
  return document.cookie.split('; ').some((c) => c.startsWith('session_hint='));
}

// Plain test-harness labels (not product copy), kept out of the JSX.
const LABEL = { booting: 'booting', logout: 'logout', refresh: 'refresh' };

function Consumer() {
  const { isAuthenticated, isBootstrapping, user, logout, refreshUser } =
    useAuth();
  if (isBootstrapping) return <p>{LABEL.booting}</p>;
  return (
    <div>
      <p>{isAuthenticated ? `in:${user.email}` : 'out'}</p>
      <button
        type="button"
        onClick={async () => logoutResults.push(await logout())}
      >
        {LABEL.logout}
      </button>
      <button type="button" onClick={() => refreshUser()}>
        {LABEL.refresh}
      </button>
    </div>
  );
}

// Same nesting as AppProviders.jsx: AuthProvider re-checks access on
// navigation (Phase 1.7), so it always renders inside the router.
function AuthHarness({ children }) {
  return (
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>{children}</AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

AuthHarness.propTypes = { children: PropTypes.node.isRequired };

function renderSignedIn(email = 'first@account.com') {
  document.cookie = 'session_hint=1; path=/';
  authApi.refresh.mockResolvedValue({ data: { access_token: 'token-a' } });
  authApi.me.mockResolvedValue(meResponse(email));
  render(
    <AuthHarness>
      <Consumer />
    </AuthHarness>,
  );
  return screen.findByText(`in:${email}`);
}

function postFromOtherTab(type) {
  otherTab.postMessage({ type });
}

describe('AuthProvider session lifecycle (Phase 1.3)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    partnersApi.getMyPartnerships.mockResolvedValue({ data: [] });
    document.cookie = 'session_hint=; Max-Age=0; path=/';
    window.localStorage.clear();
    queryClient = new QueryClient();
    logoutResults.length = 0;
    otherTabMessages = [];
    otherTab = new BroadcastChannel(AUTH_CHANNEL_NAME);
    otherTab.onmessage = (event) => otherTabMessages.push(event.data.type);
  });

  afterEach(() => {
    otherTab.close();
  });

  test('signing out removes every cached query, so the next account starts empty', async () => {
    const user = userEvent.setup();
    authApi.logout.mockResolvedValue({});
    await renderSignedIn();
    queryClient.setQueryData(['bookings', 'list', {}], [{ id: 'first' }]);
    queryClient.setQueryData(['favorites'], [{ id: 'first' }]);

    await user.click(screen.getByRole('button', { name: 'logout' }));

    await screen.findByText('out');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(queryClient.getQueryData(['bookings', 'list', {}])).toBeUndefined();
  });

  test('a profile response that arrives after sign-out does not sign the user back in', async () => {
    const user = userEvent.setup();
    authApi.logout.mockResolvedValue({});
    await renderSignedIn();
    const lateProfile = deferred();
    authApi.me.mockReturnValueOnce(lateProfile.promise);

    await user.click(screen.getByRole('button', { name: 'refresh' }));
    await user.click(screen.getByRole('button', { name: 'logout' }));
    await screen.findByText('out');
    await act(async () => lateProfile.resolve(meResponse('first@account.com')));

    expect(screen.getByText('out')).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
  });

  test('a session restore that finishes after another tab signed out is discarded', async () => {
    document.cookie = 'session_hint=1; path=/';
    const lateRefresh = deferred();
    authApi.refresh.mockReturnValue(lateRefresh.promise);
    authApi.me.mockResolvedValue(meResponse('first@account.com'));
    render(
      <AuthHarness>
        <Consumer />
      </AuthHarness>,
    );

    // The token is already null while the restore is pending, so only the
    // new session epoch shows that the other tab's sign-out has arrived.
    const epochBeforeSignOut = getSessionEpoch();
    postFromOtherTab(AUTH_SIGNAL.SIGNED_OUT);
    await waitFor(() => expect(getSessionEpoch()).not.toBe(epochBeforeSignOut));
    await act(async () =>
      lateRefresh.resolve({ data: { access_token: 'token-late' } }),
    );

    expect(await screen.findByText('out')).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(authApi.me).not.toHaveBeenCalled();
  });

  test('a confirmed sign-out resolves serverConfirmed, shows no warning and tells the other tabs', async () => {
    const user = userEvent.setup();
    authApi.logout.mockResolvedValue({});
    await renderSignedIn();

    await user.click(screen.getByRole('button', { name: 'logout' }));

    await screen.findByText('out');
    expect(logoutResults).toEqual([{ serverConfirmed: true }]);
    expect(screen.queryByText(NOT_CONFIRMED)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(otherTabMessages).toEqual([AUTH_SIGNAL.SIGNED_OUT]),
    );
  });

  test('when the server cannot be reached, the user is signed out here, warned, and the session is not restored on reload', async () => {
    const user = userEvent.setup();
    authApi.logout.mockRejectedValue(
      Object.assign(new Error('offline'), { code: 'NETWORK_ERROR' }),
    );
    await renderSignedIn();

    await user.click(screen.getByRole('button', { name: 'logout' }));

    await screen.findByText('out');
    expect(logoutResults).toEqual([{ serverConfirmed: false }]);
    expect(await screen.findByText(NOT_CONFIRMED)).toBeInTheDocument();
    expect(hasSessionHintCookie()).toBe(false);
    expect(getAccessToken()).toBeNull();
  });

  test('the sign-out is pending from the click until the server confirms it, so leaving the page meanwhile cannot restore the session', async () => {
    const answer = deferred();
    authApi.logout.mockReturnValue(answer.promise);
    await renderSignedIn();

    act(() => screen.getByRole('button', { name: 'logout' }).click());
    expect(isSignOutPending()).toBe(true);

    await act(async () => answer.resolve({}));
    await screen.findByText('out');
    expect(isSignOutPending()).toBe(false);
  });

  test('a refused sign-out whose session the server already ended counts as confirmed', async () => {
    const user = userEvent.setup();
    authApi.logout.mockImplementation(async () => {
      document.cookie = 'session_hint=; Max-Age=0; path=/';
      throw Object.assign(new Error('gone'), { status: HTTP_UNAUTHORIZED });
    });
    await renderSignedIn();

    await user.click(screen.getByRole('button', { name: 'logout' }));

    await screen.findByText('out');
    expect(logoutResults).toEqual([{ serverConfirmed: true }]);
    expect(screen.queryByText(NOT_CONFIRMED)).not.toBeInTheDocument();
  });

  test('signing out twice at once sends one request and both callers get its result', async () => {
    const pending = deferred();
    authApi.logout.mockReturnValue(pending.promise);
    await renderSignedIn();
    const logoutButton = screen.getByRole('button', { name: 'logout' });

    act(() => {
      logoutButton.click();
      logoutButton.click();
    });
    await act(async () => pending.resolve({}));

    await screen.findByText('out');
    await waitFor(() => expect(logoutResults).toHaveLength(2));
    expect(authApi.logout).toHaveBeenCalledTimes(1);
    expect(logoutResults).toEqual([
      { serverConfirmed: true },
      { serverConfirmed: true },
    ]);
  });

  test('another tab signing out ends this tab’s session and clears its cache', async () => {
    await renderSignedIn();
    queryClient.setQueryData(['bookings', 'list', {}], [{ id: 'first' }]);

    postFromOtherTab(AUTH_SIGNAL.SIGNED_OUT);

    expect(await screen.findByText('out')).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  test('another tab signing in as a different account switches this tab to that account', async () => {
    await renderSignedIn('first@account.com');
    queryClient.setQueryData(['bookings', 'list', {}], [{ id: 'first' }]);
    authApi.refresh.mockResolvedValue({ data: { access_token: 'token-b' } });
    authApi.me.mockResolvedValue(meResponse('second@account.com'));

    postFromOtherTab(AUTH_SIGNAL.SIGNED_IN);

    expect(
      await screen.findByText('in:second@account.com'),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBe('token-b');
    expect(queryClient.getQueryData(['bookings', 'list', {}])).toBeUndefined();
  });

  test('a refresh the server refused ends the session in every tab; a network failure only in this one', async () => {
    await renderSignedIn();

    act(() => emitSessionExpired({ rejectedByServer: false }));
    await screen.findByText('out');
    expect(otherTabMessages).toEqual([]);

    act(() => emitSessionExpired({ rejectedByServer: true }));
    await waitFor(() =>
      expect(otherTabMessages).toEqual([AUTH_SIGNAL.SIGNED_OUT]),
    );
  });
});
