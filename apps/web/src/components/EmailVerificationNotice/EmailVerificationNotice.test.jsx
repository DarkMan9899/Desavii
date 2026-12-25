/** Phase 1.8 closure — an existing account confirms its address. */
import { useState } from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthContext from '../../contexts/AuthContext.jsx';
import ApiError from '../../api/ApiError.js';
import * as authApi from '../../api/auth.js';
import hy from '../../../public/locales/hy/common.json';
import EmailVerificationNotice from './EmailVerificationNotice.jsx';

vi.mock('../../api/auth.js');

const EMAIL = 'ani@example.test';
const { emailNotice: NOTICE } = hy.auth;
const withEmail = (text) => text.replace('{{email}}', EMAIL);

// eslint-disable-next-line react/prop-types -- local test harness
function Account({ initialUser, children }) {
  const [user, setUser] = useState(initialUser);
  const refreshUser = async () =>
    setUser((current) => ({ ...current, is_email_verified: true }));
  return (
    // eslint-disable-next-line react/jsx-no-constructed-context-values -- re-rendered only by this harness
    <AuthContext.Provider value={{ user, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

function renderNotice(user) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Account initialUser={user}>
        <MemoryRouter initialEntries={['/hy/account/profile']}>
          <Routes>
            <Route
              path="/:locale/account/profile"
              element={<EmailVerificationNotice />}
            />
          </Routes>
        </MemoryRouter>
      </Account>
    </QueryClientProvider>,
  );
}

const UNVERIFIED = { email: EMAIL, is_email_verified: false };
const sendButton = () => screen.getByRole('button', { name: NOTICE.send });

beforeEach(() => vi.resetAllMocks());

describe('EmailVerificationNotice', () => {
  test.each([
    ['a visitor', null],
    ['a verified account', { email: EMAIL, is_email_verified: true }],
  ])('shows nothing to %s', (_case, user) => {
    const { container } = renderNotice(user);
    expect(container).toBeEmptyDOMElement();
  });

  test('sends the link in the language in use and says so only once it was sent', async () => {
    const user = userEvent.setup();
    authApi.requestEmailVerification.mockResolvedValue({
      data: { is_verified: false },
    });
    renderNotice(UNVERIFIED);
    expect(screen.getByText(withEmail(NOTICE.body))).toBeInTheDocument();
    await user.click(sendButton());

    expect(await screen.findByText(withEmail(NOTICE.sent))).toBeInTheDocument();
    expect(authApi.requestEmailVerification).toHaveBeenCalledWith({
      locale: 'hy',
    });
  });

  test('a failed email is reported and can be asked for again', async () => {
    const user = userEvent.setup();
    authApi.requestEmailVerification.mockRejectedValue(
      new ApiError({
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'x',
        status: 503,
      }),
    );
    renderNotice(UNVERIFIED);
    await user.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      hy.apiErrors.codes.EMAIL_DELIVERY_FAILED,
    );
    expect(sendButton()).toBeEnabled();
  });

  test('disappears when the address turns out to be confirmed already', async () => {
    const user = userEvent.setup();
    authApi.requestEmailVerification.mockResolvedValue({
      data: { is_verified: true },
    });
    const { container } = renderNotice(UNVERIFIED);
    await user.click(sendButton());
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
