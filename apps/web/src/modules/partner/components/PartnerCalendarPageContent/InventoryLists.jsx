/**
 * What the partner took out of the unit's calendar, and can put back:
 * blocks, reservations made elsewhere, and dates closed for the whole
 * listing.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import ScrollTabs from '../../../../components/workspace/ScrollTabs.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import {
  PARTNER_CAPABILITIES,
  useCancelExternalReservationMutation,
  usePartnerCapability,
  useReleaseInventoryBlockMutation,
  useRemoveBlackoutMutation,
} from '../../../availability/index.js';
import InventoryRecordList from './InventoryRecordList/InventoryRecordList.jsx';

const PREFIX = 'partner.calendar';

const isRunningFor = (mutation, id) =>
  mutation.isPending && mutation.variables?.id === id;

function useBlockRecords({ listingId, blocks, onEditBlock }) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const release = useReleaseInventoryBlockMutation(listingId);
  const canManage = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
  );

  return blocks.map((block) => ({
    id: block.id,
    dateFrom: block.date_from,
    dateTo: block.date_to,
    details: [
      { label: t(`${PREFIX}.blocks.columns.quantity`), value: block.quantity },
      {
        label: t(`${PREFIX}.blocks.columns.reason`),
        value: t(`${PREFIX}.blocks.reasonCodes.${block.reason_code}`),
      },
      block.notes && {
        label: t(`${PREFIX}.blocks.columns.notes`),
        value: block.notes,
      },
    ].filter(Boolean),
    actions: canManage && (
      <ActionButtons
        actions={[
          {
            id: 'edit',
            label: t(`${PREFIX}.blocks.editAction`),
            run: () => onEditBlock(block),
          },
          {
            id: 'release',
            label: t(`${PREFIX}.blocks.unblockAction`),
            isRunning: isRunningFor(release, block.id),
            run: () =>
              runAction({
                perform: () => release.mutateAsync({ id: block.id }),
                successMessage: t(`${PREFIX}.blocks.releaseSuccess`),
                errorMessage: t(`${PREFIX}.blocks.releaseError`),
              }),
          },
        ]}
      />
    ),
  }));
}

function useExternalRecords({ listingId, externals }) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const cancel = useCancelExternalReservationMutation(listingId);
  const canManage = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
  );

  return externals.map((reservation) => ({
    id: reservation.id,
    dateFrom: reservation.date_from,
    dateTo: reservation.date_to,
    details: [
      {
        label: t(`${PREFIX}.external.columns.quantity`),
        value: reservation.quantity,
      },
      {
        label: t(`${PREFIX}.external.columns.source`),
        value: t(`${PREFIX}.external.sourceCodes.${reservation.source_code}`),
      },
      reservation.guest_name && {
        label: t(`${PREFIX}.external.columns.guest`),
        value: reservation.guest_name,
      },
      reservation.external_reference && {
        label: t(`${PREFIX}.external.columns.reference`),
        value: reservation.external_reference,
      },
      reservation.notes && {
        label: t(`${PREFIX}.blocks.columns.notes`),
        value: reservation.notes,
      },
    ].filter(Boolean),
    actions: canManage && (
      <ActionButtons
        actions={[
          {
            id: 'cancel',
            label: t(`${PREFIX}.external.cancelAction`),
            isRunning: isRunningFor(cancel, reservation.id),
            run: () =>
              runAction({
                // Only this copy goes: the reservation still stands where
                // it was made, and has to be cancelled there too.
                confirmation: {
                  title: t(`${PREFIX}.external.cancelConfirmTitle`),
                  description: t(`${PREFIX}.external.cancelConfirmDescription`),
                  confirmLabel: t(`${PREFIX}.external.cancelAction`),
                  cancelLabel: t(`${PREFIX}.external.keepAction`),
                  isDestructive: true,
                },
                perform: () => cancel.mutateAsync({ id: reservation.id }),
                successMessage: t(`${PREFIX}.external.cancelSuccess`),
                errorMessage: t(`${PREFIX}.external.cancelError`),
              }),
          },
        ]}
      />
    ),
  }));
}

function useClosureRecords({ listingId, closures, onDaysChanged }) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const remove = useRemoveBlackoutMutation();
  const canManage = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
  );

  return closures.map((closure) => ({
    id: closure.id,
    dateFrom: closure.date_from,
    dateTo: closure.date_to,
    details: closure.reason
      ? [{ label: t(`${PREFIX}.blocks.columns.reason`), value: closure.reason }]
      : [],
    actions: canManage && (
      <ActionButtons
        actions={[
          {
            id: 'reopen',
            label: t(`${PREFIX}.closures.reopen`),
            isRunning: isRunningFor(remove, closure.id),
            run: async () => {
              const isDone = await runAction({
                perform: () =>
                  remove.mutateAsync({ id: closure.id, listingId }),
                successMessage: t(`${PREFIX}.closures.reopenSuccess`),
                errorMessage: t(`${PREFIX}.applyError`),
              });
              if (isDone) onDaysChanged();
            },
          },
        ]}
      />
    ),
  }));
}

export default function InventoryLists({
  listingId,
  unit,
  blocks,
  externals,
  closures,
  onEditBlock,
  onDaysChanged,
  action = undefined,
}) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState('blocks');
  const recordsOf = {
    blocks: useBlockRecords({ listingId, blocks, onEditBlock }),
    external: useExternalRecords({ listingId, externals }),
    closures: useClosureRecords({ listingId, closures, onDaysChanged }),
  };

  return (
    <Panel
      title={t(`${PREFIX}.listsLabel`)}
      description={t(`${PREFIX}.listsDescription`)}
      actions={action}
    >
      <ScrollTabs
        label={t(`${PREFIX}.listsLabel`)}
        activeTab={list}
        onChange={setList}
        tabs={Object.entries(recordsOf).map(([id, records]) => {
          const label = t(`${PREFIX}.${id}.listTitle`, {
            count: records.length,
          });
          return {
            id,
            label,
            panel: (
              <InventoryRecordList
                records={records}
                // A closure is counted in days: it covers every unit.
                bookableUnitType={
                  id === 'closures' ? undefined : unit.bookable_unit_type
                }
                locale={i18n.language}
                emptyTitle={t(`${PREFIX}.${id}.emptyTitle`)}
                ariaLabel={label}
              />
            ),
          };
        })}
      />
    </Panel>
  );
}

const recordsShape = PropTypes.arrayOf(
  PropTypes.shape({
    id: PropTypes.number.isRequired,
    date_from: PropTypes.string.isRequired,
    date_to: PropTypes.string.isRequired,
  }),
);

InventoryLists.propTypes = {
  listingId: PropTypes.number.isRequired,
  unit: PropTypes.shape({ bookable_unit_type: PropTypes.string.isRequired })
    .isRequired,
  blocks: recordsShape.isRequired,
  externals: recordsShape.isRequired,
  closures: recordsShape.isRequired,
  onEditBlock: PropTypes.func.isRequired,
  onDaysChanged: PropTypes.func.isRequired,
  // Beside the heading.
  action: PropTypes.node,
};
