/**
 * Moderating a listing, the same from the list and from its own page:
 * which decisions its status allows (`utils/listingModerationActions.js`,
 * the server's own rules), the confirmation or the required reason, and
 * the result. The page renders `dialog` once.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import ReasonDialog from '../components/shared/ReasonDialog.jsx';
import { useUpdateListingModerationStatusMutation } from '../mutations/useUpdateListingModerationStatusMutation.js';
import {
  getAllowedModerationActions,
  moderationErrorMessageKey,
} from '../utils/listingModerationActions.js';
import useAdminAction from './useAdminAction.js';

const PREFIX = 'admin.listingModeration';

export default function useListingModeration() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const runAction = useAdminAction();
  const mutation = useUpdateListingModerationStatusMutation();
  // The decision waiting for its reason: `{ listing, decision }`.
  const [pending, setPending] = useState(null);
  const closeDialog = useCallback(() => setPending(null), []);

  const describeError = (error) => t(moderationErrorMessageKey(error));
  const decide = (listing, { status }, notes) =>
    mutation.mutateAsync({
      id: listing.id,
      status,
      notes,
      seenUpdatedAt: listing.updated_at,
    });

  function runDecision(listing, decision) {
    if (decision.requiresReason) {
      setPending({ listing, decision });
      return undefined;
    }
    const { kind } = decision;
    return runAction({
      confirmation: {
        title: t(`${PREFIX}.${kind}ConfirmTitle`, { title: listing.title }),
        description: t(`${PREFIX}.${kind}ConfirmDescription`),
        confirmLabel: t(`${PREFIX}.${kind}Action`),
        isDestructive: kind !== 'approve',
      },
      perform: () => decide(listing, decision),
      successMessage: t(`${PREFIX}.${kind}Success`),
      errorMessage: describeError,
    });
  }

  /**
   * @param {{id: number, title: string, status: string,
   *   updated_at: string}} listing
   */
  function getActions(listing) {
    if (!permissions.includes('listing.moderate')) return [];
    return getAllowedModerationActions(listing).map((decision) => ({
      id: decision.kind,
      label: t(`${PREFIX}.${decision.kind}Action`),
      isPrimary: decision.kind === 'approve',
      isRunning:
        mutation.isPending &&
        mutation.variables?.id === listing.id &&
        mutation.variables?.status === decision.status,
      isDisabled: mutation.isPending,
      run: () => runDecision(listing, decision),
    }));
  }

  const kind = pending?.decision.kind;
  const dialog = pending && (
    <ReasonDialog
      isOpen
      onClose={closeDialog}
      title={t(`${PREFIX}.${kind}DialogTitle`, {
        title: pending.listing.title,
      })}
      description={t(`${PREFIX}.${kind}DialogDescription`)}
      reasonLabel={t(`${PREFIX}.reasonLabel`)}
      placeholder={t(`${PREFIX}.reasonPlaceholder`)}
      requiredMessage={t(`${PREFIX}.reasonRequiredHint`)}
      confirmLabel={t(`${PREFIX}.${kind}Action`)}
      isDestructive
      getErrorTitle={describeError}
      onConfirm={async (reason) => {
        await decide(pending.listing, pending.decision, reason);
        showToast(t(`${PREFIX}.${kind}Success`), { variant: 'success' });
      }}
    />
  );

  return { getActions, dialog };
}
