/** How a unit's places are taken, day by day. */

import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import { useUnitBreakdownQuery } from '../../../availability/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminTable from '../shared/AdminTable.jsx';
import periodPropType from './periodPropType.js';

const COUNTS = ['total', 'confirmed', 'held', 'external', 'manual'];

export default function BreakdownTable({ period }) {
  const { t } = useTranslation();
  const { formatDay, formatNumber } = useAdminFormat();
  const query = useUnitBreakdownQuery(period.unitId, period.from, period.to);

  const columns = [
    {
      key: 'date',
      header: t('admin.inventory.breakdown.columns.date'),
      isNoWrap: true,
      render: (row) => formatDay(row.date),
    },
    {
      key: 'available',
      header: t('admin.inventory.breakdown.columns.available'),
      align: 'right',
      // A day with nothing left is what people come here to explain.
      render: (row) =>
        row.available > 0 ? (
          formatNumber(row.available)
        ) : (
          <Badge
            size="sm"
            variant="danger"
            label={formatNumber(row.available)}
          />
        ),
    },
    ...COUNTS.map((key) => ({
      key,
      header: t(`admin.inventory.breakdown.columns.${key}`),
      align: 'right',
      render: (row) => formatNumber(row[key]),
    })),
  ];

  return (
    <AdminTable
      caption={t('admin.inventory.breakdown.tabLabel')}
      columns={columns}
      rows={query.data ?? []}
      rowKey="date"
      query={query}
      emptyTitle={t('admin.inventory.breakdown.emptyTitle')}
      isFramed={false}
    />
  );
}

BreakdownTable.propTypes = { period: periodPropType.isRequired };
