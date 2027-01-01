/**
 * The chosen review beside the list, so the next one is a press away. The
 * panel takes the focus when a review is chosen, and gives it back to the
 * list when it is closed.
 */

import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { ExternalLink, X } from 'lucide-react';
import RouterLink from '../../../../components/RouterLink.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import {
  ReviewContentPanel,
  ReviewReportsPanel,
  useAdminReviewDetailQuery,
} from '../../../admin/index.js';
import ReviewDecisionPanel from '../ReviewRecord/ReviewDecisionPanel.jsx';
import styles from './ReviewPanel.module.scss';

const ICON_SIZE = 18;

export default function ReviewPanel({ reviewId, pageHref, closeHref }) {
  const { t } = useTranslation();
  const panelRef = useRef(null);
  const query = useAdminReviewDetailQuery(reviewId);
  const review = query.data;

  useEffect(() => {
    panelRef.current.focus({ preventScroll: true });
    panelRef.current.scrollTop = 0;
  }, [reviewId]);

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('moderator.review.panel')}
      className={styles.panel}
    >
      <div className={styles.header}>
        <RouterLink href={pageHref} className={styles.control}>
          <ExternalLink size={ICON_SIZE} aria-hidden="true" />
          {t('moderator.review.openPage')}
        </RouterLink>
        <RouterLink href={closeHref} className={styles.control}>
          <X size={ICON_SIZE} aria-hidden="true" />
          {t('moderator.review.closePanel')}
        </RouterLink>
      </div>
      {review ? (
        <>
          <ReviewDecisionPanel review={review} />
          <ReviewContentPanel review={review} hasCompany />
          <ReviewReportsPanel reports={review.reports ?? []} />
        </>
      ) : (
        <DetailState query={query} errorTitle={t('moderator.review.error')} />
      )}
    </section>
  );
}

ReviewPanel.propTypes = {
  reviewId: PropTypes.number.isRequired,
  pageHref: PropTypes.string.isRequired,
  closeHref: PropTypes.string.isRequired,
};
