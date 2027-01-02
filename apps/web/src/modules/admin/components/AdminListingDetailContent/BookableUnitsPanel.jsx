/**
 * What of this listing can be booked: rooms, cars, departures. One table
 * for every category, read-only; a departure's time window is shown only
 * for units that have one.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  formatBedConfiguration,
  useListingBookableUnitsQuery,
} from '../../../listings/index.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { unitTypeName } from '../../utils/bookableUnits.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTable from '../shared/AdminTable.jsx';

export default function BookableUnitsPanel({ listingId }) {
  const { t } = useTranslation();
  const { formatAmount } = useAdminFormat();
  const query = useListingBookableUnitsQuery(listingId);
  const units = query.data ?? [];
  const title = t('admin.listingDetail.commercial.bookableUnitsHeading');
  const emptyText = t('admin.listingDetail.commercial.bookableUnitsEmpty');

  const typeName = (unit) => unitTypeName(t, unit);
  const describe = (unit) =>
    [
      t('partner.listingWizard.availability.capacitySummary', {
        count: unit.capacity,
      }),
      unit.max_guests !== null &&
        unit.max_guests !== undefined &&
        t('partner.listingWizard.availability.maxGuestsSummary', {
          count: unit.max_guests,
        }),
      formatBedConfiguration(t, unit.bed_configuration),
      (unit.time_slot_start || unit.time_slot_end) &&
        t('admin.listingDetail.commercial.departureWindowLabel', {
          start: unit.time_slot_start,
          end: unit.time_slot_end,
        }),
    ]
      .filter(Boolean)
      .join(' · ');

  const columns = [
    {
      key: 'name',
      header: t('admin.listingDetail.commercial.unitName'),
      render: (unit) => unit.unit_label ?? typeName(unit),
    },
    {
      key: 'type',
      header: t('admin.listingDetail.typeLabel'),
      render: typeName,
    },
    {
      key: 'details',
      header: t('admin.listingDetail.sections.details'),
      render: (unit) => describe(unit) || EMPTY_VALUE,
    },
    {
      key: 'price',
      header: t('admin.listingDetail.commercial.unitPrice'),
      align: 'right',
      isNoWrap: true,
      render: (unit) =>
        formatAmount(unit.base_price_amount, unit.base_price_currency),
    },
  ];

  return (
    <AdminPanel
      title={title}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={units.length === 0 ? emptyText : undefined}
      isFlush={units.length > 0}
    >
      <AdminTable
        caption={title}
        columns={columns}
        rows={units}
        query={query}
        emptyTitle={emptyText}
        isFramed={false}
      />
    </AdminPanel>
  );
}

BookableUnitsPanel.propTypes = {
  listingId: PropTypes.number.isRequired,
};
