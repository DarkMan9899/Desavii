/** Marks a synchronisation conflict as reviewed, for a role that may. */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useResolveConnectionConflictMutation } from '../../../availability/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';

const PREFIX = 'partner.connections';

/** What went wrong, in words. */
export const conflictTypeName = (t, conflict) =>
  t(`${PREFIX}.conflictTypes.${conflict.conflict_type}`, {
    defaultValue: conflict.conflict_type,
  });

export default function useConflictActions() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const runAction = useAdminAction();
  const mutation = useResolveConnectionConflictMutation();

  return function getActions(connectionId, conflict) {
    if (!permissions.includes('inventory.manage_all')) return [];
    return [
      {
        id: 'resolve',
        label: t(`${PREFIX}.resolveAction`),
        isRunning:
          mutation.isPending && mutation.variables?.conflictId === conflict.id,
        run: () =>
          runAction({
            confirmation: {
              title: t(`${PREFIX}.resolveConfirmTitle`),
              description: t(`${PREFIX}.resolveConfirmDescription`),
              confirmLabel: t(`${PREFIX}.resolveConfirmAction`),
            },
            perform: () =>
              mutation.mutateAsync({
                id: connectionId,
                conflictId: conflict.id,
              }),
            successMessage: t(`${PREFIX}.resolveSuccess`),
            errorMessage: t(`${PREFIX}.resolveError`),
          }),
      },
    ];
  };
}
