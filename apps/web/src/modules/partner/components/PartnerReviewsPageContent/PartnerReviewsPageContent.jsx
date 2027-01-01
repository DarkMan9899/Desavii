/**
 * PartnerReviewsPageContent — `/:locale/partner/reviews`. What guests said
 * about the company's listings, and the company's answers: which reviews
 * still wait for one, by listing and rating.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import SortSelect, {
  DEFAULT_SORT,
} from '../../../../components/workspace/SortSelect.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat, {
  EMPTY_VALUE,
} from '../../../../hooks/useWorkspaceFormat.js';
import { formatRatingAverage } from '../../../../utils/formatRating.js';
import { useCompanyReviewsQuery } from '../../../reviews/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import ListingFilter from '../shared/ListingFilter.jsx';
import PartnerPage from '../shared/PartnerPage.jsx';
import CompanyReviewList from './CompanyReviewList.jsx';

const PREFIX = 'partner.reviews';
const DEFAULT_FILTERS = {
  replyStatus: '',
  rating: '',
  listingId: '',
  sort: DEFAULT_SORT,
};
const REPLY_STATUSES = ['awaiting', 'replied'];
const RATINGS = ['5', '4', '3', '2', '1'];

export default function PartnerReviewsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = useCompanyReviewsQuery({
    partnerId: activePartnerId,
    ...filters,
  });
  const reviews = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  // The company's own figures, whatever the filters.
  const summary = query.data?.pages[0].meta;

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <MetricGrid
        metrics={[
          {
            id: 'rating',
            label: t(`${PREFIX}.figures.rating`),
            value: summary?.review_count
              ? t(`${PREFIX}.stars`, {
                  value: formatRatingAverage(summary.rating_average, locale),
                })
              : EMPTY_VALUE,
          },
          {
            id: 'count',
            label: t(`${PREFIX}.figures.count`),
            value: formatNumber(summary?.review_count),
          },
          {
            id: 'awaiting',
            href: partnerHref('reviews', { replyStatus: 'awaiting' }),
            label: t(`${PREFIX}.figures.awaiting`),
            value: formatNumber(summary?.awaiting_reply),
          },
        ]}
      />

      <ListFilters activeCount={activeCount} onClear={clearFilters}>
        <FilterSelect
          label={t(`${PREFIX}.filters.reply`)}
          allLabel={t(`${PREFIX}.filters.replyAll`)}
          options={REPLY_STATUSES.map((status) => ({
            value: status,
            label: t(`${PREFIX}.filters.${status}`),
          }))}
          value={filters.replyStatus}
          onChange={(replyStatus) => updateFilters({ replyStatus })}
        />
        <FilterSelect
          label={t(`${PREFIX}.filters.rating`)}
          allLabel={t(`${PREFIX}.filters.ratingAll`)}
          options={RATINGS.map((rating) => ({
            value: rating,
            label: t(`${PREFIX}.stars`, { value: rating }),
          }))}
          value={filters.rating}
          onChange={(rating) => updateFilters({ rating })}
        />
        <ListingFilter
          value={filters.listingId}
          onChange={(listingId) => updateFilters({ listingId })}
        />
        <SortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </ListFilters>

      <CompanyReviewList
        reviews={reviews}
        query={query}
        isFiltered={activeCount > 0}
      />
    </PartnerPage>
  );
}
