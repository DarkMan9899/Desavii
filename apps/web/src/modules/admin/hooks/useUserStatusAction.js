/**
 * Suspending an account, or giving a suspended or banned one back. An
 * account waiting for deletion belongs to its owner's request, and nobody
 * suspends themselves, so neither has an action.
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useUpdateUserStatusMutation } from '../mutations/useUpdateUserStatusMutation.js';
import useAdminAction from './useAdminAction.js';

const NEXT_STATUS = {
  ACTIVE: 'SUSPENDED',
  SUSPENDED: 'ACTIVE',
  BANNED: 'ACTIVE',
};

export default function useUserStatusAction() {
  const { t } = useTranslation();
  const { permissions, user: self } = useAuth();
  const mutation = useUpdateUserStatusMutation();
  const runAction = useAdminAction();

  /** The action open on an account now, or `null`. */
  return function getStatusAction(user) {
    const nextStatus = NEXT_STATUS[user.status_code];
    if (
      !nextStatus ||
      user.id === self?.id ||
      !permissions.includes('user.suspend')
    ) {
      return null;
    }
    const isSuspension = nextStatus === 'SUSPENDED';
    const verb = isSuspension ? 'suspend' : 'activate';
    return {
      label: t(`admin.users.${verb}ConfirmAction`),
      isDestructive: isSuspension,
      isRunning: mutation.isPending && mutation.variables?.id === user.id,
      run: () =>
        runAction({
          confirmation: {
            title: t(`admin.users.${verb}ConfirmTitle`, {
              name: `${user.first_name} ${user.last_name}`,
            }),
            description: t(`admin.users.${verb}ConfirmDescription`),
            confirmLabel: t(`admin.users.${verb}ConfirmAction`),
            isDestructive: isSuspension,
          },
          perform: () =>
            mutation.mutateAsync({ id: user.id, status: nextStatus }),
          successMessage: t(`admin.users.${verb}Success`),
          errorMessage: t('admin.users.statusError'),
        }),
    };
  };
}
