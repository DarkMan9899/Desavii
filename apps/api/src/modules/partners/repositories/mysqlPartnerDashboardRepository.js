/**
 * MySQL-backed repository of the Partner dashboard — reads composed from
 * existing tables, one method per subject so the Service asks only for what
 * the viewer's company role may see. Every query is scoped to the companies
 * it is given and covers all of their records, never one page of a list.
 * The `summarize…` methods read several companies at once, a row for each.
 *
 * A count that opens a list uses the same condition as that list
 * (`status=PENDING_VENDOR`, …), so the number and the list always agree.
 *
 * Days are business days (`businessDay.js`).
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { toDateString } from '../../../infrastructure/database/dateFormat.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';
import {
  BUSINESS_TODAY,
  businessDayOf,
  fromBusinessDay,
  throughBusinessDay,
} from '../../../infrastructure/database/businessDay.js';

const LIST_LIMIT = 5;

/** The same window the lifecycle reminder and the listing badge use. */
const EXPIRING_SOON_DAYS = 2;

/** Why a listing needs its owner, the most pressing first. */
const ATTENTION_REASONS = Object.freeze([
  'NEEDS_CHANGES',
  'EXPIRED',
  'EXPIRING_SOON',
  'NO_UNITS',
]);

const NO_UNITS_ON_SALE = Object.freeze({ units: 0, unavailable: 0 });

/** Two parameters: the first and the last day. */
const inPeriod = (column) =>
  `(${fromBusinessDay(column)} AND ${throughBusinessDay(column)})`;

/**
 * Three parameters: the reader's language, the company (or an array of
 * them, never empty), a status code.
 */
const BOOKINGS_WITH_DATES = `
  SELECT b.id, b.partner_id, b.booking_reference, b.listing_id, b.requested_at,
         ${listingTitleIn('b.listing_id')} AS listing_title,
         cu.first_name, cu.last_name,
         MIN(bi.date_from) AS date_from, MAX(bi.date_to) AS date_to,
         MIN(bi.start_time) AS start_time
  FROM bookings b
  JOIN booking_statuses bs ON bs.id = b.status_id
  LEFT JOIN booking_items bi ON bi.booking_id = b.id
  LEFT JOIN users cu ON cu.id = b.customer_user_id
  WHERE b.partner_id IN (?) AND bs.code = ? AND b.deleted_at IS NULL
  GROUP BY b.id, cu.first_name, cu.last_name`;

/** One parameter: `EXPIRING_SOON_DAYS`. `NULL` for a listing in order. */
const ATTENTION_REASON = `
  CASE
    WHEN ls.code = 'DRAFT' AND ms.code IN ('NEEDS_CHANGES', 'REJECTED')
      THEN 'NEEDS_CHANGES'
    WHEN l.frozen_at IS NOT NULL
      OR (ls.code = 'PUBLISHED' AND l.expires_at <= UTC_TIMESTAMP(3))
      THEN 'EXPIRED'
    WHEN ls.code = 'PUBLISHED'
      AND l.expires_at <= DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? DAY)
      THEN 'EXPIRING_SOON'
    WHEN ls.code = 'PUBLISHED' AND NOT EXISTS (
      SELECT 1 FROM bookable_units bu
      WHERE bu.listing_id = l.id AND bu.deleted_at IS NULL)
      THEN 'NO_UNITS'
  END`;

function toBookingRow(row) {
  return {
    id: row.id,
    partnerId: row.partner_id,
    bookingReference: row.booking_reference,
    listingId: row.listing_id,
    listingTitle: row.listing_title,
    customerFirstName: row.first_name,
    customerLastName: row.last_name,
    dateFrom: row.date_from && toDateString(row.date_from),
    dateTo: row.date_to && toDateString(row.date_to),
    startTime: row.start_time,
    requestedAt: row.requested_at,
  };
}

function toComparison(row) {
  return {
    current: Number(row.current ?? 0),
    previous: Number(row.previous ?? 0),
  };
}

export class MySqlPartnerDashboardRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** Today's business date (`YYYY-MM-DD`), as the database sees it. */
  async readToday() {
    const [[row]] = await this.#pool.query(`SELECT ${BUSINESS_TODAY} AS today`);
    return row.today;
  }

  /**
   * Requests nobody has answered yet, the longest waiting first.
   *
   * @param {number|number[]} partnerIds - at least one company
   */
  async getPendingBookings(partnerIds, { languageCode }) {
    const [rows] = await this.#pool.query(
      `SELECT waiting.*, COUNT(*) OVER () AS total
       FROM (${BOOKINGS_WITH_DATES}) waiting
       ORDER BY waiting.requested_at ASC, waiting.id ASC
       LIMIT ?`,
      [languageCode, partnerIds, 'PENDING_VENDOR', LIST_LIMIT],
    );
    return { total: Number(rows[0]?.total ?? 0), rows: rows.map(toBookingRow) };
  }

  /** Confirmed bookings whose days include `today`, by start time. */
  async getBookingsOn(partnerId, { today, languageCode }) {
    const [rows] = await this.#pool.query(
      `SELECT confirmed.*, COUNT(*) OVER () AS total
       FROM (${BOOKINGS_WITH_DATES}) confirmed
       WHERE confirmed.date_from <= ? AND confirmed.date_to >= ?
       ORDER BY confirmed.date_from = ? DESC, confirmed.start_time ASC, confirmed.id ASC
       LIMIT ?`,
      [languageCode, partnerId, 'CONFIRMED', today, today, today, LIST_LIMIT],
    );
    return { total: Number(rows[0]?.total ?? 0), rows: rows.map(toBookingRow) };
  }

  /** Confirmed bookings that start after `today`, the nearest first. */
  async getUpcomingBookings(partnerId, { today, languageCode }) {
    const [rows] = await this.#pool.query(
      `SELECT confirmed.*, COUNT(*) OVER () AS total
       FROM (${BOOKINGS_WITH_DATES}) confirmed
       WHERE confirmed.date_from > ?
       ORDER BY confirmed.date_from ASC, confirmed.start_time ASC, confirmed.id ASC
       LIMIT ?`,
      [languageCode, partnerId, 'CONFIRMED', today, LIST_LIMIT],
    );
    return { total: Number(rows[0]?.total ?? 0), rows: rows.map(toBookingRow) };
  }

  /**
   * Requests received in the period and what has become of them since, and
   * how many bookings were confirmed or cancelled within it.
   */
  async getBookingActivity(partnerId, { from, to, previousFrom, previousTo }) {
    const days = [from, to, previousFrom, previousTo];
    const [[[received]], [byStatus], [byDay], [changes]] = await Promise.all([
      this.#pool.query(
        `SELECT SUM(${inPeriod('b.created_at')}) AS current,
                SUM(${inPeriod('b.created_at')}) AS previous
         FROM bookings b
         WHERE b.partner_id = ? AND b.deleted_at IS NULL`,
        [...days, partnerId],
      ),
      this.#pool.query(
        `SELECT bs.code AS status, COUNT(*) AS total
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         WHERE b.partner_id = ? AND b.deleted_at IS NULL AND ${inPeriod('b.created_at')}
         GROUP BY bs.code
         ORDER BY total DESC, bs.code`,
        [partnerId, from, to],
      ),
      this.#pool.query(
        `SELECT ${businessDayOf('b.created_at')} AS day, COUNT(*) AS total
         FROM bookings b
         WHERE b.partner_id = ? AND b.deleted_at IS NULL AND ${inPeriod('b.created_at')}
         GROUP BY day`,
        [partnerId, from, to],
      ),
      this.#pool.query(
        `SELECT bs.code AS status,
                COUNT(DISTINCT IF(${inPeriod('bh.created_at')}, b.id, NULL)) AS current,
                COUNT(DISTINCT IF(${inPeriod('bh.created_at')}, b.id, NULL)) AS previous
         FROM bookings b
         JOIN booking_status_history bh ON bh.booking_id = b.id
         JOIN booking_statuses bs ON bs.id = bh.to_status_id
         WHERE b.partner_id = ? AND b.deleted_at IS NULL
           AND bs.code IN ('CONFIRMED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_VENDOR')
         GROUP BY bs.code`,
        [...days, partnerId],
      ),
    ]);
    const changedTo = (...codes) =>
      changes
        .filter((row) => codes.includes(row.status))
        .map(toComparison)
        .reduce(
          (sum, row) => ({
            current: sum.current + row.current,
            previous: sum.previous + row.previous,
          }),
          { current: 0, previous: 0 },
        );
    return {
      received: toComparison(received),
      confirmed: changedTo('CONFIRMED'),
      cancelled: changedTo('CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_VENDOR'),
      byStatus: byStatus.map((row) => ({
        status: row.status,
        total: Number(row.total),
      })),
      byDay: byDay.map((row) => ({ day: row.day, total: Number(row.total) })),
    };
  }

  async getListingStats(partnerId, { languageCode }) {
    const [[byStatus], [attention]] = await Promise.all([
      this.#pool.query(
        `SELECT ls.code AS status, COUNT(*) AS total
         FROM listings l
         JOIN listing_statuses ls ON ls.id = l.status_id
         WHERE l.partner_id = ? AND l.deleted_at IS NULL
         GROUP BY ls.code`,
        [partnerId],
      ),
      this.#pool.query(
        `SELECT flagged.*, COUNT(*) OVER () AS total
         FROM (
           SELECT l.id, ${listingTitleIn('l.id')} AS title,
                  ${ATTENTION_REASON} AS reason
           FROM listings l
           JOIN listing_statuses ls ON ls.id = l.status_id
           JOIN moderation_statuses ms ON ms.id = l.moderation_status_id
           WHERE l.partner_id = ? AND l.deleted_at IS NULL AND ls.code <> 'ARCHIVED'
         ) flagged
         WHERE flagged.reason IS NOT NULL
         ORDER BY FIELD(flagged.reason, ?), flagged.id DESC
         LIMIT ?`,
        [
          languageCode,
          EXPIRING_SOON_DAYS,
          partnerId,
          ATTENTION_REASONS,
          LIST_LIMIT,
        ],
      ),
    ]);
    return {
      byStatus: Object.fromEntries(
        byStatus.map((row) => [row.status, Number(row.total)]),
      ),
      attention: {
        total: Number(attention[0]?.total ?? 0),
        rows: attention.map(({ id, title, reason }) => ({ id, title, reason })),
      },
    };
  }

  /**
   * The units of published listings, and how many of them the calendar has
   * nothing left of on `today`: sold out, blocked or blacked out. A date
   * without a calendar row has the unit's full capacity.
   */
  async getAvailabilityOn(partnerId, today) {
    const byCompany = await this.summarizeAvailability([partnerId], today);
    return byCompany.get(partnerId) ?? NO_UNITS_ON_SALE;
  }

  /**
   * `getAvailabilityOn` for each company that has anything on sale.
   *
   * @param {number[]} partnerIds - not empty
   * @returns {Promise<Map<number, {units: number, unavailable: number}>>}
   */
  async summarizeAvailability(partnerIds, today) {
    const [rows] = await this.#pool.query(
      `SELECT l.partner_id, COUNT(*) AS units,
              SUM(
                COALESCE(ast.code = 'BLOCKED', FALSE)
                OR COALESCE(ac.quantity_available, bu.capacity) <= 0
                OR EXISTS (
                  SELECT 1 FROM blackout_dates bd
                  WHERE bd.listing_id = l.id
                    AND (bd.bookable_unit_id IS NULL OR bd.bookable_unit_id = bu.id)
                    AND bd.date_from <= ? AND bd.date_to >= ?)
              ) AS unavailable
       FROM listings l
       JOIN listing_statuses ls ON ls.id = l.status_id
       JOIN bookable_units bu ON bu.listing_id = l.id AND bu.deleted_at IS NULL
       LEFT JOIN availability_calendar ac
         ON ac.bookable_unit_id = bu.id AND ac.\`date\` = ?
       LEFT JOIN availability_statuses ast ON ast.id = ac.status_id
       WHERE l.partner_id IN (?) AND l.deleted_at IS NULL AND ls.code = 'PUBLISHED'
       GROUP BY l.partner_id`,
      [today, today, today, partnerIds],
    );
    return new Map(
      rows.map((row) => [
        row.partner_id,
        { units: Number(row.units), unavailable: Number(row.unavailable) },
      ]),
    );
  }

  /**
   * How many bookings each company has to answer, has today and has ahead,
   * counted as the lists above count them; and since when its longest
   * waiting request waits.
   *
   * @param {number[]} partnerIds - not empty
   * @returns {Promise<Map<number, {pending: number, today: number,
   *   upcoming: number, oldestRequestAt: Date|null}>>} without the
   *   companies that have none of these
   */
  async summarizeBookings(partnerIds, today) {
    const [rows] = await this.#pool.query(
      `SELECT dated.partner_id,
              SUM(dated.status = 'PENDING_VENDOR') AS pending,
              SUM(dated.status = 'CONFIRMED'
                AND COALESCE(dated.date_from <= ? AND dated.date_to >= ?, FALSE)) AS on_today,
              SUM(dated.status = 'CONFIRMED'
                AND COALESCE(dated.date_from > ?, FALSE)) AS upcoming,
              MIN(IF(dated.status = 'PENDING_VENDOR', dated.requested_at, NULL)) AS oldest_request_at
       FROM (
         SELECT b.id, b.partner_id, b.requested_at, bs.code AS status,
                MIN(bi.date_from) AS date_from, MAX(bi.date_to) AS date_to
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         LEFT JOIN booking_items bi ON bi.booking_id = b.id
         WHERE b.partner_id IN (?) AND b.deleted_at IS NULL
           AND bs.code IN ('PENDING_VENDOR', 'CONFIRMED')
         GROUP BY b.id
       ) dated
       GROUP BY dated.partner_id`,
      [today, today, today, partnerIds],
    );
    return new Map(
      rows.map((row) => [
        row.partner_id,
        {
          pending: Number(row.pending),
          today: Number(row.on_today),
          upcoming: Number(row.upcoming),
          oldestRequestAt: row.oldest_request_at,
        },
      ]),
    );
  }

  /**
   * Each company's listings by status, and how many need somebody.
   *
   * @param {number[]} partnerIds - not empty
   * @returns {Promise<Map<number, {byStatus: Record<string, number>,
   *   attention: number}>>} without the companies that have no listing
   */
  async summarizeListings(partnerIds) {
    const [rows] = await this.#pool.query(
      `SELECT flagged.partner_id, flagged.status, COUNT(*) AS total,
              SUM(flagged.status <> 'ARCHIVED' AND flagged.reason IS NOT NULL) AS attention
       FROM (
         SELECT l.partner_id, ls.code AS status, ${ATTENTION_REASON} AS reason
         FROM listings l
         JOIN listing_statuses ls ON ls.id = l.status_id
         JOIN moderation_statuses ms ON ms.id = l.moderation_status_id
         WHERE l.partner_id IN (?) AND l.deleted_at IS NULL
       ) flagged
       GROUP BY flagged.partner_id, flagged.status`,
      [EXPIRING_SOON_DAYS, partnerIds],
    );
    const byCompany = new Map();
    rows.forEach((row) => {
      const company = byCompany.get(row.partner_id) ?? {
        byStatus: {},
        attention: 0,
      };
      company.byStatus[row.status] = Number(row.total);
      company.attention += Number(row.attention);
      byCompany.set(row.partner_id, company);
    });
    return byCompany;
  }
}

export default MySqlPartnerDashboardRepository;
