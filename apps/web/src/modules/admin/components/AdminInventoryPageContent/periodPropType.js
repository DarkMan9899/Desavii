import PropTypes from 'prop-types';

/** One bookable unit over a span of days, both ends included. */
export default PropTypes.shape({
  unitId: PropTypes.number,
  from: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
});
