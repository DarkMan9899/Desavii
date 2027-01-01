/**
 * MySQL-backed repository of a company's schedule: the bookings of one day
 * with what was booked, and the latest changes of status. Every query is
 * scoped to the company it is given.
 *
 * A booking is on a day by the same condition as on the dashboard
 * (`mysqlPartnerDashboardRepository.js`), so its number and this list agree.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { toDateString } from '../../../infrastructure/database/dateFormat.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';

function toBooking(row) {
  return {
    id: row.id,
    bookingReference: row.booking_reference,
    bookingTypeCode: row.booking_type,
    statusCode: row.status,
    listingId: row.listing_id,
    listingTitle: row.listing_title,
    customerFirstName: row.first_name,
    customerLastName: row.last_name,
    dateFrom: toDateString(row.date_from),
    dateTo: toDateString(row.date_to),
    startTime: row.start_time,
    requestedAt: row.requested_at,
  };
}

function toItem(row) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    // The name at the time of booking; older rows have only today's.
    unitLabel: row.unit_label_snapshot ?? row.unit_label ?? null,
    bookableUnitTypeCode: row.bookable_unit_type ?? null,
    quantity: row.quantity,
    guestCount: row.guest_count,
    startTime: row.start_time,
    endTime: row.end_time,
    pickupLocation: row.pickup_location_snapshot,
    returnLocation: row.return_location_snapshot,
  };
}

function toChange(row) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    bookingReference: row.booking_reference,
    listingTitle: row.listing_title,
    customerUserId: row.customer_user_id,
    customerFirstName: row.first_name,
    customerLastName: row.last_name,
    toStatusCode: row.to_status,
    changedBy: row.changed_by,
    changedAt: row.created_at,
  };
}

export class MySqlPartnerScheduleRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /**
   * Bookings whose days include `day`: those that start on it by their hour,
   * then those that end on it, then those that go on.
   *
   * @param {number} partnerId
   * @param {{day: string, statuses: string[], languageCode: string|null,
   *   limit: number}} query
   * @returns {Promise<{total: number, rows: object[]}>}
   */
  async getBookingsOnDay(partnerId, { day, statuses, languageCode, limit }) {
    const [rows] = await this.#pool.query(
      `SELECT dated.*, COUNT(*) OVER () AS total
       FROM (
         SELECT b.id, b.booking_reference, b.listing_id, b.requested_at,
                bt.code AS booking_type, bs.code AS status,
                ${listingTitleIn('b.listing_id')} AS listing_title,
                cu.first_name, cu.last_name,
                MIN(bi.date_from) AS date_from, MAX(bi.date_to) AS date_to,
                MIN(bi.start_time) AS start_time
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         JOIN booking_types bt ON bt.id = b.booking_type_id
         JOIN booking_items bi ON bi.booking_id = b.id
         LEFT JOIN users cu ON cu.id = b.customer_user_id
         WHERE b.partner_id = ? AND bs.code IN (?) AND b.deleted_at IS NULL
         GROUP BY b.id, cu.first_name, cu.last_name
       ) dated
       WHERE dated.date_from <= ? AND dated.date_to >= ?
       ORDER BY dated.date_from = ? DESC, dated.date_to = ? DESC,
                dated.start_time ASC, dated.id ASC
       LIMIT ?`,
      [languageCode, partnerId, statuses, day, day, day, day, limit],
    );
    return { total: Number(rows[0]?.total ?? 0), rows: rows.map(toBooking) };
  }

  /** @param {number[]} bookingIds - not empty */
  async getItemsOf(bookingIds) {
    const [rows] = await this.#pool.query(
      `SELECT bi.*, bu.unit_label, but.code AS bookable_unit_type
       FROM booking_items bi
       LEFT JOIN bookable_units bu ON bu.id = bi.bookable_unit_id
       LEFT JOIN bookable_unit_types but ON but.id = bu.bookable_unit_type_id
       WHERE bi.booking_id IN (?)
       ORDER BY bi.booking_id ASC, bi.id ASC`,
      [bookingIds],
    );
    return rows.map(toItem);
  }

  /**
   * The newest changes of status, without those to a status in `except`.
   *
   * @param {number} partnerId
   * @param {{sinceDays: number, except: string[],
   *   languageCode: string|null, limit: number}} query
   */
  async getLatestChanges(
    partnerId,
    { sinceDays, except, languageCode, limit },
  ) {
    const [rows] = await this.#pool.query(
      `SELECT latest.*, ${listingTitleIn('latest.listing_id')} AS listing_title,
              cu.first_name, cu.last_name
       FROM (
         SELECT bh.id, bh.booking_id, bh.changed_by, bh.created_at,
                bs.code AS to_status,
                b.booking_reference, b.listing_id, b.customer_user_id
         FROM bookings b
         JOIN booking_status_history bh ON bh.booking_id = b.id
         JOIN booking_statuses bs ON bs.id = bh.to_status_id
         WHERE b.partner_id = ? AND b.deleted_at IS NULL
           AND bs.code NOT IN (?)
           AND bh.created_at >= DATE_SUB(NOW(3), INTERVAL ? DAY)
         ORDER BY bh.created_at DESC, bh.id DESC
         LIMIT ?
       ) latest
       LEFT JOIN users cu ON cu.id = latest.customer_user_id
       ORDER BY latest.created_at DESC, latest.id DESC`,
      [languageCode, partnerId, except, sinceDays, limit],
    );
    return rows.map(toChange);
  }
}

export default MySqlPartnerScheduleRepository;
