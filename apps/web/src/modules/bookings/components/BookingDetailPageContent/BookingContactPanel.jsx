/** What the customer left for the company: how to reach them, and a note. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';

export default function BookingContactPanel({ booking }) {
  const { t } = useTranslation();
  const contact = booking.guest_contact_snapshot;
  const items = [
    { label: t('bookings.detail.contactName'), value: contact.fullName },
    { label: t('bookings.detail.contactEmail'), value: contact.email },
    contact.phone && {
      label: t('bookings.detail.contactPhone'),
      value: contact.phone,
    },
    booking.customer_notes && {
      label: t('bookings.detail.notes'),
      value: booking.customer_notes,
      isWide: true,
    },
  ];

  return (
    <Panel title={t('bookings.detail.contact')}>
      <DetailList items={items.filter(Boolean)} />
    </Panel>
  );
}

BookingContactPanel.propTypes = {
  booking: PropTypes.shape({
    guest_contact_snapshot: PropTypes.shape({
      fullName: PropTypes.string,
      email: PropTypes.string,
      phone: PropTypes.string,
    }).isRequired,
    customer_notes: PropTypes.string,
  }).isRequired,
};
