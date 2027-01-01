/**
 * Deciding on a review, the same from the queue and from its own page. Only
 * a decision that changes something is offered: an approved review can be
 * rejected, a rejected one approved. The page renders `dialog` once.
 *
 * A review with open reports can also be left as it is, which closes them:
 * otherwise a report nobody agrees with would wait forever.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import ReasonDialog from '../components/shared/ReasonDialog.jsx';
import { useUpdateReviewModerationStatusMutation } from '../mutations/useUpdateReviewModerationStatusMutation.js';
import useAdminAction from './useAdminAction.js';

const PREFIX = 'admin.reviewModeration';
const REJECT = Object.freeze({ kind: 'reject', status: 'REJECTED' });
// What leaving a review as it is means, by its status.
const KEEP_DECISIONS = Object.freeze({
  APPROVED: Object.freeze({ kind: 'keep', status: 'APPROVED' }),
  REJECTED: Object.freeze({ kind: 'keepHidden', status: 'REJECTED' }),
});

export default function useReviewModeration() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const runAction = useAdminAction();
  const mutation = useUpdateReviewModerationStatusMutation();
  // The decision waiting for its note: `{ review, decision }`.
  const [pending, setPending] = useState(null);
  const closeDialog = useCallback(() => setPending(null), []);

  const decide = (review, status, notes) =>
    mutation.mutateAsync({
      id: review.id,
      status,
      notes,
      seenUpdatedAt: review.updated_at,
    });

  /**
   * @param {{id: number, status: string, updated_at: string,
   *   open_report_count?: number}} review
   */
  function getActions(review) {
    if (!permissions.includes('review.moderate')) return [];
    const isRunning =
      mutation.isPending && mutation.variables?.id === review.id;
    const approve = {
      id: 'approve',
      label: t(`${PREFIX}.approveAction`),
      isPrimary: true,
      isRunning: isRunning && mutation.variables?.status === 'APPROVED',
      run: () =>
        runAction({
          confirmation: {
            title: t(`${PREFIX}.approveConfirmTitle`),
            description: t(`${PREFIX}.approveConfirmDescription`),
            confirmLabel: t(`${PREFIX}.approveAction`),
          },
          perform: () => decide(review, 'APPROVED'),
          successMessage: t(`${PREFIX}.approveSuccess`),
          errorMessage: t(`${PREFIX}.statusError`),
        }),
    };
    const reject = {
      id: REJECT.kind,
      label: t(`${PREFIX}.rejectAction`),
      run: () => setPending({ review, decision: REJECT }),
    };
    const keepDecision =
      review.open_report_count > 0 && KEEP_DECISIONS[review.status];
    const keep = keepDecision && {
      id: keepDecision.kind,
      label: t(`${PREFIX}.${keepDecision.kind}Action`),
      isPrimary: keepDecision === KEEP_DECISIONS.APPROVED,
      run: () => setPending({ review, decision: keepDecision }),
    };
    return [
      ...(keep ? [keep] : []),
      ...(review.status === 'APPROVED' ? [] : [approve]),
      ...(review.status === 'REJECTED' ? [] : [reject]),
    ];
  }

  const kind = pending?.decision.kind;
  const dialog = pending && (
    <ReasonDialog
      isOpen
      onClose={closeDialog}
      title={t(`${PREFIX}.${kind}DialogTitle`)}
      description={t(`${PREFIX}.${kind}DialogDescription`)}
      reasonLabel={t(`${PREFIX}.notesLabel`)}
      placeholder={
        pending.decision === REJECT
          ? t(`${PREFIX}.notesPlaceholder`)
          : undefined
      }
      confirmLabel={t(`${PREFIX}.${kind}Action`)}
      isDestructive={pending.decision === REJECT}
      onConfirm={async (notes) => {
        await decide(
          pending.review,
          pending.decision.status,
          notes || undefined,
        );
        showToast(t(`${PREFIX}.${kind}Success`), { variant: 'success' });
      }}
    />
  );

  return { getActions, dialog };
}
