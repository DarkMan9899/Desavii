/**
 * The current status of a booking for a message about it — shared/
 * cross-module, like `listingTitleRepository.js`.
 */

import { getMysqlPool } from '../mysqlPool.js';

/**
 * @param {number} bookingId
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [connection]
 * @returns {Promise<string|null>} e.g. 'PENDING_VENDOR'
 */
export async function findBookingStatusCode(
  bookingId,
  connection = getMysqlPool(),
) {
  const [[row]] = await connection.query(
    `SELECT bs.code
     FROM bookings b
     JOIN booking_statuses bs ON bs.id = b.status_id
     WHERE b.id = ?`,
    [bookingId],
  );
  return row?.code ?? null;
}

export default { findBookingStatusCode };
