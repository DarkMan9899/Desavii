/**
 * How a customer's own bookings are grouped: a request nobody has answered
 * yet is never listed with a confirmed stay, and a stay belongs to the past
 * only once its last day is over.
 */
export const CUSTOMER_BOOKING_GROUPS = Object.freeze({
  // Waiting for the company's answer.
  REQUESTS: 'requests',
  // Confirmed, and not over yet: also a stay under way today.
  UPCOMING: 'upcoming',
  // Took place, or its days are over.
  PAST: 'past',
  // Did not come about: declined, cancelled or never answered.
  CLOSED: 'closed',
});

export const CUSTOMER_BOOKING_GROUP_VALUES = Object.freeze(
  Object.values(CUSTOMER_BOOKING_GROUPS),
);

export default CUSTOMER_BOOKING_GROUPS;
