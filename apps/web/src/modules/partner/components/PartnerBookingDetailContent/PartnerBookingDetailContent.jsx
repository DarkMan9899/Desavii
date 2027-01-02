/**
 * PartnerBookingDetailContent — `/:locale/partner/bookings/:id`. One
 * booking of the company: where it stands and until when it can be
 * answered, what was booked, who the guest is, and every status it went
 * through, with the actions its status allows (`useCompanyBookingActions`).
 * Its payments are the company's finances: not in the Employee Workspace.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import useCompanyWorkspace, {
  COMPANY_WORKSPACES,
} from '../../../../hooks/useCompanyWorkspace.js';
import { useBookingQuery } from '../../../bookings/index.js';
import { BookingPaymentSection } from '../../../payments/index.js';
import useCompanyBookingActions from '../../hooks/useCompanyBookingActions.jsx';
import PartnerPage from '../shared/PartnerPage.jsx';
import BookingGuestPanel from './BookingGuestPanel.jsx';
import BookingHistoryPanel from './BookingHistoryPanel.jsx';
import BookingItemsPanel from './BookingItemsPanel.jsx';
import BookingSummaryPanel from './BookingSummaryPanel.jsx';

const PREFIX = 'partner.bookings';

export default function PartnerBookingDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const isEmployee = useCompanyWorkspace() === COMPANY_WORKSPACES.EMPLOYEE;
  const bookingId = Number(id);
  const query = useBookingQuery(bookingId);
  const booking = query.data;
  const { actions, dialog } = useCompanyBookingActions(bookingId, booking);
  const trail = [{ label: t(`${PREFIX}.heading`), path: 'bookings' }];

  if (!booking) {
    // A page of its own (`key`): the booking, with its longer title and the
    // actions of its status, replaces it instead of pushing its parts down.
    return (
      <PartnerPage
        key="fallback"
        title={t(`${PREFIX}.record.title`)}
        trail={trail}
      >
        <DetailState
          query={query}
          errorTitle={t(`${PREFIX}.detail.error.title`)}
        />
      </PartnerPage>
    );
  }

  return (
    <PartnerPage
      title={t(`${PREFIX}.detail.heading`, {
        reference: booking.booking_reference,
      })}
      trail={trail}
      actions={<ActionButtons actions={actions} size="md" />}
    >
      <DetailColumns
        aside={
          <>
            <BookingGuestPanel booking={booking} />
            <BookingHistoryPanel booking={booking} />
          </>
        }
      >
        <BookingSummaryPanel booking={booking} />
        <BookingItemsPanel booking={booking} />
        {!isEmployee && <BookingPaymentSection booking={booking} readOnly />}
      </DetailColumns>
      {dialog}
    </PartnerPage>
  );
}
