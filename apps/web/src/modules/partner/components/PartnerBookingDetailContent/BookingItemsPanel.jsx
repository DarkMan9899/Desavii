/** What was booked, with the dishes and extras asked for in advance. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import { BookingItems } from '../../../bookings/index.js';

export default function BookingItemsPanel({ booking }) {
  const { t } = useTranslation();

  return (
    <Panel title={t('partner.bookings.record.items')}>
      <BookingItems booking={booking} />
    </Panel>
  );
}

BookingItemsPanel.propTypes = {
  booking: PropTypes.shape({ id: PropTypes.number.isRequired }).isRequired,
};
