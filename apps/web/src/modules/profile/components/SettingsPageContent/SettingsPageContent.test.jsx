import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import * as accountSecurity from '../../../../api/accountSecurity.js';
import SettingsPageContent from './SettingsPageContent.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useChangePasswordMutation } from '../../mutations/useChangePasswordMutation.js';

vi.mock('../../../../api/accountSecurity.js');
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../mutations/useChangePasswordMutation.js', () => ({
  useChangePasswordMutation: vi.fn(),
  default: vi.fn(),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/en/account/settings']}>
        <ToastProvider>
          <ConfirmProvider>
            <Routes>
              <Route
                path="/:locale/account/settings"
                element={<SettingsPageContent />}
              />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SettingsPageContent (apps/web/src/modules/profile)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ user: { id: 1 } });
    accountSecurity.getTwoFactorStatus.mockResolvedValue({
      data: { is_enabled: false, is_mandatory: false },
    });
    accountSecurity.listSessions.mockResolvedValue({ data: [] });
  });

  test('renders the password form and the danger zone', () => {
    useChangePasswordMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
    });
    renderPage();

    expect(screen.getByLabelText(/Ընթացիկ գաղտնաբառ/)).toBeInTheDocument();
    expect(screen.getByText('Վտանգավոր գոտի')).toBeInTheDocument();
  });

  test('names the two-factor and the active-session panels', async () => {
    useChangePasswordMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
    });
    renderPage();

    const twoFactor = screen.getByRole('region', {
      name: 'Երկգործոն նույնականացում',
    });
    expect(
      await within(twoFactor).findByRole('button', { name: 'Կարգավորել' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Ակտիվ աշխատաշրջաններ' }),
    ).toBeInTheDocument();
  });

  test('a password the server finds too common is reported on its field', async () => {
    useChangePasswordMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: {
        code: 'VALIDATION_FAILED',
        status: 422,
        details: [{ field: 'body.newPassword', issue: 'password_too_common' }],
      },
    });
    renderPage();

    const field = screen.getByLabelText(/Նոր գաղտնաբառ/);
    expect(field).toHaveAccessibleDescription(
      'Այս գաղտնաբառը չափազանց տարածված է կամ հեշտ կռահելի։ Ընտրեք ուրիշը։',
    );
    expect(field).toHaveFocus();
  });

  test('a successful password change shows a success toast', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useChangePasswordMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
    });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/Ընթացիկ գաղտնաբառ/), 'OldPass!2024');
    await user.type(
      screen.getByLabelText(/Նոր գաղտնաբառ/),
      'NewStrongPass!2024',
    );
    await user.type(
      screen.getByLabelText(/Հաստատեք նոր գաղտնաբառը/),
      'NewStrongPass!2024',
    );
    await user.click(screen.getByRole('button', { name: 'Փոխել գաղտնաբառը' }));

    expect(
      await screen.findByText('Ձեր գաղտնաբառը փոխվել է։'),
    ).toBeInTheDocument();
  });
});
