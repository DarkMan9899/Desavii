/**
 * ReviewDetailContent — `/:locale/moderator/reviews/:id`, and
 * `/moderator/reports/:id` for one opened from the reports. What the guest
 * wrote and who reported it, with the decision beside it.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  ReviewContentPanel,
  ReviewReportsPanel,
  StaffPage,
  StaffRecordFallback,
  useAdminReviewDetailQuery,
  useAdminReviewsQuery,
} from '../../../admin/index.js';
import { SUBJECTS } from '../../constants/decisions.js';
import {
  QUEUE_PREVIEW_SIZE,
  REPORT_QUEUE,
  REVIEW_QUEUE,
} from '../../constants/queues.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import DecisionLayout from '../shared/DecisionLayout.jsx';
import NextWaiting from '../shared/NextWaiting.jsx';
import RecordDecisions from '../shared/RecordDecisions.jsx';
import ReviewDecisionPanel from '../ReviewRecord/ReviewDecisionPanel.jsx';

export default function ReviewDetailContent({ isReports = false }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const href = useModeratorHref();
  const section = isReports ? 'reports' : 'reviews';
  const query = useAdminReviewDetailQuery(Number(id));
  const queueQuery = useAdminReviewsQuery({
    ...(isReports ? REPORT_QUEUE : REVIEW_QUEUE),
    limit: QUEUE_PREVIEW_SIZE,
  });
  const review = query.data;
  const trail = [{ label: t(`moderator.nav.${section}`), path: section }];

  if (!review) {
    return (
      <StaffRecordFallback
        trail={trail}
        query={query}
        errorTitle={t('moderator.review.error')}
      />
    );
  }

  return (
    <StaffPage
      title={review.title || t('admin.reviewDetail.headingFallback')}
      trail={trail}
    >
      <DecisionLayout
        decision={
          <>
            <ReviewDecisionPanel review={review} />
            <NextWaiting
              query={queueQuery}
              currentId={review.id}
              hrefOf={(next) => href(`${section}/${next.id}`)}
              nameOf={(next) =>
                next.listing_title ?? t('admin.listingModeration.untitled')
              }
            />
            <RecordDecisions subject={SUBJECTS.REVIEW} id={review.id} />
          </>
        }
      >
        <ReviewContentPanel review={review} hasCompany />
        <ReviewReportsPanel reports={review.reports ?? []} />
      </DecisionLayout>
    </StaffPage>
  );
}

ReviewDetailContent.propTypes = { isReports: PropTypes.bool };
