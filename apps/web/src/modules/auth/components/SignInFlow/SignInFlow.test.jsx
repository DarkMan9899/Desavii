/**
 * Phase 1.8 — the login page's steps over the real `AuthProvider` and the
 * real login-route guard; only the API calls are replaced.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from '../../../../providers/AuthProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import RedirectIfAuthenticated from '../../../../guards/RedirectIfAuthenticated.jsx';
import ApiError from '../../../../api/ApiError.js';
import * as authApi from '../../../../api/auth.js';
import * as partnersApi from '../../../../api/partners.js';
import hy from '../../../../../public/locales/hy/common.json';
import SignInFlow from './SignInFlow.jsx';

vi.mock('../../../../api/auth.js');
vi.mock('../../../../api/partners.js');

const { login: LOGIN, twoFactor: TWO_FACTOR } = hy.auth;
const ERRORS = hy.apiErrors.codes;
const RECOVERY_CODES = ['AAAA-1111', 'BBBB-2222'];

function refusal(code, status = 401) {
  return new ApiError({ code, message: 'server text', status });
}

function Destination() {
  const { pathname, search } = useLocation();
  return <p data-testid="destination">{pathname + search}</p>;
}

function renderLogin(redirect = '') {
  render(
    <MemoryRouter initialEntries={[`/hy/auth/login${redirect}`]}>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route
                path="/:locale/auth/login"
                element={
                  <RedirectIfAuthenticated destination="login">
                    <SignInFlow headingClassName="title" />
                  </RedirectIfAuthenticated>
                }
              />
              <Route path="*" element={<Destination />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function submitPassword(user) {
  await user.type(await screen.findByLabelText(/Էլ\. փոստ/), 'a@b.com');
  await user.type(screen.getByLabelText(/Գաղտնաբառ/), 'any password');
  await user.click(screen.getByRole('button', { name: LOGIN.submit }));
}

function requireStep(step) {
  authApi.login.mockResolvedValue({
    data: { next_step: step, challenge_token: 'challenge-1' },
  });
}

const codeField = () => screen.findByLabelText(new RegExp(TWO_FACTOR.code));
const confirmButton = () =>
  screen.getByRole('button', { name: TWO_FACTOR.verify });

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  document.cookie = 'session_hint=; Max-Age=0; path=/';
  partnersApi.getMyPartnerships.mockResolvedValue({ data: [] });
  authApi.me.mockResolvedValue({
    data: {
      user: { id: 1, email: 'a@b.com' },
      roles: ['CUSTOMER'],
      permissions: [],
    },
  });
});

describe('login with a second factor', () => {
  beforeEach(() => requireStep('TWO_FACTOR_VERIFICATION'));

  test('asks for the code, then goes where the person was heading', async () => {
    const user = userEvent.setup();
    authApi.verifyTwoFactorLogin.mockResolvedValue({
      data: { access_token: 'token', recovery_codes_remaining: null },
    });
    renderLogin('?redirect=%2Fhy%2Faccount%2Fbookings');
    await submitPassword(user);

    const field = await codeField();
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('autocomplete', 'one-time-code');
    expect(
      screen.getByRole('heading', { level: 1, name: TWO_FACTOR.verifyTitle }),
    ).toBeInTheDocument();

    await user.type(field, '123 456');
    await user.click(confirmButton());

    expect(authApi.verifyTwoFactorLogin).toHaveBeenCalledWith({
      challengeToken: 'challenge-1',
      secondFactor: { code: '123456' },
    });
    expect(await screen.findByTestId('destination')).toHaveTextContent(
      '/hy/account/bookings',
    );
  });

  test('an incomplete code is explained without asking the server', async () => {
    const user = userEvent.setup();
    renderLogin();
    await submitPassword(user);
    await user.type(await codeField(), '123');
    await user.click(confirmButton());

    expect(await codeField()).toHaveAccessibleDescription(
      hy.auth.validation.codeRequired,
    );
    expect(authApi.verifyTwoFactorLogin).not.toHaveBeenCalled();
  });

  test('a wrong code is explained on the field, which is emptied and focused', async () => {
    const user = userEvent.setup();
    authApi.verifyTwoFactorLogin.mockRejectedValue(
      refusal('TWO_FACTOR_CODE_INVALID'),
    );
    renderLogin();
    await submitPassword(user);
    await user.type(await codeField(), '123456');
    await user.click(confirmButton());

    await waitFor(async () =>
      expect(await codeField()).toHaveAccessibleDescription(
        ERRORS.TWO_FACTOR_CODE_INVALID,
      ),
    );
    expect(await codeField()).toHaveValue('');
    expect(await codeField()).toHaveFocus();
  });

  test('a recovery code works instead, and the codes left are reported', async () => {
    const user = userEvent.setup();
    authApi.verifyTwoFactorLogin.mockResolvedValue({
      data: { access_token: 'token', recovery_codes_remaining: 9 },
    });
    renderLogin();
    await submitPassword(user);
    await user.click(
      await screen.findByRole('button', { name: TWO_FACTOR.useRecoveryCode }),
    );
    await user.type(
      screen.getByLabelText(new RegExp(TWO_FACTOR.recoveryCode)),
      ' aaaa-1111 ',
    );
    await user.click(confirmButton());

    expect(authApi.verifyTwoFactorLogin).toHaveBeenCalledWith({
      challengeToken: 'challenge-1',
      secondFactor: { recovery_code: 'aaaa-1111' },
    });
    expect(
      await screen.findByText(
        TWO_FACTOR.recoveryCodesLeft_other.replace('{{count}}', '9'),
      ),
    ).toBeInTheDocument();
  });

  test.each(['TWO_FACTOR_CHALLENGE_EXPIRED', 'TWO_FACTOR_ATTEMPTS_EXCEEDED'])(
    '%s returns to the password with the reason',
    async (code) => {
      const user = userEvent.setup();
      authApi.verifyTwoFactorLogin.mockRejectedValue(refusal(code));
      renderLogin();
      await submitPassword(user);
      await user.type(await codeField(), '123456');
      await user.click(confirmButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(ERRORS[code]);
      expect(
        screen.getByRole('heading', { level: 1, name: LOGIN.title }),
      ).toHaveFocus();
    },
  );
});

describe('login that must set up a second factor first', () => {
  beforeEach(() => {
    requireStep('TWO_FACTOR_ENROLLMENT');
    authApi.startTwoFactorEnrollment.mockResolvedValue({
      data: { secret: 'ABCDEFGH', otpauth_uri: 'otpauth://totp/x?secret=A' },
    });
  });

  const setupField = () =>
    screen.findByLabelText(new RegExp(TWO_FACTOR.setupCode));

  async function submitSetupCode(user, code) {
    if (code) await user.type(await setupField(), code);
    await user.click(
      await screen.findByRole('button', { name: TWO_FACTOR.setupCodeSubmit }),
    );
  }

  async function confirmApp(user) {
    await user.type(await codeField(), '654321');
    await user.click(
      screen.getByRole('button', { name: TWO_FACTOR.confirmSetup }),
    );
  }

  test('offers the QR code and the key, and opens the session only after the codes are saved', async () => {
    const user = userEvent.setup();
    authApi.confirmTwoFactorEnrollment.mockResolvedValue({
      data: { access_token: 'token', recovery_codes: RECOVERY_CODES },
    });
    renderLogin();
    await submitPassword(user);
    expect(authApi.startTwoFactorEnrollment).not.toHaveBeenCalled();
    await submitSetupCode(user, ' ABCD-1234 ');
    expect(authApi.startTwoFactorEnrollment).toHaveBeenCalledWith({
      challengeToken: 'challenge-1',
      setupCode: 'ABCD-1234',
    });

    expect(
      await screen.findByRole('img', { name: TWO_FACTOR.qrLabel }),
    ).toBeInTheDocument();
    expect(screen.getByText('ABCD EFGH')).toBeInTheDocument();
    await confirmApp(user);

    const list = await screen.findByRole('list', {
      name: TWO_FACTOR.recoveryListLabel,
    });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    const next = screen.getByRole('button', { name: TWO_FACTOR.continue });
    expect(next).toBeDisabled();
    expect(authApi.me).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('checkbox', { name: TWO_FACTOR.recoverySaved }),
    );
    await user.click(next);

    expect(await screen.findByTestId('destination')).toHaveTextContent('/hy');
  });

  test('a wrong first code keeps the same key on screen', async () => {
    const user = userEvent.setup();
    authApi.confirmTwoFactorEnrollment.mockRejectedValue(
      refusal('TWO_FACTOR_CODE_INVALID'),
    );
    renderLogin();
    await submitPassword(user);
    await submitSetupCode(user, 'ABCD-1234');
    await confirmApp(user);

    await waitFor(async () =>
      expect(await codeField()).toHaveAccessibleDescription(
        ERRORS.TWO_FACTOR_CODE_INVALID,
      ),
    );
    expect(screen.getByText('ABCD EFGH')).toBeInTheDocument();
    expect(authApi.startTwoFactorEnrollment).toHaveBeenCalledTimes(1);
  });

  test('an expired step returns to the password with the reason', async () => {
    const user = userEvent.setup();
    authApi.startTwoFactorEnrollment.mockRejectedValue(
      refusal('TWO_FACTOR_CHALLENGE_EXPIRED'),
    );
    renderLogin();
    await submitPassword(user);
    await submitSetupCode(user, 'ABCD-1234');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      ERRORS.TWO_FACTOR_CHALLENGE_EXPIRED,
    );
    expect(screen.getByLabelText(/Էլ\. փոստ/)).toBeInTheDocument();
  });

  test('without a setup code nothing is asked of the server', async () => {
    const user = userEvent.setup();
    renderLogin();
    await submitPassword(user);
    await submitSetupCode(user, '');

    expect(await setupField()).toHaveAccessibleDescription(
      hy.auth.validation.setupCodeRequired,
    );
    expect(await setupField()).toHaveFocus();
    expect(authApi.startTwoFactorEnrollment).not.toHaveBeenCalled();
  });

  test('a wrong setup code shows no key, is explained on its field, and the same code can be tried again', async () => {
    const user = userEvent.setup();
    authApi.startTwoFactorEnrollment.mockRejectedValue(
      refusal('TWO_FACTOR_SETUP_CODE_INVALID'),
    );
    renderLogin();
    await submitPassword(user);
    await submitSetupCode(user, 'WRONG');

    await waitFor(async () =>
      expect(await setupField()).toHaveAccessibleDescription(
        ERRORS.TWO_FACTOR_SETUP_CODE_INVALID,
      ),
    );
    expect(screen.queryByRole('img', { name: TWO_FACTOR.qrLabel })).toBeNull();
    await submitSetupCode(user);
    await waitFor(() =>
      expect(authApi.startTwoFactorEnrollment).toHaveBeenCalledTimes(2),
    );
  });
});

test('a refused password is explained in the page language, not in the server text', async () => {
  const user = userEvent.setup();
  authApi.login.mockRejectedValue(refusal('INVALID_CREDENTIALS'));
  renderLogin();
  await submitPassword(user);

  expect(await screen.findByRole('alert')).toHaveTextContent(
    ERRORS.INVALID_CREDENTIALS,
  );
  expect(screen.queryByText('server text')).not.toBeInTheDocument();
  expect(screen.getByText(LOGIN.unconfirmedHint)).toBeInTheDocument();
});
