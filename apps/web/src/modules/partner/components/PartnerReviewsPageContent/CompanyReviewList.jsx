/**
 * Reviews of the company's listings with its answers. One dialog writes
 * and changes an answer; only an answer to a review that is shown publicly
 * is offered (`can_reply`).
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RecordCards from '../../../../components/workspace/RecordCards.jsx';
import CompanyReview from './CompanyReview.jsx';
import ReviewReplyDialog from './ReviewReplyDialog.jsx';

const PREFIX = 'partner.reviews';

export default function CompanyReviewList({ reviews, query, isFiltered }) {
  const { t } = useTranslation();
  const [answered, setAnswered] = useState(null);
  const emptyKey = isFiltered ? 'filtered' : 'none';

  return (
    <>
      <RecordCards
        label={t(`${PREFIX}.heading`)}
        rows={reviews}
        query={query}
        emptyTitle={t(`${PREFIX}.${emptyKey}.title`)}
        emptyDescription={t(`${PREFIX}.${emptyKey}.description`)}
        renderCard={(review) => (
          <CompanyReview review={review} onReply={() => setAnswered(review)} />
        )}
      />
      {answered && (
        <ReviewReplyDialog
          review={answered}
          onClose={() => setAnswered(null)}
        />
      )}
    </>
  );
}

CompanyReviewList.propTypes = {
  reviews: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number }))
    .isRequired,
  // What React Query returned for these reviews.
  // eslint-disable-next-line react/forbid-prop-types -- validated by RecordCards itself
  query: PropTypes.object.isRequired,
  isFiltered: PropTypes.bool.isRequired,
};
