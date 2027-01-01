/** One review in the queue: enough to know which it is and how it stands. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { RatingStars } from '@desavii/ui/components/data-display';
import RouterLink from '../../../../components/RouterLink.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { ratingLabel } from '../../../../utils/formatRating.js';
import styles from './ReviewCard.module.scss';

export default function ReviewCard({ review, href, isSelected }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();

  return (
    <article
      className={
        isSelected ? `${styles.card} ${styles['card--selected']}` : styles.card
      }
    >
      <div className={styles.facts}>
        <RatingStars
          value={review.rating}
          size="sm"
          locale={locale}
          label={ratingLabel(t, locale, review.rating)}
        />
        <StatusBadge kind="review" status={review.status} />
        {review.open_report_count > 0 && (
          <span className={styles.reports}>
            {t('moderator.review.openReports', {
              count: review.open_report_count,
            })}
          </span>
        )}
      </div>
      <RouterLink
        href={href}
        className={styles.link}
        aria-current={isSelected ? 'true' : undefined}
      >
        {review.content || t('admin.reviewModeration.noContent')}
      </RouterLink>
      <p className={styles.meta}>
        <span>{review.listing_title}</span>
        <span>{review.partner_name}</span>
        <span>{review.customer_display_name}</span>
        <span>{formatDate(review.created_at)}</span>
      </p>
    </article>
  );
}

ReviewCard.propTypes = {
  review: PropTypes.shape({
    rating: PropTypes.number.isRequired,
    status: PropTypes.string.isRequired,
    content: PropTypes.string,
    open_report_count: PropTypes.number.isRequired,
    listing_title: PropTypes.string,
    partner_name: PropTypes.string,
    customer_display_name: PropTypes.string,
    created_at: PropTypes.string.isRequired,
  }).isRequired,
  href: PropTypes.string.isRequired,
  // Open in the panel beside the list.
  isSelected: PropTypes.bool.isRequired,
};
