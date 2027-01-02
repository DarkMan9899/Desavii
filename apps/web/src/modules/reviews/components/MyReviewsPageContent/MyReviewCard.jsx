/** One review as its author sees it: where it stands, and the answer to it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { RatingStars } from '@desavii/ui/components/data-display';
import { Badge, Card } from '@desavii/ui/components/primitives';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { ratingLabel } from '../../../../utils/formatRating.js';
import styles from './MyReviewCard.module.scss';

const STATUS_VARIANTS = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  FLAGGED: 'warning',
};
const PUBLISHED = 'APPROVED';

export default function MyReviewCard({ review }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();

  return (
    <Card as="article" padding="lg">
      <div className={styles.review}>
        <div className={styles.header}>
          <h2 className={styles.place}>
            {review.listing_is_public ? (
              <TextLink href={`/${locale}/listings/${review.listing_slug}`}>
                {review.listing_title}
              </TextLink>
            ) : (
              review.listing_title
            )}
          </h2>
          <Badge
            variant={STATUS_VARIANTS[review.status]}
            label={t(`reviews.mine.status.${review.status}`)}
          />
        </div>
        <div className={styles.facts}>
          <RatingStars
            value={review.rating}
            size="sm"
            locale={locale}
            label={ratingLabel(t, locale, review.rating)}
          />
          <span>{formatDate(review.created_at)}</span>
          <TextLink href={`/${locale}/account/bookings/${review.booking_id}`}>
            {t('reviews.mine.booking', {
              reference: review.booking_reference,
            })}
          </TextLink>
        </div>
        {review.status !== PUBLISHED && (
          <p className={styles.hint}>
            {t(`reviews.mine.statusHint.${review.status}`)}
          </p>
        )}
        {review.title && <p className={styles.title}>{review.title}</p>}
        {review.content && <p className={styles.text}>{review.content}</p>}
        {!review.title && !review.content && (
          <p className={styles.hint}>{t('reviews.mine.untitled')}</p>
        )}
        {review.vendor_response && (
          <div className={styles.answer}>
            <p className={styles.title}>{t('reviews.vendorResponseLabel')}</p>
            <p className={styles.text}>{review.vendor_response}</p>
            <p className={styles.hint}>
              {formatDate(review.vendor_responded_at)}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

MyReviewCard.propTypes = {
  // A `GET /reviews/mine` row.
  review: PropTypes.shape({
    rating: PropTypes.number.isRequired,
    title: PropTypes.string,
    content: PropTypes.string,
    status: PropTypes.string.isRequired,
    created_at: PropTypes.string.isRequired,
    vendor_response: PropTypes.string,
    vendor_responded_at: PropTypes.string,
    booking_id: PropTypes.number.isRequired,
    booking_reference: PropTypes.string.isRequired,
    listing_title: PropTypes.string,
    listing_slug: PropTypes.string,
    listing_is_public: PropTypes.bool,
  }).isRequired,
};
