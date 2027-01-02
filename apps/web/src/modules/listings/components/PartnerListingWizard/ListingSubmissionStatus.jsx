/**
 * ListingSubmissionStatus — Phase A1. Tells the partner, on every wizard
 * step, where the listing stands in moderation and what that means for
 * editing. It renders nothing for an ordinary draft.
 *
 * - PENDING_REVIEW: submitted; the server refuses edits
 *   (`LISTING_UNDER_REVIEW`) until a moderator responds.
 * - DRAFT returned by a moderator (`moderation_status` REJECTED): the
 *   moderator's note, then "fix and submit again".
 * - PUBLISHED: live; the server refuses direct edits
 *   (`LISTING_PUBLISHED_EDIT_BLOCKED`) — unpublish first. Whoever may not
 *   do that (`canUnpublish`) is told to ask the owner. The page decides,
 *   because Admin shows this without an active company.
 *
 * The note is rendered as text (React escapes it), never as HTML.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import styles from './ListingSubmissionStatus.module.scss';

/** Which banner applies to `listing`, or null for none. */
export function getSubmissionState(listing) {
  if (!listing) return null;
  if (listing.status === 'PENDING_REVIEW') return 'underReview';
  if (listing.status === 'PUBLISHED') return 'published';
  if (listing.status === 'DRAFT' && listing.moderation_status === 'REJECTED') {
    return 'returned';
  }
  return null;
}

/** Whether the server would refuse content edits in this state. */
export function isListingLocked(listing) {
  const state = getSubmissionState(listing);
  return state === 'underReview' || state === 'published';
}

const VARIANT_BY_STATE = {
  underReview: 'info',
  published: 'success',
  returned: 'warning',
};

export default function ListingSubmissionStatus({
  listing = null,
  canUnpublish = true,
}) {
  const { t } = useTranslation();
  const state = getSubmissionState(listing);
  if (!state) return null;

  const explanation =
    state === 'published' && !canUnpublish ? 'askOwner' : 'description';

  const note = state === 'returned' ? listing.moderation_notes?.trim() : '';

  return (
    <div className={styles.status}>
      <Alert
        variant={VARIANT_BY_STATE[state]}
        title={t(`partner.listingWizard.submissionStatus.${state}.title`)}
      >
        <p className={styles.text}>
          {t(`partner.listingWizard.submissionStatus.${state}.${explanation}`)}
        </p>
        {note && (
          <figure className={styles.note}>
            <figcaption className={styles.noteLabel}>
              {t('partner.listingWizard.submissionStatus.returned.noteLabel')}
            </figcaption>
            <blockquote className={styles.noteText}>{note}</blockquote>
          </figure>
        )}
      </Alert>
    </div>
  );
}

ListingSubmissionStatus.propTypes = {
  listing: PropTypes.shape({
    status: PropTypes.string,
    moderation_status: PropTypes.string,
    moderation_notes: PropTypes.string,
  }),
  canUnpublish: PropTypes.bool,
};
