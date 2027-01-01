/** Days a company closed by hand, with a way to open them again. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  useInventoryBlocksQuery,
  useReleaseInventoryBlockMutation,
} from '../../../availability/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminTable from '../shared/AdminTable.jsx';

const PREFIX = 'admin.inventory.blocks';

export default function BlocksTable({ listingId, unitId = null }) {
  const { t } = useTranslation();
  const { formatDay, formatNumber } = useAdminFormat();
  const { permissions } = useAuth();
  const runAction = useAdminAction();
  const query = useInventoryBlocksQuery(listingId);
  const mutation = useReleaseInventoryBlockMutation(listingId);
  const blocks = (query.data ?? []).filter(
    (block) => block.bookable_unit_id === unitId && !block.released_at,
  );

  const release = (block) => ({
    label: t(`${PREFIX}.releaseAction`),
    isRunning: mutation.isPending && mutation.variables?.id === block.id,
    run: () =>
      runAction({
        confirmation: {
          title: t(`${PREFIX}.releaseConfirmTitle`),
          description: t(`${PREFIX}.releaseConfirmDescription`),
          confirmLabel: t(`${PREFIX}.releaseAction`),
          isDestructive: true,
        },
        perform: () => mutation.mutateAsync({ id: block.id }),
        successMessage: t(`${PREFIX}.releaseSuccess`),
        errorMessage: t('admin.inventory.actionError'),
      }),
  });

  const columns = [
    {
      key: 'range',
      header: t(`${PREFIX}.columns.range`),
      render: (row) =>
        `${formatDay(row.date_from)} – ${formatDay(row.date_to)}`,
    },
    {
      key: 'quantity',
      header: t(`${PREFIX}.columns.quantity`),
      align: 'right',
      render: (row) => formatNumber(row.quantity),
    },
    {
      key: 'reason',
      header: t(`${PREFIX}.columns.reason`),
      render: (row) =>
        t(`partner.calendar.blocks.reasonCodes.${row.reason_code}`),
    },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        permissions.includes('inventory.manage_all') && (
          <ActionButton action={release(row)} />
        ),
    },
  ];

  return (
    <AdminTable
      caption={t(`${PREFIX}.tabLabel`)}
      columns={columns}
      rows={blocks}
      query={query}
      emptyTitle={t(`${PREFIX}.emptyTitle`)}
      isFramed={false}
    />
  );
}

BlocksTable.propTypes = {
  listingId: PropTypes.number.isRequired,
  unitId: PropTypes.number,
};
