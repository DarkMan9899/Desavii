/** Phase 1.8 — the user's own sessions: seeing them and ending them. */
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import * as accountSecurity from '../../../../api/accountSecurity.js';
import hy from '../../../../../public/locales/hy/common.json';
import ActiveSessions from './ActiveSessions.jsx';

vi.mock('../../../../api/accountSecurity.js');
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const { sessions: TEXT } = hy.auth;
const LAST_USED = '2026-01-15T10:00:00.000Z';
const CURRENT = {
  id: 'current',
  is_current: true,
  user_agent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  last_used_at: LAST_USED,
};
const PHONE = {
  id: 'phone',
  is_current: false,
  user_agent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  last_used_at: LAST_USED,
};
const END_PHONE = TEXT.endNamed.replace('{{device}}', 'Safari, iPhone');
const HOME = 'home page';
const logoutAll = vi.fn();

function renderSessions(sessions) {
  accountSecurity.listSessions.mockResolvedValue({ data: sessions });
  render(
    <MemoryRouter initialEntries={['/hy/account/settings']}>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/:locale" element={<p>{HOME}</p>} />
              <Route
                path="/:locale/account/settings"
                element={<ActiveSessions />}
              />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({ logoutAll });
});

describe('ActiveSessions', () => {
  test('marks this device and offers to sign out only the others', async () => {
    renderSessions([CURRENT, PHONE]);
    const [current, phone] = await screen.findAllByRole('listitem');

    expect(current).toHaveTextContent('Chrome, Windows');
    expect(within(current).getByText(TEXT.current)).toBeInTheDocument();
    expect(within(current).queryByRole('button')).toBeNull();
    expect(
      within(phone).getByRole('button', { name: END_PHONE }),
    ).toBeInTheDocument();
  });

  test('signing out a device removes it from the list', async () => {
    const user = userEvent.setup();
    accountSecurity.endSession.mockResolvedValue({ data: {} });
    renderSessions([CURRENT, PHONE]);
    const button = await screen.findByRole('button', { name: END_PHONE });
    accountSecurity.listSessions.mockResolvedValue({ data: [CURRENT] });
    await user.click(button);

    expect(accountSecurity.endSession.mock.calls[0][0]).toBe('phone');
    expect(await screen.findByText(TEXT.ended)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: END_PHONE })).toBeNull(),
    );
  });

  test('a failed sign-out is never reported as done', async () => {
    const user = userEvent.setup();
    accountSecurity.endSession.mockRejectedValue(new Error('offline'));
    renderSessions([CURRENT, PHONE]);
    await user.click(await screen.findByRole('button', { name: END_PHONE }));

    expect(await screen.findByText(TEXT.endFailed)).toBeInTheDocument();
    expect(screen.queryByText(TEXT.ended)).toBeNull();
    expect(screen.getByRole('button', { name: END_PHONE })).toBeInTheDocument();
  });

  test('signing out everywhere asks first, then leaves for the homepage', async () => {
    const user = userEvent.setup();
    logoutAll.mockImplementation(async ({ navigateAway }) => navigateAway());
    renderSessions([CURRENT]);
    await user.click(await screen.findByRole('button', { name: TEXT.endAll }));

    const dialog = await screen.findByRole('dialog', {
      name: TEXT.endAllTitle,
    });
    expect(dialog).toHaveTextContent(TEXT.endAllMessage);
    expect(logoutAll).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: TEXT.endAll }));
    expect(await screen.findByText(HOME)).toBeInTheDocument();
  });

  test('a device it cannot name is still listed', async () => {
    renderSessions([{ ...PHONE, user_agent: null }]);
    expect(await screen.findByText(TEXT.unknownDevice)).toBeInTheDocument();
  });
});
