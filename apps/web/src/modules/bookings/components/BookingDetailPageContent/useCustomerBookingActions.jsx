/**
 * What a customer can do with a booking: write to the company, and cancel
 * a confirmed reservation. A request still waiting cannot be withdrawn —
 * the booking rules (`bookingStatusTransitions.js`) have no such step.
 */

import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useCreateConversationMutation } from '../../../messaging/index.js';
import { useCancelBookingMutation } from '../../mutations/useCancelBookingMutation.js';
import { formatTripDays, toTripSummary } from '../../utils/bookingTrip.js';

const CANCELLABLE_STATUS = 'CONFIRMED';
const ICON_SIZE = 16;

export default function useCustomerBookingActions(bookingId, query) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const runAction = useWorkspaceAction();
  const { formatDay } = useWorkspaceFormat();
  const cancelMutation = useCancelBookingMutation(bookingId);
  const conversationMutation = useCreateConversationMutation();
  const booking = query.data;
  if (!booking) return null;

  const cancel = () =>
    runAction({
      confirmation: {
        title: t('bookings.detail.cancelConfirmTitle'),
        description: t('bookings.detail.cancelConfirmDescription', {
          title: booking.listing_title ?? booking.booking_reference,
          dates: formatTripDays(toTripSummary(booking), formatDay),
        }),
        confirmLabel: t('bookings.detail.cancelConfirmAction'),
        cancelLabel: t('bookings.detail.cancelConfirmDismiss'),
        isDestructive: true,
      },
      perform: async () => {
        try {
          await cancelMutation.mutateAsync();
        } catch (error) {
          // Most often the company was quicker: show what it did.
          query.refetch();
          throw error;
        }
      },
      successMessage: t('bookings.detail.cancelSuccess'),
      errorMessage: t('bookings.detail.cancelError'),
    });

  // One conversation for one booking: asking again opens the same one.
  const writeToCompany = () =>
    runAction({
      perform: async () => {
        const { data } = await conversationMutation.mutateAsync({
          participantUserIds: [booking.partner_owner_user_id],
          contextType: 'booking',
          contextId: booking.id,
        });
        navigate(`/${locale}/account/messages/${data.id}`);
      },
      errorMessage: t('bookings.detail.messagePartnerError'),
    });

  return (
    <>
      {booking.partner_owner_user_id && (
        <Button
          size="sm"
          onClick={writeToCompany}
          loading={conversationMutation.isPending}
          iconLeft={<MessageCircle size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('bookings.detail.messagePartnerAction')}
        </Button>
      )}
      {booking.status === CANCELLABLE_STATUS && (
        <Button
          size="sm"
          variant="secondary"
          onClick={cancel}
          loading={cancelMutation.isPending}
        >
          {t('bookings.detail.cancelAction')}
        </Button>
      )}
    </>
  );
}
