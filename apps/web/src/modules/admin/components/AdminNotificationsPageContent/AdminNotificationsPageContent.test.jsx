import { beforeEach, describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useCreateAnnouncementMutation } from '../../mutations/useCreateAnnouncementMutation.js';
import AdminNotificationsPageContent from './AdminNotificationsPageContent.jsx';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../mutations/useCreateAnnouncementMutation.js', () => ({
  useCreateAnnouncementMutation: vi.fn(),
}));
/* eslint-disable react/prop-types -- trivial test double, not a real component */
vi.mock('../../../notifications/index.js', () => ({
  NotificationsPageContent: ({ audience, breadcrumbs, actions }) => (
    <div>
      <p>{`list for ${audience}`}</p>
      <p>{breadcrumbs.map(({ href }) => href).join(' ')}</p>
      {actions}
    </div>
  ),
}));
/* eslint-enable react/prop-types */

const send = vi.fn();

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/notifications']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/notifications"
              element={<AdminNotificationsPageContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function openDialog(user) {
  await user.click(
    screen.getByRole('button', { name: 'Գրել ընդհանուր ծանուցում' }),
  );
  return screen.getByRole('dialog', { name: 'Գրել ընդհանուր ծանուցում' });
}

describe('AdminNotificationsPageContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ roles: ['ADMIN'], permissions: [] });
    send.mockResolvedValue({ data: { recipient_count: 1200 } });
    useCreateAnnouncementMutation.mockReturnValue({
      mutateAsync: send,
      isPending: false,
    });
  });

  test('shows the shared list with the path from the Dashboard', () => {
    renderPage();
    expect(screen.getByText('list for admin')).toBeInTheDocument();
    expect(
      screen.getByText('/hy/admin /hy/admin/notifications'),
    ).toBeInTheDocument();
  });

  test('only administrators can write an announcement', () => {
    useAuth.mockReturnValue({ roles: ['SUPPORT'], permissions: [] });
    renderPage();
    expect(
      screen.queryByRole('button', { name: 'Գրել ընդհանուր ծանուցում' }),
    ).toBeNull();
  });

  test('nothing is sent before it is confirmed, and the result names the number of recipients', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(/^Վերնագիր/), ' Տոներ ');
    await user.click(within(dialog).getByRole('button', { name: 'Ուղարկել' }));

    const confirmation = await screen.findByRole('dialog', {
      name: 'Ուղարկե՞լ այս ծանուցումը',
    });
    expect(send).not.toHaveBeenCalled();
    await user.click(
      within(confirmation).getByRole('button', { name: 'Ուղարկել' }),
    );

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith({
        audience: { type: 'ALL' },
        priorityCode: 'NORMAL',
        payload: { title: 'Տոներ', body: undefined },
      }),
    );
    expect(await screen.findByText(/Ստացողներ՝ 1.?200/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('for chosen roles it waits for one and names it before sending', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(/^Վերնագիր/), 'Հանդիպում');
    await user.click(
      within(dialog).getByRole('combobox', { name: 'Ստացողներ' }),
    );
    await user.click(screen.getByRole('option', { name: 'Որոշակի դերեր' }));
    expect(
      within(dialog).getByRole('button', { name: 'Ուղարկել' }),
    ).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Մենեջեր' }));
    await user.click(within(dialog).getByRole('button', { name: 'Ուղարկել' }));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Ուղարկե՞լ այս ծանուցումը',
    });
    expect(confirmation).toHaveTextContent('Մենեջեր');
    await user.click(
      within(confirmation).getByRole('button', { name: 'Ուղարկել' }),
    );
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          audience: { type: 'ROLE', roles: ['MANAGER'] },
        }),
      ),
    );
  });

  test('a failed announcement stays open with its text', async () => {
    send.mockRejectedValue({});
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(/^Վերնագիր/), 'Տոներ');
    await user.click(within(dialog).getByRole('button', { name: 'Ուղարկել' }));
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Ուղարկե՞լ այս ծանուցումը' }),
      ).getByRole('button', { name: 'Ուղարկել' }),
    );
    expect(
      await screen.findByText(/Չհաջողվեց ուղարկել ծանուցումը/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Վերնագիր/)).toHaveValue('Տոներ');
  });
});
