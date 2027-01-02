/** The booked place in a picture, or in the brand's own drawing when none loads. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import DestinationArt from '../../../../components/DestinationArt/DestinationArt.jsx';
import styles from './BookingCover.module.scss';

export default function BookingCover({ booking, isEager = false }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const url = booking.listing_cover_url;

  return url && url !== failedUrl ? (
    <img
      src={url}
      alt=""
      className={styles.cover}
      loading={isEager ? 'eager' : 'lazy'}
      onError={() => setFailedUrl(url)}
    />
  ) : (
    <DestinationArt seed={booking.listing_id} className={styles.cover} />
  );
}

BookingCover.propTypes = {
  booking: PropTypes.shape({
    listing_id: PropTypes.number.isRequired,
    listing_cover_url: PropTypes.string,
  }).isRequired,
  // The first thing on the page.
  isEager: PropTypes.bool,
};
