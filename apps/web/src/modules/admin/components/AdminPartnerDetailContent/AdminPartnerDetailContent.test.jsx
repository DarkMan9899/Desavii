import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminPartnerDetailContent from './AdminPartnerDetailContent.jsx';
import { useAdminPartnerDetailQuery } from '../../queries/useAdminPartnerDetailQuery.js';
import { useAdminPartnerBookingsQuery } from '../../queries/useAdminPartnerBookingsQuery.js';
import { useUpdatePartnerVerificationStatusMutation } from '../../mutations/useUpdatePartnerVerificationStatusMutation.js';
import { useUpdatePartnerModerationStatusMutation } from '../../mutations/useUpdatePartnerModerationStatusMutation.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import hy from '../../../../../public/locales/hy/common.json';

vi.mock('../../queries/useAdminPartnerDetailQuery.js', () => ({
  useAdminPartnerDetailQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminPartnerBookingsQuery.js', () => ({
  useAdminPartnerBookingsQuery: vi.fn(),
}));
vi.mock(
  '../../mutations/useUpdatePartnerVerificationStatusMutation.js',
  () => ({
    useUpdatePartnerVerificationStatusMutation: vi.fn(),
  }),
);
vi.mock('../../mutations/useUpdatePartnerModerationStatusMutation.js', () => ({
  useUpdatePartnerModerationStatusMutation: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/partners/1']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/partners/:id"
              element={<AdminPartnerDetailContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminPartnerDetailContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({
      permissions: ['partner.verify', 'partner.moderate', 'booking.view_all'],
    });
  });

  test('shows a retryable error state', () => {
    const refetch = vi.fn();
    useAdminPartnerDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: undefined,
      isPending: true,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(
      screen.getByText('Չհաջողվեց բեռնել այս գործընկերոջը։'),
    ).toBeInTheDocument();
  });

  test('renders profile, owner, stats, and real booking history', () => {
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 1,
        slug: 'yerevan-boutique-hospitality',
        display_name: 'Yerevan Boutique Hospitality',
        email: 'vendor@travelhub.dev',
        verification_status: 'APPROVED',
        moderation_status: 'APPROVED',
        total_listing_count: 8,
        published_listing_count: 5,
        owner: {
          email: 'vendor@travelhub.dev',
          first_name: 'Dev',
          last_name: 'Vendor',
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [
        {
          id: 1,
          booking_reference: 'BK-1',
          status: 'CONFIRMED',
          total_amount: '1000.00',
          currency: 'AMD',
        },
      ],
      isPending: false,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(screen.getByText('vendor@travelhub.dev')).toBeInTheDocument();
    expect(
      screen.getByText('Dev Vendor (vendor@travelhub.dev)', {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('BK-1')).toBeInTheDocument();
  });

  test('shows an empty state when there is no booking history', () => {
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 2,
        slug: 'ararat-grand-hotels',
        display_name: 'Ararat Grand Hotels',
        email: 'partner.hotels@example.com',
        verification_status: 'PENDING',
        moderation_status: 'APPROVED',
        total_listing_count: 0,
        published_listing_count: 0,
        owner: null,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(
      screen.getByText('Սեփականատեր գրանցված չէ', { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ամրագրումներ դեռ չկան։')).toBeInTheDocument();
  });

  test('P1.2: shows the "Request changes" action only while PENDING, and shows an existing review note', () => {
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 3,
        slug: 'sevan-lakeside-tours',
        display_name: 'Sevan Lakeside Tours',
        email: 'partner.sevan@example.com',
        verification_status: 'PENDING',
        moderation_status: 'APPROVED',
        review_note: 'Please add a valid phone number.',
        total_listing_count: 0,
        published_listing_count: 0,
        owner: null,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(
      screen.getByRole('button', { name: 'Պահանջել փոփոխություններ' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Please add a valid phone number.'),
    ).toBeInTheDocument();
  });

  test('P1.2: hides every verification action while the application is still DRAFT/NEEDS_CHANGES', () => {
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 4,
        slug: 'dilijan-cabins',
        display_name: 'Dilijan Cabins',
        email: 'partner.dilijan@example.com',
        verification_status: 'NEEDS_CHANGES',
        moderation_status: 'APPROVED',
        review_note: 'Please add a valid phone number.',
        total_listing_count: 0,
        published_listing_count: 0,
        owner: null,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    expect(
      screen.queryByRole('button', { name: 'Հաստատել' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Մերժել' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Պահանջել փոփոխություններ' }),
    ).not.toBeInTheDocument();
    // Nothing to suspend or restore before an approval (Phase 03.1).
    expect(screen.queryByRole('button', { name: 'Կասեցնել' })).toBeNull();
  });

  test('P1.2: typing a review note in the "Request changes" dialog actually reaches the mutation', async () => {
    const user = userEvent.setup();
    const mutateAsync = vi.fn().mockResolvedValue({});
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 3,
        slug: 'sevan-lakeside-tours',
        display_name: 'Sevan Lakeside Tours',
        email: 'partner.sevan@example.com',
        verification_status: 'PENDING',
        moderation_status: 'APPROVED',
        review_note: null,
        total_listing_count: 0,
        published_listing_count: 0,
        owner: null,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    useUpdatePartnerVerificationStatusMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useUpdatePartnerModerationStatusMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Պահանջել փոփոխություններ' }),
    );

    const textarea = await screen.findByLabelText(
      /Պատճառը՝ ընկերության սեփականատիրոջ համար/,
    );
    await user.type(textarea, 'Please add a valid phone number.');
    expect(textarea).toHaveValue('Please add a valid phone number.');

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Պահանջել փոփոխություններ',
      }),
    );

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        id: 3,
        status: 'NEEDS_CHANGES',
        reviewNote: 'Please add a valid phone number.',
      });
    });
  });

  function mockPartner(overrides) {
    useAdminPartnerDetailQuery.mockReturnValue({
      data: {
        id: 5,
        display_name: 'Dilijan Cabins',
        verification_status: 'APPROVED',
        moderation_status: 'APPROVED',
        total_listing_count: 0,
        published_listing_count: 0,
        owner: null,
        ...overrides,
      },
      isPending: false,
      isError: false,
    });
    useAdminPartnerBookingsQuery.mockReturnValue({
      data: [],
      isPending: false,
    });
    const mutation = { mutateAsync: vi.fn(), isPending: false };
    useUpdatePartnerVerificationStatusMutation.mockReturnValue(mutation);
    useUpdatePartnerModerationStatusMutation.mockReturnValue(mutation);
  }

  test.each([
    ['APPROVED', 'APPROVED', 'ACTIVE', 'Տեսանելի', 'Կասեցնել'],
    ['APPROVED', 'FLAGGED', 'SUSPENDED', 'Կասեցված', 'Վերականգնել'],
    ['REJECTED', 'APPROVED', 'NOT_APPROVED', 'Տեսանելի չէ', null],
    ['REJECTED', 'FLAGGED', 'NOT_APPROVED', 'Կասեցված', null],
  ])(
    'a company in %s and %s: the visibility is truthful and only an approved one can be suspended or restored',
    (verification, moderation, standing, label, action) => {
      mockPartner({
        verification_status: verification,
        moderation_status: moderation,
        standing,
      });
      renderPage();
      expect(screen.getByText(label)).toBeVisible();
      const offered = ['Կասեցնել', 'Վերականգնել'].filter((name) =>
        screen.queryByRole('button', { name }),
      );
      expect(offered).toEqual(action ? [action] : []);
    },
  );

  test('a suspended company shows the reason its owner was given', () => {
    mockPartner({
      verification_status: 'APPROVED',
      moderation_status: 'FLAGGED',
      standing: 'SUSPENDED',
      suspension_reason: 'No such address',
    });
    renderPage();
    expect(screen.getByText('No such address')).toBeVisible();
  });

  test('leads to all listings of this company, by its number', () => {
    useAuth.mockReturnValue({
      permissions: ['partner.moderate', 'listing.moderate'],
    });
    mockPartner({
      verification_status: 'APPROVED',
      moderation_status: 'APPROVED',
      total_listing_count: 2,
    });
    renderPage();
    const { pathname, searchParams } = new URL(
      screen.getByRole('link', { name: hy.admin.partnerDetail.viewListings })
        .href,
    );
    expect(pathname).toBe('/hy/admin/listings');
    expect(Object.fromEntries(searchParams)).toEqual({
      status: '',
      partnerId: String(useAdminPartnerDetailQuery().data.id),
    });
  });

  test('a decided application offers only the opposite decision', () => {
    mockPartner();
    const { unmount } = renderPage();
    expect(screen.queryByRole('button', { name: 'Հաստատել' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Մերժել' })).toBeVisible();
    unmount();

    mockPartner({ verification_status: 'REJECTED' });
    renderPage();
    expect(screen.getByRole('button', { name: 'Հաստատել' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Մերժել' })).toBeNull();
  });

  test('a role that may not see bookings neither requests nor sees them', () => {
    useAuth.mockReturnValue({
      permissions: ['partner.verify', 'partner.moderate'],
    });
    mockPartner();
    renderPage();

    expect(useAdminPartnerBookingsQuery).toHaveBeenLastCalledWith('1', {
      enabled: false,
    });
    expect(screen.queryByText('Վերջին ամրագրումները')).toBeNull();
  });
});
