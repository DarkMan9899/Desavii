/**
 * What the company can do with a listing, following its status and
 * publication period: send it for review (or publish it, for staff who
 * may), renew it, and — the Owner only — take it off the site. A listing's
 * page renders `dialog` once.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext.jsx';
import useWorkspaceAction from '../../../hooks/useWorkspaceAction.js';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../../../utils/apiErrorFeedback.js';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../availability/index.js';
import {
  DEFAULT_PUBLICATION_PERIOD_DAYS,
  RenewListingModal,
  SUBMISSION_MODES,
  isRenewEligible,
  useArchiveListingMutation,
  useDeleteListingMutation,
  useListingSubmission,
  useUnpublishListingMutation,
} from '../../listings/index.js';

const PREFIX = 'partner.listings';
const SUBMITTABLE = ['DRAFT', 'UNPUBLISHED'];
const ARCHIVABLE = ['PUBLISHED', 'UNPUBLISHED'];

/**
 * @param {{id: number, status: string, expires_at?: string}} listing
 * @param {{onDeleted?: () => void}} [options]
 * @returns {{next: object[], withdraw: object[], dialog: JSX.Element | null}}
 *   `next` moves the listing on; `withdraw` takes it off the site
 */
export default function useCompanyListingActions(
  listing,
  { onDeleted = undefined } = {},
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const runAction = useWorkspaceAction();
  const canWithdraw = usePartnerCapability(
    PARTNER_CAPABILITIES.ARCHIVE_LISTINGS,
  );
  const { mode, mutation: submission } = useListingSubmission();
  const isPublishing = mode === SUBMISSION_MODES.PUBLISH;
  const unpublish = useUnpublishListingMutation();
  const archive = useArchiveListingMutation();
  const remove = useDeleteListingMutation();
  const [isRenewing, setIsRenewing] = useState(false);
  const isBusy = [submission, unpublish, archive, remove].some(
    ({ isPending }) => isPending,
  );

  const describeRefusal = (error) =>
    getApiErrorKind(error) === API_ERROR_KINDS.VALIDATION
      ? t(`${PREFIX}.${isPublishing ? 'publishError' : 'submitError'}`)
      : getApiErrorSummary(t, error);

  const next = [
    isRenewEligible(listing) && {
      id: 'renew',
      label: t(`${PREFIX}.renew.action`),
      isPrimary: true,
      isDisabled: isBusy,
      run: () => setIsRenewing(true),
    },
    SUBMITTABLE.includes(listing.status) && {
      id: 'submit',
      label: t(
        `${PREFIX}.actions.${isPublishing ? 'publish' : 'submitForReview'}`,
      ),
      isPrimary: true,
      isRunning: submission.isPending,
      isDisabled: isBusy,
      run: () =>
        runAction({
          perform: () =>
            submission.mutateAsync({
              id: listing.id,
              // The wizard's Final check offers a choice; a listing that
              // already has a period keeps it.
              publicationPeriodDays: DEFAULT_PUBLICATION_PERIOD_DAYS,
            }),
          successMessage: t(
            `${PREFIX}.${isPublishing ? 'publishSuccess' : 'submitSuccess'}`,
          ),
          errorMessage: describeRefusal,
        }),
    },
  ].filter(Boolean);

  const withdrawal = (id, mutation, { isConfirmed = true, onDone } = {}) => ({
    id,
    label: t(`${PREFIX}.actions.${id}`),
    isRunning: mutation.isPending,
    isDisabled: isBusy,
    run: async () => {
      const isDone = await runAction({
        confirmation: isConfirmed
          ? {
              title: t(`${PREFIX}.${id}ConfirmTitle`),
              description: t(`${PREFIX}.${id}ConfirmDescription`),
              confirmLabel: t(`${PREFIX}.${id}ConfirmAction`),
              isDestructive: true,
            }
          : undefined,
        perform: () => mutation.mutateAsync(listing.id),
        successMessage: t(`${PREFIX}.${id}Success`),
        errorMessage: t(`${PREFIX}.${id}Error`),
      });
      if (isDone) onDone?.();
    },
  });

  const withdraw = canWithdraw
    ? [
        listing.status === 'PUBLISHED' &&
          withdrawal('unpublish', unpublish, { isConfirmed: false }),
        ARCHIVABLE.includes(listing.status) && withdrawal('archive', archive),
        withdrawal('delete', remove, { onDone: onDeleted }),
      ].filter(Boolean)
    : [];

  const dialog = isRenewing ? (
    <RenewListingModal
      isOpen
      listing={listing}
      onClose={() => setIsRenewing(false)}
      onRenewed={() =>
        showToast(t(`${PREFIX}.renew.success`), { variant: 'success' })
      }
    />
  ) : null;

  return { next, withdraw, dialog };
}
