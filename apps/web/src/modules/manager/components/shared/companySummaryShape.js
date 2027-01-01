/** One assigned company in `GET /managers/mine/dashboard`. */

import PropTypes from 'prop-types';

export const companySummaryShape = PropTypes.shape({
  partner_id: PropTypes.number.isRequired,
  display_name: PropTypes.string.isRequired,
  slug: PropTypes.string,
  logo_url: PropTypes.string,
  verification_status: PropTypes.string.isRequired,
  assigned_at: PropTypes.string.isRequired,
  bookings: PropTypes.shape({
    pending: PropTypes.number.isRequired,
    // When the first of the pending requests expires.
    answer_by: PropTypes.string,
    today: PropTypes.number.isRequired,
    upcoming: PropTypes.number.isRequired,
  }).isRequired,
  listings: PropTypes.shape({
    by_status: PropTypes.objectOf(PropTypes.number).isRequired,
    need_attention: PropTypes.number.isRequired,
  }).isRequired,
  availability: PropTypes.shape({
    units: PropTypes.number.isRequired,
    unavailable_today: PropTypes.number.isRequired,
  }).isRequired,
});

export default companySummaryShape;
