/**
 * What an administrator can do with a company's calendar connection. Only
 * the kinds the server can really reach are tested and synchronised.
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  useDisconnectInventoryConnectionMutation,
  useSyncInventoryConnectionMutation,
  useTestInventoryConnectionMutation,
} from '../../../availability/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';

const PREFIX = 'partner.connections';
const REACHABLE_TYPES = ['MANUAL', 'ICAL'];

export const isReachable = (connection) =>
  REACHABLE_TYPES.includes(connection.connector_type);

export default function useConnectionActions(partnerId) {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const runAction = useAdminAction();
  const testMutation = useTestInventoryConnectionMutation();
  const syncMutation = useSyncInventoryConnectionMutation(partnerId);
  const disconnectMutation =
    useDisconnectInventoryConnectionMutation(partnerId);

  const describeTest = ({ data }) => ({
    text: t(`${PREFIX}.${data.ok ? 'testSuccess' : 'testFailure'}`, {
      message: data.message,
    }),
    variant: data.ok ? 'success' : 'danger',
  });
  const describeSync = ({ data }) => ({
    text: t(`${PREFIX}.syncSuccess`, {
      status: t(`${PREFIX}.syncStatuses.${data.status}`, {
        defaultValue: data.status,
      }),
    }),
    variant: data.status === 'FAILED' ? 'danger' : 'success',
  });

  return function getActions(connection) {
    if (!permissions.includes('inventory.manage_all')) return [];
    const action = (id, mutation, options) => ({
      id,
      label: t(`${PREFIX}.${id}Action`),
      isRunning: mutation.isPending && mutation.variables?.id === connection.id,
      run: () =>
        runAction({
          perform: () => mutation.mutateAsync({ id: connection.id }),
          errorMessage: t(`${PREFIX}.${id}Error`),
          ...options,
        }),
    });
    return [
      isReachable(connection) &&
        action('test', testMutation, { successMessage: describeTest }),
      isReachable(connection) &&
        action('sync', syncMutation, { successMessage: describeSync }),
      action('disconnect', disconnectMutation, {
        confirmation: {
          title: t(`${PREFIX}.disconnectConfirmTitle`, {
            name: connection.name,
          }),
          description: t(`${PREFIX}.disconnectConfirmDescription`),
          confirmLabel: t(`${PREFIX}.disconnectConfirmAction`),
          isDestructive: true,
        },
        successMessage: t(`${PREFIX}.disconnectSuccess`),
      }),
    ].filter(Boolean);
  };
}
