/** What was booked, with the dishes and extras asked for in advance. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Stack } from '@desavii/ui/components/layout';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { bookingItemRows } from '../../utils/bookingItemRows.js';
import BookingItemExtras from '../BookingItemExtras/BookingItemExtras.jsx';
import BookingItemMenuPreorder from '../BookingItemMenuPreorder/BookingItemMenuPreorder.jsx';

export default function BookingItems({ booking, isForGuest = false }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDay } = useWorkspaceFormat();

  return (
    <Stack gap="6">
      {booking.items.map((item) => (
        <Stack key={item.id} gap="4">
          <DetailList
            items={bookingItemRows(t, booking, item, formatDay, {
              isForGuest,
            })}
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
  );
}

BookingItems.propTypes = {
  booking: PropTypes.shape({
    booking_type: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    items: PropTypes.arrayOf(
      PropTypes.shape({ id: PropTypes.number.isRequired }),
    ).isRequired,
  }).isRequired,
  // The traveller's own view, see `bookingItemRows`.
  isForGuest: PropTypes.bool,
};
