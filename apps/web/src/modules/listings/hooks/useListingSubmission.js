/**
 * `useListingSubmission` — Phase A1. The wizard's final action, with the
 * right meaning for whoever is signed in:
 * - a partner or an assigned manager **submits for review**
 *   (`POST /:id/submit-for-review`); a moderator then decides;
 * - an admin holding `listing.publish` **publishes** directly
 *   (`POST /:id/publish`), the existing admin power.
 * The server enforces both (a partner calling `/publish` gets 403); this
 * hook only picks the call and the words, so the button never says
 * "Publish" for what is only a submission.
 *
 * `isSaving` is true while any other write is still in flight — a step
 * save the partner navigated away from through the stepper. Submitting
 * then would let the server read the listing from before that save, so
 * the action waits for it (A1-12).
 */

import { useIsMutating } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { usePublishListingMutation } from '../mutations/usePublishListingMutation.js';
import { useSubmitListingForReviewMutation } from '../mutations/useSubmitListingForReviewMutation.js';

export const SUBMISSION_MODES = Object.freeze({
  SUBMIT: 'submit',
  PUBLISH: 'publish',
});

export function useListingSubmission() {
  const { permissions = [] } = useAuth();
  const mode = permissions.includes('listing.publish')
    ? SUBMISSION_MODES.PUBLISH
    : SUBMISSION_MODES.SUBMIT;
  const submitMutation = useSubmitListingForReviewMutation();
  const publishMutation = usePublishListingMutation();
  const mutation =
    mode === SUBMISSION_MODES.PUBLISH ? publishMutation : submitMutation;
  const writesInFlight = useIsMutating();
  const otherWrites = writesInFlight - (mutation.isPending ? 1 : 0);

  return {
    mode,
    mutation,
    isSaving: otherWrites > 0,
  };
}

export default useListingSubmission;
