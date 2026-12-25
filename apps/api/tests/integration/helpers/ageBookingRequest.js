/** Makes a booking request older than the partner has to answer it, so that the next SLA sweep expires it. */

import config from '../../../src/config/index.js';
import { getMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';

export async function ageBookingRequest(bookingId) {
  await getMysqlPool().query(
    `UPDATE bookings
     SET requested_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? HOUR)
     WHERE id = ?`,
    [config.booking.pendingVendorSlaHours + 1, bookingId],
  );
}

export default ageBookingRequest;
