/**
 * Whether the API sent a notification to somebody as the platform manager of
 * a company (`managerBookingListener.js`, `managerAssignmentListener.js`), not as its owner or as a guest.
 */
export default function isForManager({ payload }) {
  return payload?.audience === 'manager';
}
