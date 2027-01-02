/** Every change to a unit's places: what caused it and when. */

import { useTranslation } from 'react-i18next';
import { useUnitLedgerQuery } from '../../../availability/index.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import AdminTable from '../shared/AdminTable.jsx';
import periodPropType from './periodPropType.js';

export default function LedgerTable({ period }) {
  const { t } = useTranslation();
  const { formatDateTime, formatDay, formatNumber } = useAdminFormat();
  const query = useUnitLedgerQuery(period.unitId, period.from, period.to);

  const columns = [
    {
      key: 'date',
      header: t('admin.inventory.ledger.columns.date'),
      isNoWrap: true,
      render: (row) => formatDay(row.date),
    },
    {
      key: 'source',
      header: t('admin.inventory.ledger.columns.source'),
      render: (row) =>
        t(`admin.inventory.ledger.sourceTypes.${row.source_type}`, {
          defaultValue: row.source_type,
        }),
    },
    {
      key: 'delta',
      header: t('admin.inventory.ledger.columns.delta'),
      align: 'right',
      render: (row) => `${row.delta > 0 ? '+' : ''}${formatNumber(row.delta)}`,
    },
    {
      key: 'quantity',
      header: t('admin.inventory.ledger.columns.quantity'),
      align: 'right',
      isNoWrap: true,
      render: (row) => `${row.quantity_before} → ${row.quantity_after}`,
    },
    {
      key: 'reason',
      header: t('admin.inventory.ledger.columns.reason'),
      render: (row) => row.reason || EMPTY_VALUE,
    },
    {
      key: 'createdAt',
      header: t('admin.inventory.ledger.columns.createdAt'),
      render: (row) => formatDateTime(row.created_at),
    },
  ];

  return (
    <AdminTable
      caption={t('admin.inventory.ledger.tabLabel')}
      columns={columns}
      rows={query.data ?? []}
      query={query}
      emptyTitle={t('admin.inventory.ledger.emptyTitle')}
      isFramed={false}
    />
  );
}

LedgerTable.propTypes = { period: periodPropType.isRequired };
