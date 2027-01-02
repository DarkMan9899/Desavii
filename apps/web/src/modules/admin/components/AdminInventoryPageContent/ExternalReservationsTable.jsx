/** Reservations taken outside Desavii, with a way to cancel their record. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  useCancelExternalReservationMutation,
  useExternalReservationsQuery,
} from '../../../availability/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminTable from '../shared/AdminTable.jsx';

const PREFIX = 'admin.inventory.external';

export default function ExternalReservationsTable({
  listingId,
  unitId = null,
}) {
  const { t } = useTranslation();
  const { formatDay } = useAdminFormat();
  const { permissions } = useAuth();
  const runAction = useAdminAction();
  const query = useExternalReservationsQuery(listingId);
  const mutation = useCancelExternalReservationMutation(listingId);
  const reservations = (query.data ?? []).filter(
    (reservation) =>
      reservation.bookable_unit_id === unitId && !reservation.cancelled_at,
  );

  const cancel = (reservation) => ({
    label: t(`${PREFIX}.cancelAction`),
    isRunning: mutation.isPending && mutation.variables?.id === reservation.id,
    run: () =>
      runAction({
        confirmation: {
          title: t(`${PREFIX}.cancelConfirmTitle`),
          description: t(`${PREFIX}.cancelConfirmDescription`),
          confirmLabel: t(`${PREFIX}.cancelConfirmAction`),
          isDestructive: true,
        },
        perform: () => mutation.mutateAsync({ id: reservation.id }),
        successMessage: t(`${PREFIX}.cancelSuccess`),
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
      key: 'source',
      header: t(`${PREFIX}.columns.source`),
      render: (row) =>
        t(`partner.calendar.external.sourceCodes.${row.source_code}`),
    },
    {
      key: 'guest',
      header: t(`${PREFIX}.columns.guest`),
      render: (row) => row.guest_name || EMPTY_VALUE,
    },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        permissions.includes('inventory.manage_all') && (
          <ActionButton action={cancel(row)} />
        ),
    },
  ];

  return (
    <AdminTable
      caption={t(`${PREFIX}.tabLabel`)}
      columns={columns}
      rows={reservations}
      query={query}
      emptyTitle={t(`${PREFIX}.emptyTitle`)}
      isFramed={false}
    />
  );
}

ExternalReservationsTable.propTypes = {
  listingId: PropTypes.number.isRequired,
  unitId: PropTypes.number,
};
