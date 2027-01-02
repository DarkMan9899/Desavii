/**
 * BookingDetailPageContent — `/:locale/account/bookings/:id`: one booking
 * of the customer, whatever was booked. Where it stands and what can be
 * done comes first; then what was booked, the place and its rules, the
 * customer's own details and what happened to it.
 *
 * The price is the one recorded when the booking was made
 * (`resolveBookingDisplayAmount`), never worked out again.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { AskAiButton } from '../../../ai/index.js';
import { BookingPaymentSection } from '../../../payments/index.js';
import { isBookingRequest } from '../../constants/customerBookings.js';
import { useBookingQuery } from '../../queries/useBookingQuery.js';
import BookingItems from '../BookingItems/BookingItems.jsx';
import BookingContactPanel from './BookingContactPanel.jsx';
import BookingPlacePanel from './BookingPlacePanel.jsx';
import BookingProgressPanel from './BookingProgressPanel.jsx';
import BookingReviewPanel from './BookingReviewPanel.jsx';
import BookingRulesPanel from './BookingRulesPanel.jsx';
import BookingSummaryCard from './BookingSummaryCard.jsx';
import useCustomerBookingActions from './useCustomerBookingActions.jsx';
import styles from './BookingDetailPageContent.module.scss';

const PREFIX = 'bookings.detail';
const REVIEWABLE_STATUS = 'COMPLETED';
// The picture and what the booking says under it, on a phone.
const SUMMARY_HEIGHT = 560;

export default function BookingDetailPageContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const bookingId = Number(id);
  const query = useBookingQuery(bookingId);
  const actions = useCustomerBookingActions(bookingId, query);
  const booking = query.data;
  const trail = [{ label: t('bookings.list.heading'), path: 'bookings' }];

  if (query.isPending) {
    // A page of its own (`key`): the booking replaces it instead of pushing
    // its parts around.
    return (
      <AccountPage key="loading" title={t(`${PREFIX}.title`)} trail={trail}>
        <Skeleton variant="rect" height={SUMMARY_HEIGHT} />
      </AccountPage>
    );
  }

  if (!booking) {
    return (
      <AccountPage title={t(`${PREFIX}.title`)} trail={trail}>
        <DetailState query={query} errorTitle={t(`${PREFIX}.error.title`)} />
      </AccountPage>
    );
  }

  const heading = t(`${PREFIX}.heading`, {
    reference: booking.booking_reference,
  });

  return (
    <AccountPage
      title={booking.listing_title ?? heading}
      description={booking.listing_title ? heading : undefined}
      trail={trail}
    >
      <BookingSummaryCard booking={booking} actions={actions} />
      <DetailColumns
        aside={
          <>
            <BookingPlacePanel booking={booking} />
            <BookingProgressPanel bookingId={booking.id} />
            <div className={styles.askAi}>
              <AskAiButton
                label={t('ai.contextButtons.askAboutBooking')}
                contextType="booking"
                contextId={booking.id}
                initialMessage={t('ai.contextButtons.bookingInitialMessage')}
                variant="ghost"
                size="sm"
              />
            </div>
          </>
        }
      >
        <Panel
          title={t(
            isBookingRequest(booking.status)
              ? `${PREFIX}.tripRequested`
              : `${PREFIX}.trip`,
          )}
        >
          <BookingItems booking={booking} isForGuest />
        </Panel>
        {booking.cancellation_reason && (
          <Panel title={t(`${PREFIX}.cancellationReason`)}>
            <p>{booking.cancellation_reason}</p>
          </Panel>
        )}
        <BookingPaymentSection booking={booking} />
        {booking.status === REVIEWABLE_STATUS && (
          <BookingReviewPanel booking={booking} />
        )}
        <BookingRulesPanel booking={booking} />
        <BookingContactPanel booking={booking} />
      </DetailColumns>
    </AccountPage>
  );
}
