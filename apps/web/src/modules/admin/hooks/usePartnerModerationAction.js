/**
 * Hiding a company from the marketplace ("suspend") and showing it again
 * ("restore").
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useUpdatePartnerModerationStatusMutation } from '../mutations/useUpdatePartnerModerationStatusMutation.js';
import useAdminAction from './useAdminAction.js';

export default function usePartnerModerationAction() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const mutation = useUpdatePartnerModerationStatusMutation();
  const runAction = useAdminAction();

  /** The action open on a company now, or `null`. */
  return function getModerationAction(partner) {
    if (!permissions.includes('partner.moderate')) return null;
    const isSuspension = partner.moderation_status !== 'FLAGGED';
    const verb = isSuspension ? 'suspend' : 'restore';
    return {
      label: t(`admin.partners.${verb}ConfirmAction`),
      isDestructive: isSuspension,
      isRunning: mutation.isPending && mutation.variables?.id === partner.id,
      run: () =>
        runAction({
          confirmation: {
            title: t(`admin.partners.${verb}ConfirmTitle`, {
              name: partner.display_name,
            }),
            description: t(`admin.partners.${verb}ConfirmDescription`),
            confirmLabel: t(`admin.partners.${verb}ConfirmAction`),
            isDestructive: isSuspension,
          },
          perform: () =>
            mutation.mutateAsync({
              id: partner.id,
              status: isSuspension ? 'FLAGGED' : 'APPROVED',
              seenUpdatedAt: partner.updated_at,
            }),
          successMessage: t(`admin.partners.${verb}Success`),
          errorMessage: t('admin.partners.statusError'),
        }),
    };
  };
}
