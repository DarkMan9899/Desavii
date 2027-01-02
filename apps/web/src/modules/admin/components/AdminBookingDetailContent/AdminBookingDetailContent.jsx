/**
 * AdminBookingDetailContent — `/:locale/admin/bookings/:id`. One booking:
 * what was booked, by whom and with which company, its payment, and every
 * status it went through, with the actions its status allows
 * (`useBookingActions`).
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import {
  BookingItemExtras,
  BookingItemMenuPreorder,
  bookingItemRows,
  isFreeReservation,
} from '../../../bookings/index.js';
import { BookingPaymentSection } from '../../../payments/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useBookingActions from '../../hooks/useBookingActions.jsx';
import { useAdminBookingDetailQuery } from '../../queries/useAdminBookingDetailQuery.js';
import { useAdminBookingHistoryQuery } from '../../queries/useAdminBookingHistoryQuery.js';
import ActionButton from '../shared/ActionButton.jsx';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import StatusChange from '../shared/StatusChange.jsx';
import Timeline from '../shared/Timeline.jsx';

const NO_REFUND = 'NOT_APPLICABLE';

export default function AdminBookingDetailContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const { formatAmount, formatDateTime, formatDay } = useAdminFormat();
  const bookingId = Number(id);
  const query = useAdminBookingDetailQuery(bookingId);
  const historyQuery = useAdminBookingHistoryQuery(bookingId);
  const booking = query.data;
  const { actions, refundReviewAction, dialog } = useBookingActions(booking);
  const text = (key, values) => t(`admin.bookingDetail.${key}`, values);
  const trail = [{ label: t('admin.bookings.heading'), path: 'bookings' }];

  if (!booking) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={query}
        errorTitle={text('error.title')}
      />
    );
  }

  const contact = booking.guest_contact_snapshot;
  const history = historyQuery.data ?? [];
  const hasRefund =
    booking.refund_status && booking.refund_status !== NO_REFUND;

  return (
    <AdminPage
      title={text('heading', { reference: booking.booking_reference })}
      trail={trail}
      actions={<ActionButtons actions={actions} size="md" />}
    >
      <DetailColumns
        aside={
          <>
            <AdminPanel title={text('contacts')}>
              <DetailList
                items={[
                  {
                    label: text('customer'),
                    value: (
                      <RecordLink kind="user" id={booking.customer_user_id}>
                        {booking.customer_display_name ??
                          t('admin.bookings.table.customerLink', {
                            id: booking.customer_user_id,
                          })}
                      </RecordLink>
                    ),
                  },
                  {
                    label: text('partner'),
                    value: (
                      <RecordLink kind="partner" id={booking.partner_id}>
                        {booking.partner_display_name ??
                          t('admin.bookings.table.partnerLink', {
                            id: booking.partner_id,
                          })}
                      </RecordLink>
                    ),
                  },
                  {
                    label: t('bookings.detail.contactName'),
                    value: contact.fullName,
                  },
                  {
                    label: t('bookings.detail.contactEmail'),
                    value: contact.email,
                  },
                  {
                    label: t('bookings.detail.contactPhone'),
                    value: contact.phone,
                  },
                ]}
              />
            </AdminPanel>

            <AdminPanel
              title={text('history.heading')}
              isLoading={historyQuery.isPending}
              isError={historyQuery.isError}
              onRetry={historyQuery.refetch}
              emptyText={
                history.length === 0 ? text('history.empty') : undefined
              }
            >
              <Timeline
                entries={history.map((entry) => ({
                  id: entry.id,
                  title: entry.from_status ? (
                    <StatusChange
                      kind="booking"
                      from={entry.from_status}
                      to={entry.to_status}
                    />
                  ) : (
                    <>
                      {text('history.created')}
                      <AdminStatusBadge
                        kind="booking"
                        status={entry.to_status}
                      />
                    </>
                  ),
                  time: formatDateTime(entry.changed_at),
                }))}
              />
            </AdminPanel>
          </>
        }
      >
        <AdminPanel title={text('summary')}>
          <Stack gap="4">
            <DetailList
              items={[
                {
                  label: t('admin.bookings.table.status'),
                  value: (
                    <AdminStatusBadge kind="booking" status={booking.status} />
                  ),
                },
                {
                  label: t('bookings.detail.total'),
                  value: isFreeReservation(booking)
                    ? t('bookings.freeReservation.label')
                    : formatAmount(booking.total_amount, booking.currency),
                },
                {
                  label: text('listing'),
                  value: (
                    <RecordLink kind="listing" id={booking.listing_id}>
                      {booking.listing_title ??
                        text('listingId', { id: booking.listing_id })}
                    </RecordLink>
                  ),
                },
                ...(hasRefund
                  ? [
                      {
                        label: text('refundStatus'),
                        value: (
                          <AdminStatusBadge
                            kind="refund"
                            status={booking.refund_status}
                          />
                        ),
                      },
                    ]
                  : []),
                ...(booking.cancellation_reason
                  ? [
                      {
                        label: t('bookings.detail.cancellationReason'),
                        value: booking.cancellation_reason,
                        isWide: true,
                      },
                    ]
                  : []),
                ...(booking.customer_notes
                  ? [
                      {
                        label: text('notes'),
                        value: booking.customer_notes,
                        isWide: true,
                      },
                    ]
                  : []),
              ]}
            />
            {refundReviewAction && (
              <div>
                <ActionButton action={refundReviewAction} />
              </div>
            )}
          </Stack>
        </AdminPanel>

        <AdminPanel title={text('items')}>
          <Stack gap="6">
            {booking.items.map((item) => (
              <Stack key={item.id} gap="4">
                <DetailList
                  items={bookingItemRows(t, booking, item, formatDay)}
                />
                <BookingItemMenuPreorder
                  bookingType={booking.booking_type}
                  item={item}
                  locale={locale}
                />
                <BookingItemExtras
                  item={item}
                  bookingStatus={booking.status}
                  locale={locale}
                />
              </Stack>
            ))}
          </Stack>
        </AdminPanel>

        <BookingPaymentSection booking={booking} readOnly />
      </DetailColumns>
      {dialog}
    </AdminPage>
  );
}
