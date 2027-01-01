/**
 * AdminReviewModerationPageContent — `/:locale/admin/reviews`. Guest
 * reviews, opening on the ones somebody reported. A row leads to the
 * review with its reports; approving and rejecting also work from here.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { RatingStars } from '@desavii/ui/components/data-display';
import { ratingLabel } from '../../../../utils/formatRating.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import useReviewModeration from '../../hooks/useReviewModeration.jsx';
import { useAdminReviewsQuery } from '../../queries/useAdminReviewsQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const REPORTED_ONLY = 'true';
const DEFAULT_FILTERS = {
  moderationStatus: '',
  hasReports: REPORTED_ONLY,
  sort: DEFAULT_SORT,
};
const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'];
const CONTENT_PREVIEW_LENGTH = 120;

function truncate(text) {
  if (text.length <= CONTENT_PREVIEW_LENGTH) return text;
  return `${text.slice(0, CONTENT_PREVIEW_LENGTH).trimEnd()}…`;
}

export default function AdminReviewModerationPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useAdminFormat();
  const { getActions, dialog } = useReviewModeration();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminReviewsQuery({
    moderationStatus: filters.moderationStatus,
    hasReports: filters.hasReports === REPORTED_ONLY,
    sort: filters.sort,
  });
  const reviews = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'content',
      header: t('admin.reviewModeration.table.content'),
      render: (review) => (
        <RecordLink kind="review" id={review.id}>
          {review.content
            ? truncate(review.content)
            : t('admin.reviewModeration.noContent')}
        </RecordLink>
      ),
    },
    {
      key: 'rating',
      header: t('admin.reviewModeration.table.rating'),
      render: (review) => (
        <RatingStars
          value={review.rating}
          size="sm"
          locale={locale}
          label={ratingLabel(t, locale, review.rating)}
        />
      ),
    },
    {
      key: 'listing',
      header: t('admin.reviewModeration.table.listing'),
      render: (review) => (
        <RecordLink kind="listing" id={review.listing_id}>
          {review.listing_title ?? EMPTY_VALUE}
        </RecordLink>
      ),
    },
    {
      key: 'customer',
      header: t('admin.reviewModeration.table.customer'),
      render: (review) => (
        <RecordLink kind="user" id={review.customer_user_id}>
          {review.customer_display_name}
        </RecordLink>
      ),
    },
    {
      key: 'written',
      header: t('admin.reviewModeration.table.written'),
      isNoWrap: true,
      render: (review) => formatDate(review.created_at),
    },
    {
      key: 'status',
      header: t('admin.reviewModeration.table.status'),
      render: (review) => (
        <AdminStatusBadge kind="review" status={review.status} />
      ),
    },
    {
      key: 'reports',
      header: t('admin.reviewModeration.table.reports'),
      render: (review) =>
        review.report_count > 0
          ? t('admin.reviewModeration.reportCount', {
              count: review.report_count,
            })
          : EMPTY_VALUE,
    },
    {
      key: 'actions',
      header: '',
      render: (review) => <ActionButtons actions={getActions(review)} />,
    },
  ];

  return (
    <AdminPage
      title={t('admin.reviewModeration.heading')}
      description={t('admin.reviewModeration.description')}
    >
      <AdminFilters activeCount={activeCount} onClear={clearFilters}>
        <AdminFilterSelect
          label={t('admin.reviewModeration.filters.reportedLabel')}
          allLabel={t('admin.reviewModeration.filters.allReviews')}
          options={[
            {
              value: REPORTED_ONLY,
              label: t('admin.reviewModeration.filters.reportedOnly'),
            },
          ]}
          value={filters.hasReports}
          onChange={(hasReports) => updateFilters({ hasReports })}
        />
        <AdminFilterSelect
          label={t('admin.reviewModeration.filters.moderationLabel')}
          allLabel={t('admin.reviewModeration.filters.moderationAll')}
          options={statusOptions(t, 'review', MODERATION_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.reviewModeration.heading')}
        columns={columns}
        rows={reviews}
        query={query}
        emptyTitle={t('admin.reviewModeration.empty.title')}
        emptyDescription={t('admin.reviewModeration.empty.description')}
      />
      {dialog}
    </AdminPage>
  );
}
