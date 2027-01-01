import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminUserDetailContent from './AdminUserDetailContent.jsx';
import { useAdminUserDetailQuery } from '../../queries/useAdminUserDetailQuery.js';
import { useAdminUserBookingsQuery } from '../../queries/useAdminUserBookingsQuery.js';
import { useAdminUserPartnershipsQuery } from '../../queries/useAdminUserPartnershipsQuery.js';
import { useUpdateUserStatusMutation } from '../../mutations/useUpdateUserStatusMutation.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../queries/useAdminUserDetailQuery.js', () => ({
  useAdminUserDetailQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminUserBookingsQuery.js', () => ({
  useAdminUserBookingsQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminUserPartnershipsQuery.js', () => ({
  useAdminUserPartnershipsQuery: vi.fn(),
}));
vi.mock('../../mutations/useUpdateUserStatusMutation.js', () => ({
  useUpdateUserStatusMutation: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/users/1']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/users/:id"
              element={<AdminUserDetailContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminUserDetailContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({
      permissions: ['user.suspend', 'booking.view_all', 'listing.moderate'],
      user: { id: 99 },
    });
  });

  test('shows a retryable error state', () => {
    const refetch = vi.fn();
    useAdminUserDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    useAdminUserBookingsQuery.mockReturnValue({
      data: undefined,
      isPending: true,
    });
    useAdminUserPartnershipsQuery.mockReturnValue({
      data: undefined,
      isPending: true,
    });
    useUpdateUserStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(
      screen.getByText('Չհաջողվեց բեռնել այս օգտատիրոջը։'),
    ).toBeInTheDocument();
  });

  test('renders profile, real booking history, and real partnerships', () => {
    useAdminUserDetailQuery.mockReturnValue({
      data: {
        id: 1,
        email: 'vendor@travelhub.dev',
        first_name: 'Dev',
        last_name: 'Vendor',
        status_code: 'ACTIVE',
        role_codes: ['CUSTOMER'],
        created_at: '2026-01-15T10:00:00.000Z',
        last_login_at: '2026-09-03T09:30:00.000Z',
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminUserBookingsQuery.mockReturnValue({
      data: [
        {
          id: 1,
          booking_reference: 'BK-1',
          status: 'CONFIRMED',
          total_amount: '1000.00',
          currency: 'AMD',
          requested_at: '2026-03-01T10:00:00.000Z',
        },
      ],
      isPending: false,
    });
    useAdminUserPartnershipsQuery.mockReturnValue({
      data: [
        {
          partner_id: 1,
          display_name: 'Yerevan Boutique Hospitality',
          role: 'OWNER',
        },
      ],
      isPending: false,
    });
    useUpdateUserStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(screen.getByText('vendor@travelhub.dev')).toBeInTheDocument();
    expect(screen.getByText('BK-1')).toBeInTheDocument();
    expect(
      screen.getByText('Yerevan Boutique Hospitality'),
    ).toBeInTheDocument();
    // Localized role label, not the raw `partner_employee_roles.code` —
    // a real gap the 2026 Admin redesign fixed (was asserting the raw
    // 'OWNER' string here before).
    expect(screen.getByText('Սեփականատեր')).toBeInTheDocument();
    // When they registered, and when they last signed in.
    expect(screen.getByText(/15 հնվ/)).toBeInTheDocument();
    expect(screen.getByText(/03 սեպ/)).toBeInTheDocument();
    // An amount always names its currency.
    expect(screen.getByText(/1[\s,.]?000/)).toHaveTextContent('֏');
  });

  test('a list that failed to load says so instead of looking empty', async () => {
    const refetch = vi.fn();
    useAdminUserDetailQuery.mockReturnValue({
      data: {
        id: 3,
        email: 'customer@travelhub.dev',
        first_name: 'Dev',
        last_name: 'Customer',
        status_code: 'BANNED',
        role_codes: ['MANAGER'],
        created_at: '2026-02-20T14:00:00.000Z',
        last_login_at: null,
      },
      isPending: false,
      isError: false,
    });
    useAdminUserBookingsQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    useAdminUserPartnershipsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdateUserStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(screen.queryByText('Ամրագրումներ դեռ չկան։')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    // A banned account can be given back, never "suspended"; its role is in words.
    expect(screen.getByRole('button', { name: 'Ակտիվացնել' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Կասեցնել' })).toBeNull();
    expect(screen.getByText('Մենեջեր')).toBeInTheDocument();
    expect(screen.getByText('Երբեք մուտք չի գործել')).toBeInTheDocument();
  });

  test('shows empty states when there is no booking history or partnerships', () => {
    useAdminUserDetailQuery.mockReturnValue({
      data: {
        id: 3,
        email: 'customer@travelhub.dev',
        first_name: 'Dev',
        last_name: 'Customer',
        status_code: 'ACTIVE',
        role_codes: ['CUSTOMER'],
        created_at: '2026-02-20T14:00:00.000Z',
        last_login_at: null,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminUserBookingsQuery.mockReturnValue({ data: [], isPending: false });
    useAdminUserPartnershipsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdateUserStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(screen.getByText('Ամրագրումներ դեռ չկան։')).toBeInTheDocument();
    expect(
      screen.getByText('Չի հանդիսանում որևէ գործընկեր կազմակերպության անդամ։'),
    ).toBeInTheDocument();
  });
});
