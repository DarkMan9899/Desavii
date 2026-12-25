/** Phase 1.8 closure — the link an existing account asked for. */
import { useState } from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AuthContext from '../../../../contexts/AuthContext.jsx';
import ApiError from '../../../../api/ApiError.js';
import * as authApi from '../../../../api/auth.js';
import hy from '../../../../../public/locales/hy/common.json';
import ConfirmEmailPageContent from './ConfirmEmailPageContent.jsx';

vi.mock('../../../../api/auth.js');

const EMAIL = 'ani@example.test';
const UNVERIFIED = { email: EMAIL, is_email_verified: false };
const { emailNotice: NOTICE, verifyEmail: VERIFY } = hy.auth;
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

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Account initialUser={UNVERIFIED}>
        <MemoryRouter initialEntries={['/hy/account/verify-email/link-token']}>
          <Routes>
            <Route
              path="/:locale/account/verify-email/:token"
              element={<ConfirmEmailPageContent />}
            />
          </Routes>
        </MemoryRouter>
      </Account>
    </QueryClientProvider>,
  );
}

const sendButton = () => screen.getByRole('button', { name: NOTICE.send });

beforeEach(() => vi.resetAllMocks());

describe('the page that link opens', () => {
  const confirmButton = () =>
    screen.getByRole('button', { name: VERIFY.accountSubmit });

  test('changes nothing until it is confirmed, then says it is done', async () => {
    const user = userEvent.setup();
    authApi.confirmEmailVerification.mockResolvedValue({
      data: { is_verified: true },
    });
    renderPage();
    expect(authApi.confirmEmailVerification).not.toHaveBeenCalled();
    await user.click(confirmButton());

    expect(
      await screen.findByText(withEmail(VERIFY.confirmed)),
    ).toBeInTheDocument();
    expect(authApi.confirmEmailVerification).toHaveBeenCalledWith({
      token: 'link-token',
    });
  });

  test('a link that no longer works offers a new one', async () => {
    const user = userEvent.setup();
    authApi.confirmEmailVerification.mockRejectedValue(
      new ApiError({
        code: 'VERIFICATION_LINK_INVALID',
        message: 'x',
        status: 404,
      }),
    );
    renderPage();
    await user.click(confirmButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      hy.apiErrors.codes.VERIFICATION_LINK_INVALID,
    );
    expect(sendButton()).toBeInTheDocument();
  });
});
