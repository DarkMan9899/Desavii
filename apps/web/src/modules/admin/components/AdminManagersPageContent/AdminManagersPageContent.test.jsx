import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import AdminManagersPageContent from './AdminManagersPageContent.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  useManagersQuery,
  usePromoteToManagerMutation,
} from '../../../managers/index.js';
import { useAdminUsersQuery } from '../../queries/useAdminUsersQuery.js';

vi.mock('../../../managers/index.js', () => ({
  useManagersQuery: vi.fn(),
  usePromoteToManagerMutation: vi.fn(),
}));
vi.mock('../../queries/useAdminUsersQuery.js', () => ({
  useAdminUsersQuery: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const page = (results) => ({
  data: { pages: [{ results }] },
  isPending: false,
  isError: false,
  refetch: vi.fn(),
});

const MANAGERS = [
  {
    user_id: 5,
    first_name: 'Ana',
    last_name: 'Manager',
    email: 'ana@example.test',
    created_at: '2026-01-15T10:00:00.000Z',
    assigned_company_count: 2,
  },
];
const USERS = [
  {
    id: 42,
    first_name: 'Nare',
    last_name: 'Petrosyan',
    email: 'nare@example.test',
    role_codes: ['CUSTOMER'],
  },
  {
    id: 5,
    first_name: 'Ana',
    last_name: 'Manager',
    email: 'ana@example.test',
    role_codes: ['CUSTOMER', 'MANAGER'],
  },
];

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/managers']}>
      <ToastProvider>
        <Routes>
          <Route
            path="/:locale/admin/managers"
            element={<AdminManagersPageContent />}
          />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminManagersPageContent', () => {
  let mutateAsync;

  beforeEach(() => {
    mutateAsync = vi.fn().mockResolvedValue({});
    useAuth.mockReturnValue({ permissions: ['manager.assign'] });
    useManagersQuery.mockReturnValue(page(MANAGERS));
    useAdminUsersQuery.mockReturnValue(page(USERS));
    usePromoteToManagerMutation.mockReturnValue({ mutateAsync });
  });

  async function openDialog(user) {
    await user.click(screen.getByRole('button', { name: 'Ավելացնել մենեջեր' }));
    return screen.findByRole('dialog');
  }

  test('shows the empty state when there are no managers yet', () => {
    useManagersQuery.mockReturnValue(page([]));
    renderPage();
    expect(screen.getByText('Դեռ մենեջերներ չկան')).toBeInTheDocument();
  });

  test('renders each manager row with name, email, and assigned-company count', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Ana Manager' })).toHaveAttribute(
      'href',
      '/hy/admin/managers/5',
    );
    expect(screen.getByText('ana@example.test')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  test('a user is found by name and promoted; an existing manager cannot be chosen', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);

    const confirm = within(dialog).getByRole('button', { name: 'Բարձրացնել' });
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByRole('radio', { name: /Ana/ })).toBeDisabled();

    await user.click(within(dialog).getByRole('radio', { name: /Nare/ }));
    await user.click(confirm);

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(42));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('typing searches the users', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);

    await user.type(within(dialog).getByRole('textbox'), 'nare{Enter}');
    expect(useAdminUsersQuery).toHaveBeenLastCalledWith({
      keyword: 'nare',
      status: 'ACTIVE',
    });
  });

  test('a failure keeps the dialog open and says so in the interface language', async () => {
    mutateAsync.mockRejectedValue(new Error('Raw server words'));
    const user = userEvent.setup();
    renderPage();
    const dialog = await openDialog(user);

    await user.click(within(dialog).getByRole('radio', { name: /Nare/ }));
    await user.click(
      within(dialog).getByRole('button', { name: 'Բարձրացնել' }),
    );

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Raw server words')).toBeNull();
  });
});
