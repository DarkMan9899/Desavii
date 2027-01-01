import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminReviewDetailContent from './AdminReviewDetailContent.jsx';
import { useAdminReviewDetailQuery } from '../../queries/useAdminReviewDetailQuery.js';
import { useUpdateReviewModerationStatusMutation } from '../../mutations/useUpdateReviewModerationStatusMutation.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import hy from '../../../../../public/locales/hy/common.json';

vi.mock('../../queries/useAdminReviewDetailQuery.js', () => ({
  useAdminReviewDetailQuery: vi.fn(),
}));
vi.mock('../../mutations/useUpdateReviewModerationStatusMutation.js', () => ({
  useUpdateReviewModerationStatusMutation: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const BASE_REVIEW = {
  id: 4,
  customer_user_id: 9,
  listing_id: 12,
  rating: 4,
  title: null,
  content: 'Great stay, would come back.',
  status: 'FLAGGED',
  customer_display_name: 'Ana Smith',
  listing_title: 'Boutique Room',
  moderation_notes: null,
  moderated_at: null,
  moderated_by: null,
  report_count: 0,
  open_report_count: 0,
  created_at: '2026-07-01T10:00:00.000Z',
  updated_at: '2026-07-02T09:00:00.000Z',
  reports: [],
};
const REPORT = {
  id: 1,
  reporter_user_id: 21,
  reason: 'SPAM',
  details: null,
  created_at: '2026-07-02T09:00:00.000Z',
  resolved_at: null,
};
const moderationTexts = hy.admin.reviewModeration;
const reportTexts = hy.moderator.review;

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/reviews/4']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/reviews/:id"
              element={<AdminReviewDetailContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminReviewDetailContent (apps/web/src/modules/admin)', () => {
  let mutateAsync;

  beforeEach(() => {
    mutateAsync = vi.fn().mockResolvedValue({});
    useUpdateReviewModerationStatusMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
      variables: undefined,
    });
    useAuth.mockReturnValue({
      permissions: ['review.moderate', 'user.view', 'listing.moderate'],
    });
  });

  test('renders identity, author, and listing links', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: BASE_REVIEW,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByText('Great stay, would come back.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ana Smith' })).toHaveAttribute(
      'href',
      '/hy/admin/users/9',
    );
    expect(screen.getByRole('link', { name: 'Boutique Room' })).toHaveAttribute(
      'href',
      '/hy/admin/listings/12',
    );
  });

  test('shows no reports empty state when the review has none', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: BASE_REVIEW,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByText('Այս կարծիքի վերաբերյալ բողոքներ չկան։'),
    ).toBeInTheDocument();
  });

  test('renders each report with a localized reason (not the raw English reason_name) and a reporter link', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: {
        ...BASE_REVIEW,
        reports: [
          {
            id: 1,
            reporter_user_id: 21,
            reason: 'SPAM',
            reason_name: 'Spam or advertising',
            details: 'Looks like a bot review.',
            created_at: '2026-07-02T09:00:00.000Z',
            resolved_at: null,
          },
        ],
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(screen.getByText('Սպամ')).toBeInTheDocument();
    expect(screen.queryByText('Spam or advertising')).not.toBeInTheDocument();
    expect(screen.getByText('Looks like a bot review.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Օգտատեր #21' })).toHaveAttribute(
      'href',
      '/hy/admin/users/21',
    );
  });

  test('approving calls the mutation with the real review id', async () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: BASE_REVIEW,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Հաստատել' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Հաստատել' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    expect(mutateAsync).toHaveBeenCalledWith({
      id: 4,
      status: 'APPROVED',
      seenUpdatedAt: BASE_REVIEW.updated_at,
    });
  });

  test.each([
    ['APPROVED', 'keep'],
    ['REJECTED', 'keepHidden'],
  ])(
    'a reported review that is %s can stay as it is, which answers its reports',
    async (status, kind) => {
      useAdminReviewDetailQuery.mockReturnValue({
        data: {
          ...BASE_REVIEW,
          status,
          report_count: 1,
          open_report_count: 1,
          reports: [REPORT],
        },
      });
      const user = userEvent.setup();
      renderPage();

      const label = moderationTexts[`${kind}Action`];
      await user.click(screen.getByRole('button', { name: label }));
      const dialog = await screen.findByRole('dialog', {
        name: moderationTexts[`${kind}DialogTitle`],
      });
      await user.type(within(dialog).getByRole('textbox'), 'Unfounded');
      await user.click(within(dialog).getByRole('button', { name: label }));

      // The version that was read goes along: a decision made meanwhile by
      // somebody else is not replaced.
      expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
        id: 4,
        status,
        notes: 'Unfounded',
        seenUpdatedAt: BASE_REVIEW.updated_at,
      });
      expect(
        await screen.findByText(moderationTexts[`${kind}Success`]),
      ).toBeInTheDocument();
    },
  );

  test('nothing is left to keep once every report is answered', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: {
        ...BASE_REVIEW,
        status: 'APPROVED',
        report_count: 2,
        reports: [
          { ...REPORT, resolved_at: '2026-07-03T09:00:00.000Z' },
          { ...REPORT, id: 2, resolved_at: '2026-07-03T09:00:00.000Z' },
        ],
      },
    });
    renderPage();

    expect(
      screen.queryByRole('button', { name: moderationTexts.keepAction }),
    ).toBeNull();
    expect(screen.getAllByText(reportTexts.reportAnswered)).toHaveLength(2);
    expect(screen.queryByText(reportTexts.reportOpen)).toBeNull();
  });

  test('moderation actions are hidden without review.moderate', () => {
    useAuth.mockReturnValue({ permissions: [] });
    useAdminReviewDetailQuery.mockReturnValue({
      data: BASE_REVIEW,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.queryByRole('button', { name: 'Հաստատել' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Մերժել' }),
    ).not.toBeInTheDocument();
  });

  test('renders a 404 empty state for a genuine not-found error', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 404 },
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Այս գրառումը չի գտնվել' }),
    ).toBeInTheDocument();
  });

  test('renders a retryable error state for a non-404 error', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 500 },
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  test('a decided review offers only the opposite decision', () => {
    useAdminReviewDetailQuery.mockReturnValue({
      data: { ...BASE_REVIEW, status: 'APPROVED' },
      isPending: false,
      isError: false,
    });
    renderPage();
    expect(screen.queryByRole('button', { name: 'Հաստատել' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Մերժել' })).toBeVisible();
  });

  test('a moderator, who may not open users, sees the author as plain text', () => {
    useAuth.mockReturnValue({ permissions: ['review.moderate'] });
    useAdminReviewDetailQuery.mockReturnValue({
      data: BASE_REVIEW,
      isPending: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByText('Ana Smith')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ana Smith' })).toBeNull();
  });
});
