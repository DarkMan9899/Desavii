/**
 * Phase 1.8 closure — registering, then confirming from the emailed link,
 * over the real `AuthProvider` and the real route guard; only the API calls
 * are replaced.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthProvider from '../../../../providers/AuthProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import RedirectIfAuthenticated from '../../../../guards/RedirectIfAuthenticated.jsx';
import ApiError from '../../../../api/ApiError.js';
import * as authApi from '../../../../api/auth.js';
import * as partnersApi from '../../../../api/partners.js';
import { setRegistrationReturn } from '../../../../utils/registrationReturn.js';
import hy from '../../../../../public/locales/hy/common.json';
import ConfirmRegistrationForm from '../ConfirmRegistrationForm/ConfirmRegistrationForm.jsx';
import RegistrationFlow from './RegistrationFlow.jsx';

vi.mock('../../../../api/auth.js');
vi.mock('../../../../api/partners.js');

const { checkEmail: CHECK, verifyEmail: VERIFY, register: REGISTER } = hy.auth;
const ERRORS = hy.apiErrors.codes;
const PASSWORD = 'Synthetic!Pass2026';
const EMAIL = 'ani@example.test';
const RESEND_AFTER_MS = 60_000;

function refusal(code, status) {
  return new ApiError({ code, message: 'server text', status });
}

function Destination() {
  const { pathname, search } = useLocation();
  return <p data-testid="destination">{pathname + search}</p>;
}

function renderAt(url) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route
                path="/:locale/auth/register"
                element={
                  <RedirectIfAuthenticated>
                    <RegistrationFlow headingClassName="title">
                      <h1>{REGISTER.title}</h1>
                    </RegistrationFlow>
                  </RedirectIfAuthenticated>
                }
              />
              <Route
                path="/:locale/auth/verify-email/:token"
                element={
                  <RedirectIfAuthenticated destination="confirmed">
                    <ConfirmRegistrationForm />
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

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  document.cookie = 'session_hint=; Max-Age=0; path=/';
  partnersApi.getMyPartnerships.mockResolvedValue({ data: [] });
  authApi.me.mockResolvedValue({
    data: { user: { id: 1 }, roles: ['CUSTOMER'], permissions: [] },
  });
});

describe('after submitting the registration form', () => {
  // Filled at once instead of key by key: these tests are about what follows.
  async function registerNow() {
    authApi.register.mockResolvedValue({ data: { resend_token: 'resend' } });
    renderAt('/hy/auth/register');
    await screen.findByLabelText(/^Անուն/);
    [
      [/^Անուն/, 'Ani'],
      [/^Ազգանուն/, 'Test'],
      [/^Էլ\. փոստ/, EMAIL],
      [/^Գաղտնաբառ/, PASSWORD],
    ].forEach(([label, value]) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } }),
    );
    fireEvent.click(screen.getByRole('button', { name: REGISTER.submit }));
    return screen.findByRole('heading', { level: 1, name: CHECK.title });
  }

  afterEach(() => vi.useRealTimers());

  test('says an email was sent, opens no session and claims no account', async () => {
    const heading = await registerNow();

    expect(heading).toHaveFocus();
    expect(
      screen.getByText(CHECK.body.replace('{{email}}', EMAIL)),
    ).toBeInTheDocument();
    expect(screen.queryByText(REGISTER.success)).toBeNull();
    expect(authApi.me).not.toHaveBeenCalled();
  });

  test('sends the email again only after a minute, and says which one counts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    authApi.resendRegistrationEmail.mockResolvedValue({ data: { sent: true } });
    await registerNow();
    expect(
      screen.getByRole('button', { name: /Կրկին ուղարկել \d+/ }),
    ).toBeDisabled();

    await act(() => vi.advanceTimersByTimeAsync(RESEND_AFTER_MS));
    fireEvent.click(await screen.findByRole('button', { name: CHECK.resend }));

    expect(await screen.findByText(CHECK.resent)).toBeInTheDocument();
    expect(authApi.resendRegistrationEmail.mock.calls[0][0]).toEqual({
      resendToken: 'resend',
      locale: 'hy',
    });
    expect(
      screen.getByRole('button', { name: /Կրկին ուղարկել \d+/ }),
    ).toBeDisabled();
  });

  test('going back keeps the details but not the password', async () => {
    await registerNow();
    fireEvent.click(screen.getByRole('button', { name: CHECK.changeDetails }));

    expect(screen.getByLabelText(/^Էլ\. փոստ/)).toHaveValue(EMAIL);
    expect(screen.getByLabelText(/^Անուն/)).toHaveValue('Ani');
    expect(screen.getByLabelText(/^Գաղտնաբառ/)).toHaveValue('');
  });
});

describe('the page the email links to', () => {
  async function confirm(user, password = PASSWORD) {
    if (password) {
      await user.type(await screen.findByLabelText(/^Գաղտնաբառ/), password);
    }
    await user.click(
      await screen.findByRole('button', { name: REGISTER.submit }),
    );
  }

  test.each([
    ['the customer account by default', null, '/hy/account'],
    [
      'the page the registration began from',
      '/hy/listings/9',
      '/hy/listings/9',
    ],
    ['the partner application', '/en/partner/apply', '/hy/partner/apply'],
    [
      'an invitation, in the language in use',
      '/en/partner/invitations/synthetic-token?step=2',
      '/hy/partner/invitations/synthetic-token?step=2',
    ],
    ['never the admin area', '/hy/admin/users', '/hy/account'],
    ['never a partner workspace', '/hy/partner/dashboard', '/hy/account'],
    ['never the manager area', '/hy/manager', '/hy/account'],
    ['never the marketing area', '/hy/marketing', '/hy/account'],
  ])('continues to %s', async (_case, kept, destination) => {
    const user = userEvent.setup();
    setRegistrationReturn(kept);
    authApi.confirmRegistration.mockResolvedValue({
      data: { access_token: 'token' },
    });
    renderAt('/hy/auth/verify-email/link-token');
    expect(authApi.confirmRegistration).not.toHaveBeenCalled();
    await confirm(user);

    expect(await screen.findByTestId('destination')).toHaveTextContent(
      new RegExp(`^${destination.replace(/[?/]/g, '\\$&')}$`),
    );
    expect(authApi.confirmRegistration).toHaveBeenCalledWith({
      token: 'link-token',
      password: PASSWORD,
    });
    expect(await screen.findByText(REGISTER.success)).toBeInTheDocument();
  });

  test('a missing and a wrong password are explained on the field', async () => {
    const user = userEvent.setup();
    authApi.confirmRegistration.mockRejectedValue(
      refusal('REGISTRATION_PASSWORD_INCORRECT', 401),
    );
    renderAt('/hy/auth/verify-email/link-token');

    await confirm(user, '');
    const field = screen.getByLabelText(/^Գաղտնաբառ/);
    expect(field).toHaveAccessibleDescription(
      hy.auth.validation.passwordRequired,
    );
    expect(authApi.confirmRegistration).not.toHaveBeenCalled();

    await confirm(user, 'not it');
    expect(
      await screen.findByText(ERRORS.REGISTRATION_PASSWORD_INCORRECT),
    ).toBeInTheDocument();
    expect(field).toHaveFocus();
  });

  test.each([
    ['VERIFICATION_LINK_INVALID', 404, VERIFY.registerAgain, 'register'],
    ['EMAIL_ALREADY_EXISTS', 409, VERIFY.logIn, 'login'],
  ])('%s offers the way on', async (code, status, label, path) => {
    const user = userEvent.setup();
    authApi.confirmRegistration.mockRejectedValue(refusal(code, status));
    renderAt('/hy/auth/verify-email/link-token');
    await confirm(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(ERRORS[code]);
    expect(screen.getByRole('link', { name: label })).toHaveAttribute(
      'href',
      `/hy/auth/${path}`,
    );
    expect(screen.queryByLabelText(/^Գաղտնաբառ/)).toBeNull();
  });
});
