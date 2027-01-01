/** One review: the guest's words, what it is about, the company's answer. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { RatingStars } from '@desavii/ui/components/data-display';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { ratingLabel } from '../../../../utils/formatRating.js';
import { useDeleteReviewReplyMutation } from '../../../reviews/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './CompanyReview.module.scss';

const PREFIX = 'partner.reviews';

export default function CompanyReview({ review, onReply }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const runAction = useWorkspaceAction();
  const deleteReply = useDeleteReviewReplyMutation(review.listing_id);
  const hasReply = Boolean(review.vendor_response);

  const actions = [
    review.can_reply && {
      id: 'reply',
      label: t(`reviews.reply.${hasReply ? 'editAction' : 'action'}`),
      isPrimary: !hasReply,
      run: onReply,
    },
    review.can_reply &&
      hasReply && {
        id: 'delete',
        label: t('reviews.reply.deleteAction'),
        isRunning: deleteReply.isPending,
        run: () =>
          runAction({
            confirmation: {
              title: t('reviews.reply.deleteConfirmTitle'),
              description: t('reviews.reply.deleteConfirmDescription'),
              confirmLabel: t('reviews.reply.deleteAction'),
              isDestructive: true,
            },
            perform: () => deleteReply.mutateAsync(review.id),
            successMessage: t('reviews.reply.deleteSuccess'),
            errorMessage: t('reviews.reply.error'),
          }),
      },
  ].filter(Boolean);

  return (
    <article className={styles.review}>
      <header className={styles.header}>
        <div className={styles.who}>
          <strong>
            {review.customer_display_name ?? t('partner.bookings.unnamedGuest')}
          </strong>
          <span className={styles.about}>
            {review.listing_title}
            {' · '}
            {formatDate(review.created_at)}
            {' · '}
            <TextLink href={partnerHref(`bookings/${review.booking_id}`)}>
              {t(`${PREFIX}.openBooking`)}
            </TextLink>
          </span>
        </div>
        <RatingStars
          value={review.rating}
          size="sm"
          locale={locale}
          label={ratingLabel(t, locale, review.rating)}
        />
      </header>
      {(review.title || review.content) && (
        <div className={styles.words}>
          {review.title && <p className={styles.title}>{review.title}</p>}
          {review.content && <p>{review.content}</p>}
        </div>
      )}
      {hasReply && (
        <div className={styles.reply}>
          <p className={styles.replyLabel}>
            {t(`${PREFIX}.answered`, {
              date: formatDate(review.vendor_responded_at),
            })}
          </p>
          <p>{review.vendor_response}</p>
        </div>
      )}
      {!review.can_reply && (
        <p className={styles.about}>{t(`${PREFIX}.notPublic`)}</p>
      )}
      <ActionButtons actions={actions} />
    </article>
  );
}

CompanyReview.propTypes = {
  review: PropTypes.shape({
    id: PropTypes.number.isRequired,
    booking_id: PropTypes.number.isRequired,
    listing_id: PropTypes.number.isRequired,
    listing_title: PropTypes.string,
    customer_display_name: PropTypes.string,
    rating: PropTypes.number.isRequired,
    title: PropTypes.string,
    content: PropTypes.string,
    created_at: PropTypes.string.isRequired,
    vendor_response: PropTypes.string,
    vendor_responded_at: PropTypes.string,
    can_reply: PropTypes.bool.isRequired,
  }).isRequired,
  onReply: PropTypes.func.isRequired,
};
