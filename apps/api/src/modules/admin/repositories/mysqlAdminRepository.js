/**
 * MySQL-backed Admin dashboard repository — reads composed from existing
 * tables, one method per subject so the Service asks only for what the
 * viewer's role may see.
 *
 * Every count of waiting work uses the same condition as the Admin list it
 * opens (`verificationStatus=PENDING`, `status=PENDING_REVIEW`, …), so the
 * number and the list always agree.
 *
 * Periods are business days (`businessDay.js`), both ends included.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import {
  BUSINESS_TODAY,
  businessDayOf,
  fromBusinessDay,
  throughBusinessDay,
} from '../../../infrastructure/database/businessDay.js';

const RECENT_ACTIVITY_LIMIT = 8;
const SIGN_IN_ACTION = 'user.logged_in';

/** Two parameters: the first and the last day. */
const inPeriod = (column) =>
  `(${fromBusinessDay(column)} AND ${throughBusinessDay(column)})`;

const currentDays = ({ from, to }) => [from, to];
const currentAndPreviousDays = ({ from, to, previousFrom, previousTo }) => [
  from,
  to,
  previousFrom,
  previousTo,
];

function toComparison(row) {
  return {
    current: Number(row.current ?? 0),
    previous: Number(row.previous ?? 0),
  };
}

function toSeries(rows) {
  return rows.map((row) => ({ day: row.day, total: Number(row.total) }));
}

export class MySqlAdminRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** Today's business date (`YYYY-MM-DD`), as the database sees it. */
  async readToday() {
    const [[row]] = await this.#pool.query(`SELECT ${BUSINESS_TODAY} AS today`);
    return row.today;
  }

  async getUserStats(period) {
    const days = currentDays(period);
    const [[[totals]], [byDay]] = await Promise.all([
      this.#pool.query(
        `SELECT COUNT(*) AS total,
                SUM(${inPeriod('u.created_at')}) AS current,
                SUM(${inPeriod('u.created_at')}) AS previous
         FROM users u
         WHERE u.deleted_at IS NULL`,
        currentAndPreviousDays(period),
      ),
      this.#pool.query(
        `SELECT ${businessDayOf('u.created_at')} AS day, COUNT(*) AS total
         FROM users u
         WHERE u.deleted_at IS NULL AND ${inPeriod('u.created_at')}
         GROUP BY day`,
        days,
      ),
    ]);
    return {
      total: Number(totals.total),
      created: toComparison(totals),
      byDay: toSeries(byDay),
    };
  }

  async getPartnerStats(period) {
    const [[row]] = await this.#pool.query(
      `SELECT COUNT(*) AS total,
              SUM(vms.code = 'APPROVED' AND ms.code = 'APPROVED') AS active,
              SUM(vms.code = 'PENDING') AS pending,
              SUM(${inPeriod('p.created_at')}) AS current,
              SUM(${inPeriod('p.created_at')}) AS previous
       FROM partners p
       JOIN moderation_statuses vms ON vms.id = p.verification_status_id
       JOIN moderation_statuses ms ON ms.id = p.moderation_status_id
       WHERE p.deleted_at IS NULL`,
      currentAndPreviousDays(period),
    );
    return {
      total: Number(row.total),
      active: Number(row.active ?? 0),
      pending: Number(row.pending ?? 0),
      created: toComparison(row),
    };
  }

  async getListingStats(period) {
    const [[row]] = await this.#pool.query(
      `SELECT COUNT(*) AS total,
              SUM(ls.code = 'PUBLISHED') AS published,
              SUM(ls.code = 'PENDING_REVIEW') AS pending,
              SUM(${inPeriod('l.created_at')}) AS current,
              SUM(${inPeriod('l.created_at')}) AS previous
       FROM listings l
       JOIN listing_statuses ls ON ls.id = l.status_id
       WHERE l.deleted_at IS NULL`,
      currentAndPreviousDays(period),
    );
    return {
      total: Number(row.total),
      published: Number(row.published ?? 0),
      pending: Number(row.pending ?? 0),
      created: toComparison(row),
    };
  }

  async getBookingStats(period) {
    const days = currentDays(period);
    const [[[totals]], [byDay], [byStatus], [valueRows]] = await Promise.all([
      this.#pool.query(
        `SELECT COUNT(*) AS total,
                SUM(bs.code = 'COMPLETED') AS completed,
                SUM(bs.code = 'PENDING_VENDOR') AS pending,
                SUM(b.refund_status = 'REQUIRES_MANUAL_REVIEW') AS refund_reviews,
                SUM(${inPeriod('b.created_at')}) AS current,
                SUM(${inPeriod('b.created_at')}) AS previous
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         WHERE b.deleted_at IS NULL`,
        currentAndPreviousDays(period),
      ),
      this.#pool.query(
        `SELECT ${businessDayOf('b.created_at')} AS day, COUNT(*) AS total
         FROM bookings b
         WHERE b.deleted_at IS NULL AND ${inPeriod('b.created_at')}
         GROUP BY day`,
        days,
      ),
      this.#pool.query(
        `SELECT bs.code AS status, COUNT(*) AS total
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         WHERE b.deleted_at IS NULL AND ${inPeriod('b.created_at')}
         GROUP BY bs.code
         ORDER BY total DESC, bs.code`,
        days,
      ),
      // Grouped by currency, never summed across currencies.
      this.#pool.query(
        `SELECT c.code AS currency_code, SUM(b.total_amount) AS total
         FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id
         JOIN currencies c ON c.id = b.currency_id
         WHERE b.deleted_at IS NULL
           AND bs.code IN ('CONFIRMED', 'COMPLETED')
           AND ${inPeriod('b.created_at')}
         GROUP BY c.code
         ORDER BY c.code`,
        days,
      ),
    ]);
    return {
      total: Number(totals.total),
      completed: Number(totals.completed ?? 0),
      pending: Number(totals.pending ?? 0),
      refundReviews: Number(totals.refund_reviews ?? 0),
      created: toComparison(totals),
      byDay: toSeries(byDay),
      byStatus: byStatus.map((row) => ({
        status: row.status,
        total: Number(row.total),
      })),
      valueByCurrency: valueRows.map((row) => ({
        currencyCode: row.currency_code,
        total: Number(row.total),
      })),
    };
  }

  async getReviewStats(period) {
    const days = currentAndPreviousDays(period);
    const [[[reviews]], [[reports]]] = await Promise.all([
      this.#pool.query(
        `SELECT COUNT(*) AS total,
                SUM(rs.code = 'PENDING') AS pending,
                SUM(${inPeriod('rv.created_at')}) AS current,
                SUM(${inPeriod('rv.created_at')}) AS previous
         FROM reviews rv
         JOIN moderation_statuses rs ON rs.id = rv.status_id
         WHERE rv.deleted_at IS NULL`,
        days,
      ),
      this.#pool.query(
        `SELECT SUM(${inPeriod('rr.created_at')}) AS current,
                SUM(${inPeriod('rr.created_at')}) AS previous
         FROM review_reports rr
         JOIN reviews rv ON rv.id = rr.review_id
         WHERE rv.deleted_at IS NULL`,
        days,
      ),
    ]);
    return {
      total: Number(reviews.total),
      pending: Number(reviews.pending ?? 0),
      created: toComparison(reviews),
      reports: toComparison(reports),
    };
  }

  async getInquiryStats(period) {
    const [[row]] = await this.#pool.query(
      `SELECT SUM(cis.code = 'NEW') AS pending,
              SUM(${inPeriod('ci.created_at')}) AS current,
              SUM(${inPeriod('ci.created_at')}) AS previous
       FROM contact_inquiries ci
       JOIN contact_inquiry_statuses cis ON cis.id = ci.status_id`,
      currentAndPreviousDays(period),
    );
    return { pending: Number(row.pending ?? 0), created: toComparison(row) };
  }

  /** Requests waiting for an administrator: to be billed, and paid ones to be approved. */
  async getPromotionStats() {
    const [[row]] = await this.#pool.query(
      `SELECT SUM(s.code = 'REQUEST_SUBMITTED') AS requested,
              SUM(s.code = 'PAID_MANUAL') AS paid
       FROM advertisements a
       JOIN advertisement_statuses s ON s.id = a.status_id
       WHERE a.deleted_at IS NULL`,
    );
    return {
      requested: Number(row.requested ?? 0),
      paid: Number(row.paid ?? 0),
    };
  }

  /** What stands in the way of partners' calendars staying in step. */
  async getInventoryStats() {
    const [[row]] = await this.#pool.query(
      `SELECT
         (SELECT COUNT(*) FROM inventory_connections
          WHERE status = 'ERROR' AND deleted_at IS NULL) AS failing,
         (SELECT COUNT(*) FROM inventory_sync_conflicts
          WHERE resolved_at IS NULL) AS conflicts`,
    );
    return {
      failingConnections: Number(row.failing),
      openConflicts: Number(row.conflicts),
    };
  }

  /** The last things people did. Signing in is only in the full history. */
  async getRecentActivity() {
    const [rows] = await this.#pool.query(
      `SELECT al.id, al.action, al.target_type, al.target_id, al.created_at,
              u.first_name, u.last_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       WHERE al.action <> ?
       ORDER BY al.id DESC
       LIMIT ?`,
      [SIGN_IN_ACTION, RECENT_ACTIVITY_LIMIT],
    );
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      createdAt: row.created_at,
      actorName:
        `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || null,
    }));
  }
}

export default MySqlAdminRepository;
