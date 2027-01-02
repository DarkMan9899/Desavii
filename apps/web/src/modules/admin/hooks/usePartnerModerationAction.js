/**
 * Hiding a company from the marketplace ("suspend") and showing it again
 * ("restore"). Only an approved company can be hidden or shown: before that
 * guests never see it, and its application is what needs the decision. A
 * suspension needs a reason the owner can read: while `suspending` is set,
 * the page shows `SuspendCompanyDialog`.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useUpdatePartnerModerationStatusMutation } from '../mutations/useUpdatePartnerModerationStatusMutation.js';
import useAdminAction from './useAdminAction.js';

const PREFIX = 'admin.partners';

export default function usePartnerModerationAction() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const mutation = useUpdatePartnerModerationStatusMutation();
  const runAction = useAdminAction();
  // The company whose suspension waits for its reason.
  const [suspending, setSuspending] = useState(null);
  const cancelSuspension = useCallback(() => setSuspending(null), []);

  const restore = (partner) =>
    runAction({
      confirmation: {
        title: t(`${PREFIX}.restoreConfirmTitle`, {
          name: partner.display_name,
        }),
        description: t(`${PREFIX}.restoreConfirmDescription`),
        confirmLabel: t(`${PREFIX}.restoreConfirmAction`),
      },
      perform: () =>
        mutation.mutateAsync({
          id: partner.id,
          status: 'APPROVED',
          seenUpdatedAt: partner.updated_at,
        }),
      successMessage: t(`${PREFIX}.restoreSuccess`),
      errorMessage: t(`${PREFIX}.statusError`),
    });

  /** The action open on a company now, or `null`. */
  function getModerationAction(partner) {
    if (!permissions.includes('partner.moderate')) return null;
    if (partner.verification_status !== 'APPROVED') return null;
    const isSuspension = partner.moderation_status !== 'FLAGGED';
    return {
      label: t(
        isSuspension
          ? `${PREFIX}.suspendConfirmAction`
          : `${PREFIX}.restoreConfirmAction`,
      ),
      isDestructive: isSuspension,
      isRunning: mutation.isPending && mutation.variables?.id === partner.id,
      run: () => (isSuspension ? setSuspending(partner) : restore(partner)),
    };
  }

  /** Rejects when the suspension failed, so its dialog can say so. */
  async function suspend(reviewNote) {
    await mutation.mutateAsync({
      id: suspending.id,
      status: 'FLAGGED',
      reviewNote,
      seenUpdatedAt: suspending.updated_at,
    });
    showToast(t(`${PREFIX}.suspendSuccess`), { variant: 'success' });
  }

  return { getModerationAction, suspending, suspend, cancelSuspension };
}
