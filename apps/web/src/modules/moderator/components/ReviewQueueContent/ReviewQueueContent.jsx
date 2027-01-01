/**
 * ReviewQueueContent — `/:locale/moderator/reviews` (what guests wrote,
 * opening on what nobody has decided yet) and `/moderator/reports` (reviews
 * somebody reported, opening on reports without an answer).
 *
 * On a wide screen a review opens in a panel beside the list
 * (`?review=<id>`); on a narrower one it has a page of its own.
 */

import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import RecordCards from '../../../../components/workspace/RecordCards.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import SortSelect from '../../../../components/workspace/SortSelect.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useMediaQuery from '../../../../hooks/useMediaQuery.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import { StaffPage, useAdminReviewsQuery } from '../../../admin/index.js';
import { QUEUE_SORT, REVIEW_QUEUE } from '../../constants/queues.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import ReviewCard from './ReviewCard.jsx';
import ReviewPanel from './ReviewPanel.jsx';
import styles from './ReviewQueueContent.module.scss';

const SELECTED_KEY = 'review';
// The design system's `desktop` breakpoint: room for the list and a review.
const PANEL_MEDIA_QUERY = '(min-width: 1280px)';
const MODERATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'];
const RATINGS = ['5', '4', '3', '2', '1'];
const OPEN = 'open';
const ANY = 'any';
const COMMON_FILTERS = { keyword: '', rating: '', sort: QUEUE_SORT };
const REVIEW_FILTERS = {
  ...COMMON_FILTERS,
  moderationStatus: REVIEW_QUEUE.moderationStatus,
};
const REPORT_FILTERS = {
  ...COMMON_FILTERS,
  moderationStatus: '',
  reports: OPEN,
};

/** The page's filters as the API asks for them. */
function toRequest({ reports, ...filters }) {
  return {
    ...filters,
    hasOpenReports: reports === OPEN || undefined,
    hasReports: reports === ANY || undefined,
  };
}

export default function ReviewQueueContent({ isReports = false }) {
  const { t } = useTranslation();
  const href = useModeratorHref();
  const [searchParams] = useSearchParams();
  const canShowPanel = useMediaQuery(PANEL_MEDIA_QUERY);
  const { filters, updateFilters, activeCount, clearFilters } = useListFilters(
    isReports ? REPORT_FILTERS : REVIEW_FILTERS,
  );
  const query = useAdminReviewsQuery(toRequest(filters));
  const reviews = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const section = isReports ? 'reports' : 'reviews';
  const texts = `moderator.${section}`;
  const selectedId = Number(searchParams.get(SELECTED_KEY)) || null;
  const pageHref = (id) => href(`${section}/${id}`);
  const listHref = (id) => {
    const params = new URLSearchParams(searchParams);
    params.delete(SELECTED_KEY);
    if (id) params.set(SELECTED_KEY, id);
    return `?${params}`;
  };

  if (selectedId && !canShowPanel) {
    return <Navigate to={pageHref(selectedId)} replace />;
  }

  return (
    <StaffPage
      title={t(`moderator.nav.${section}`)}
      description={t(`${texts}.description`)}
    >
      <ListFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <SearchField
            label={t('moderator.reviews.search')}
            placeholder={t('moderator.reviews.searchPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        {isReports && (
          <FilterSelect
            label={t('admin.reviewModeration.table.reports')}
            options={[
              { value: OPEN, label: t('moderator.reports.open') },
              { value: ANY, label: t('moderator.reports.any') },
            ]}
            value={filters.reports}
            onChange={(reports) => updateFilters({ reports })}
          />
        )}
        <FilterSelect
          label={t('admin.reviewModeration.table.status')}
          allLabel={t('moderator.reviews.allStatuses')}
          options={statusOptions(t, 'review', MODERATION_STATUSES)}
          value={filters.moderationStatus}
          onChange={(moderationStatus) => updateFilters({ moderationStatus })}
        />
        <FilterSelect
          label={t('admin.reviewModeration.table.rating')}
          allLabel={t('moderator.reviews.allRatings')}
          options={RATINGS.map((rating) => ({ value: rating, label: rating }))}
          value={filters.rating}
          onChange={(rating) => updateFilters({ rating })}
        />
        <SortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </ListFilters>

      <div
        className={
          selectedId ? `${styles.queue} ${styles['queue--open']}` : styles.queue
        }
      >
        <RecordCards
          label={t(`moderator.nav.${section}`)}
          rows={reviews}
          query={query}
          emptyTitle={t(
            activeCount > 0
              ? 'admin.reviewModeration.empty.title'
              : `${texts}.empty`,
          )}
          emptyDescription={t(
            activeCount > 0
              ? 'admin.reviewModeration.empty.description'
              : 'moderator.common.emptyNote',
          )}
          renderCard={(review) => (
            <ReviewCard
              review={review}
              href={canShowPanel ? listHref(review.id) : pageHref(review.id)}
              isSelected={review.id === selectedId}
            />
          )}
        />
        {selectedId && (
          <ReviewPanel
            reviewId={selectedId}
            pageHref={pageHref(selectedId)}
            closeHref={listHref()}
          />
        )}
      </div>
    </StaffPage>
  );
}

ReviewQueueContent.propTypes = { isReports: PropTypes.bool };
