/**
 * The decision on a company's application. Only a submitted application is
 * ours to decide: a draft or one sent back for changes is with the
 * applicant. A decision already made can be reversed, so only the opposite
 * one is offered. The page renders `dialog` once.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import ReasonDialog from '../components/shared/ReasonDialog.jsx';
import { useUpdatePartnerVerificationStatusMutation } from '../mutations/useUpdatePartnerVerificationStatusMutation.js';
import useAdminAction from './useAdminAction.js';

const PREFIX = 'admin.partnerDetail.verification';
const NOTE_MAX_LENGTH = 2000;

const DECISIONS_BY_STATUS = {
  PENDING: ['APPROVED', 'NEEDS_CHANGES', 'REJECTED'],
  APPROVED: ['REJECTED'],
  REJECTED: ['APPROVED'],
};
const VERBS = {
  APPROVED: 'approve',
  NEEDS_CHANGES: 'needsChanges',
  REJECTED: 'reject',
};

export default function useApplicationReview() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const runAction = useAdminAction();
  const mutation = useUpdatePartnerVerificationStatusMutation();
  // The decision waiting for its note: `{ partner, status }`.
  const [pending, setPending] = useState(null);
  const closeDialog = useCallback(() => setPending(null), []);

  const text = (key) => t(`${PREFIX}.${key}`);
  const decide = (partner, status, reviewNote) =>
    mutation.mutateAsync({
      id: partner.id,
      status,
      ...(reviewNote ? { reviewNote } : {}),
      seenUpdatedAt: partner.updated_at,
    });

  // The server clears the note of an approved company, so none is asked for.
  const approve = (partner) =>
    runAction({
      confirmation: {
        title: t(`${PREFIX}.approveConfirmTitle`, {
          name: partner.display_name,
        }),
        description: text('approveConfirmDescription'),
        confirmLabel: text('approveAction'),
      },
      perform: () => decide(partner, 'APPROVED'),
      successMessage: text('approveSuccess'),
      errorMessage: t('admin.partners.statusError'),
    });

  /**
   * @param {{id: number, display_name: string, verification_status: string,
   *   updated_at: string}} partner
   */
  function getActions(partner) {
    if (!permissions.includes('partner.verify')) return [];
    const decisions = DECISIONS_BY_STATUS[partner.verification_status] ?? [];
    return decisions.map((status) => {
      const isApproval = status === 'APPROVED';
      return {
        id: VERBS[status],
        label: text(`${VERBS[status]}Action`),
        isPrimary: isApproval,
        isRunning: isApproval && mutation.isPending,
        run: () =>
          isApproval ? approve(partner) : setPending({ partner, status }),
      };
    });
  }

  const isRejection = pending?.status === 'REJECTED';
  const verb = VERBS[pending?.status];
  const dialog = pending && (
    <ReasonDialog
      isOpen
      onClose={closeDialog}
      title={t(`${PREFIX}.${verb}ConfirmTitle`, {
        name: pending.partner.display_name,
      })}
      description={text(`${verb}ConfirmDescription`)}
      reasonLabel={text('reviewNoteLabel')}
      placeholder={text(
        isRejection ? 'rejectNotePlaceholder' : 'reviewNotePlaceholder',
      )}
      helperText={isRejection ? text('reviewNoteOptionalHint') : undefined}
      requiredMessage={isRejection ? undefined : text('reviewNoteRequired')}
      maxLength={NOTE_MAX_LENGTH}
      confirmLabel={text(`${verb}Action`)}
      isDestructive={isRejection}
      onConfirm={async (reviewNote) => {
        await decide(pending.partner, pending.status, reviewNote);
        showToast(text(`${verb}Success`), { variant: 'success' });
      }}
    />
  );

  return { getActions, dialog };
}
