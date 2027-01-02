import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminManagerDetailContent from './AdminManagerDetailContent.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  useAssignCompanyMutation,
  useManagerDetailQuery,
  useUnassignCompanyMutation,
} from '../../../managers/index.js';
import { useAdminPartnersQuery } from '../../queries/useAdminPartnersQuery.js';

vi.mock('../../../managers/index.js', () => ({
  useManagerDetailQuery: vi.fn(),
  useAssignCompanyMutation: vi.fn(),
  useUnassignCompanyMutation: vi.fn(),
}));
vi.mock('../../queries/useAdminPartnersQuery.js', () => ({
  useAdminPartnersQuery: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const DETAIL = {
  manager: {
    user_id: 5,
    first_name: 'Ana',
    last_name: 'Manager',
    email: 'ana@example.test',
  },
  assignments: [
    {
      partner_id: 7,
      display_name: 'Lori Cabins',
      verification_status: 'REJECTED',
      assigned_at: '2026-03-02T10:00:00.000Z',
    },
  ],
  dashboard: { counts: { companies: 1, bookings: 12 } },
  listings_created_count: 3,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/managers/5']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/managers/:id"
              element={<AdminManagerDetailContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminManagerDetailContent', () => {
  const assign = vi.fn();
  const unassign = vi.fn();

  beforeEach(() => {
    assign.mockReset().mockResolvedValue({});
    unassign.mockReset().mockResolvedValue({});
    useAuth.mockReturnValue({
      permissions: ['manager.assign', 'partner.verify', 'partner.moderate'],
    });
    useManagerDetailQuery.mockReturnValue({ data: DETAIL, isPending: false });
    useAssignCompanyMutation.mockReturnValue({ mutateAsync: assign });
    useUnassignCompanyMutation.mockReturnValue({ mutateAsync: unassign });
    useAdminPartnersQuery.mockReturnValue({
      data: {
        pages: [
          {
            results: [
              { id: 7, display_name: 'Lori Cabins', email: 'l@example.test' },
              { id: 8, display_name: 'Sevan Tours', email: 's@example.test' },
            ],
          },
        ],
      },
      isPending: false,
      isError: false,
    });
  });

  test('shows the numbers, the companies and their real verification status', () => {
    renderPage();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lori Cabins' })).toHaveAttribute(
      'href',
      '/hy/admin/partners/7',
    );
    expect(screen.getByText('Մերժված')).toBeInTheDocument();
  });

  test('assigns a company found by name, never one already assigned', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Հանձնարարել ընկերություն' }),
    );
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByRole('radio', { name: /Lori/ })).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: /Sevan/ }));
    await user.click(
      within(dialog).getByRole('button', { name: 'Հանձնարարել' }),
    );

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith({ userId: 5, partnerId: 8 }),
    );
  });

  test('removes a company only after confirmation', async () => {
    const user = userEvent.setup();
    renderPage();
    const [action] = screen.getAllByRole('button', {
      name: 'Չեղարկել հանձնարարումը',
    });
    await user.click(action);
    expect(unassign).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Չեղարկել հանձնարարումը' }),
    );
    await waitFor(() =>
      expect(unassign).toHaveBeenCalledWith({ userId: 5, partnerId: 7 }),
    );
  });

  test('a manager who does not exist is reported as not found', () => {
    useManagerDetailQuery.mockReturnValue({
      data: undefined,
      isError: true,
      error: { status: 404 },
    });
    renderPage();
    expect(screen.getByText('Այս գրառումը չի գտնվել')).toBeInTheDocument();
  });
});
