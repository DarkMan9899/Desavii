/**
 * What waits for a decision now, queue by queue. The records of a queue are
 * asked for only when its number says there are some.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Building2, Flag, ListChecks, Star } from 'lucide-react';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  RecordLink,
  useAdminListingsQuery,
  useAdminPartnersQuery,
  useAdminReviewsQuery,
} from '../../../admin/index.js';
import {
  COMPANY_QUEUE,
  LISTING_QUEUE,
  QUEUE_PREVIEW_SIZE,
  REPORT_QUEUE,
  REVIEW_QUEUE,
} from '../../constants/queues.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import QueueCard from './QueueCard.jsx';
import styles from './WorkQueues.module.scss';

const PREFIX = 'moderator.dashboard.queues';

export default function WorkQueues({ queues }) {
  const { t } = useTranslation();
  const { formatDate } = useWorkspaceFormat();
  const href = useModeratorHref();
  const preview = (filters, count) => ({
    ...filters,
    limit: QUEUE_PREVIEW_SIZE,
    enabled: count > 0,
  });
  const listings = useAdminListingsQuery(
    preview(LISTING_QUEUE, queues.listings),
  );
  const companies = useAdminPartnersQuery(
    preview(COMPANY_QUEUE, queues.companies),
  );
  const reviews = useAdminReviewsQuery(preview(REVIEW_QUEUE, queues.reviews));
  const reports = useAdminReviewsQuery(
    preview(REPORT_QUEUE, queues.reported_reviews),
  );

  const reviewRow = (detail) => (review) => ({
    key: review.id,
    name: (
      <RecordLink kind="review" id={review.id}>
        {review.listing_title ?? t('admin.listingModeration.untitled')}
      </RecordLink>
    ),
    detail: detail(review),
  });
  const cards = [
    {
      id: 'listings',
      Icon: ListChecks,
      count: queues.listings,
      query: listings,
      toRow: (listing) => ({
        key: listing.id,
        name: (
          <RecordLink kind="listing" id={listing.id}>
            {listing.title || t('admin.listingModeration.untitled')}
          </RecordLink>
        ),
        detail: formatDate(listing.updated_at),
      }),
    },
    {
      id: 'companies',
      Icon: Building2,
      count: queues.companies,
      query: companies,
      toRow: (company) => ({
        key: company.id,
        name: (
          <RecordLink kind="partner" id={company.id}>
            {company.display_name}
          </RecordLink>
        ),
        detail: formatDate(company.updated_at),
      }),
    },
    {
      id: 'reviews',
      Icon: Star,
      count: queues.reviews,
      query: reviews,
      toRow: reviewRow((review) => formatDate(review.created_at)),
    },
    {
      id: 'reports',
      Icon: Flag,
      count: queues.reported_reviews,
      query: reports,
      toRow: reviewRow((review) =>
        t('admin.reviewModeration.reportCount', {
          count: review.open_report_count,
        }),
      ),
    },
  ].filter(({ count }) => count !== null);

  return (
    <DashboardSection
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <ul className={styles.queues}>
        {cards.map(({ id, ...card }) => (
          <li key={id}>
            <QueueCard
              // eslint-disable-next-line react/jsx-props-no-spreading -- the entries above are this card's own props
              {...card}
              title={t(`moderator.nav.${id}`)}
              countLabel={t(`${PREFIX}.${id}`, { count: card.count })}
              href={href(id)}
            />
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}

WorkQueues.propTypes = {
  // By queue; `null` for what this person does not moderate.
  queues: PropTypes.shape({
    listings: PropTypes.number,
    companies: PropTypes.number,
    reviews: PropTypes.number,
    reported_reviews: PropTypes.number,
  }).isRequired,
};
