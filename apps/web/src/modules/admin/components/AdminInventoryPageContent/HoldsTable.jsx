/** Places kept for customers who are checking out right now. */

import { useTranslation } from 'react-i18next';
import { useUnitHoldsQuery } from '../../../availability/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import periodPropType from './periodPropType.js';

export default function HoldsTable({ period }) {
  const { t } = useTranslation();
  const { formatDateTime, formatDay } = useAdminFormat();
  const query = useUnitHoldsQuery(period.unitId, period.from, period.to);

  const columns = [
    {
      key: 'range',
      header: t('admin.inventory.holds.columns.range'),
      render: (row) =>
        `${formatDay(row.date_from)} – ${formatDay(row.date_to)}`,
    },
    {
      key: 'user',
      header: t('admin.inventory.holds.columns.user'),
      render: (row) => (
        <RecordLink kind="user" id={row.user_id}>
          {`#${row.user_id}`}
        </RecordLink>
      ),
    },
    {
      key: 'expiresAt',
      header: t('admin.inventory.holds.columns.expiresAt'),
      render: (row) => formatDateTime(row.expires_at),
    },
  ];

  return (
    <AdminTable
      caption={t('admin.inventory.holds.tabLabel')}
      columns={columns}
      rows={query.data ?? []}
      query={query}
      emptyTitle={t('admin.inventory.holds.emptyTitle')}
      isFramed={false}
    />
  );
}

HoldsTable.propTypes = { period: periodPropType.isRequired };
