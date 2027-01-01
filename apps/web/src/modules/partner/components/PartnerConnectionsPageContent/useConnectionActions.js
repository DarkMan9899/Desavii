/** What can be done with a connection, and what its results mean. */

import { useTranslation } from 'react-i18next';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import {
  useDisconnectInventoryConnectionMutation,
  useSyncInventoryConnectionMutation,
  useTestInventoryConnectionMutation,
  useUpdateInventoryConnectionMutation,
} from '../../../availability/index.js';
import { readsCalendar } from './connectionPurpose.js';
import describeFeedError from './feedError.js';

const PREFIX = 'partner.connections';
const RUN_VARIANTS = {
  SUCCESS: 'success',
  PARTIAL: 'warning',
  FAILED: 'danger',
};

export default function useConnectionActions(partnerId) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const test = useTestInventoryConnectionMutation();
  const sync = useSyncInventoryConnectionMutation(partnerId);
  const update = useUpdateInventoryConnectionMutation(partnerId);
  const disconnect = useDisconnectInventoryConnectionMutation(partnerId);

  const describeTest = ({ data }) => ({
    text: data.ok
      ? t(`${PREFIX}.testPassed`, { count: data.events_count ?? 0 })
      : describeFeedError(t, data.code),
    variant: data.ok ? 'success' : 'danger',
  });
  const describeRun = ({ data }) => ({
    text:
      data.status === 'FAILED'
        ? describeFeedError(t, data.error_code)
        : t(`${PREFIX}.syncOutcome.${data.status}`, {
            created: data.records_created,
            updated: data.records_updated,
          }),
    variant: RUN_VARIANTS[data.status],
  });

  const readNow = (id) =>
    runAction({
      perform: () => sync.mutateAsync({ id }),
      successMessage: describeRun,
      errorMessage: t(`${PREFIX}.syncError`),
    });

  function getActions(connection, { onEdit, onDisconnected }) {
    const { id } = connection;
    const isRunning = (mutation) =>
      mutation.isPending && mutation.variables?.id === id;
    const isPaused = connection.status === 'PAUSED';

    const setStatus = (status, name) =>
      runAction({
        perform: () => update.mutateAsync({ id, status }),
        successMessage: t(`${PREFIX}.${name}Success`),
        errorMessage: t(`${PREFIX}.updateError`),
      });
    const askToDisconnect = async () => {
      const isDone = await runAction({
        confirmation: {
          title: t(`${PREFIX}.disconnectConfirmTitle`, {
            name: connection.name,
          }),
          description: t(`${PREFIX}.disconnectConfirmDescription`),
          confirmLabel: t(`${PREFIX}.disconnectConfirmAction`),
          isDestructive: true,
        },
        perform: () => disconnect.mutateAsync({ id }),
        successMessage: t(`${PREFIX}.disconnectSuccess`),
        errorMessage: t(`${PREFIX}.disconnectError`),
      });
      if (isDone) onDisconnected();
    };

    const readingActions = [
      !isPaused && {
        id: 'sync',
        label: t(`${PREFIX}.syncAction`),
        isPrimary: true,
        isRunning: isRunning(sync),
        run: () => readNow(id),
      },
      {
        id: 'test',
        label: t(`${PREFIX}.testAction`),
        isRunning: isRunning(test),
        run: () =>
          runAction({
            perform: () => test.mutateAsync({ id }),
            successMessage: describeTest,
            errorMessage: t(`${PREFIX}.testError`),
          }),
      },
      isPaused
        ? {
            id: 'resume',
            label: t(`${PREFIX}.resumeAction`),
            isRunning: isRunning(update),
            run: () => setStatus('ACTIVE', 'resume'),
          }
        : {
            id: 'pause',
            label: t(`${PREFIX}.pauseAction`),
            isRunning: isRunning(update),
            run: () => setStatus('PAUSED', 'pause'),
          },
    ];

    return [
      ...(readsCalendar(connection) ? readingActions : []),
      { id: 'edit', label: t(`${PREFIX}.editAction`), run: onEdit },
      {
        id: 'disconnect',
        label: t(`${PREFIX}.disconnectAction`),
        isRunning: isRunning(disconnect),
        run: askToDisconnect,
      },
    ].filter(Boolean);
  }

  return { getActions, readNow };
}
