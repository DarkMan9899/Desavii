/**
 * MySQL-backed Review repository — Phase 12 (Product Polish: minimal
 * Reviews module). Owns `reviews` (migration 0009, unused until now).
 *
 * Reviews are auto-approved on submission (`status_id = 'APPROVED'`) —
 * this phase does not add an admin moderation UI for reviews (the
 * `review.moderate` permission already exists in the seed catalog for a
 * future phase to use), so gating a customer-written review behind an
 * unreachable PENDING queue would make it invisible forever. `vendor
 * response`/moderation columns stay available on the table for that
 * future phase.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';
import { scopePubliclyVisibleListing } from '../../listings/repositories/listingVisibilitySql.js';
import {
  decodeCursor,
  idKeyset,
  buildPageMeta,
} from '../../../infrastructure/database/pagination.js';

function toReviewDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    customerUserId: row.customer_user_id,
    bookingId: row.booking_id,
    listingId: row.listing_id,
    rating: row.rating,
    title: row.title,
    content: row.content,
    statusCode: row.status_code,
    vendorResponse: row.vendor_response,
    vendorRespondedAt: row.vendor_responded_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    customerDisplayName: row.customer_display_name ?? undefined,
  };
}

/**
 * P1.5 (Master Roadmap) — the admin moderation queue/detail shape:
 * additive over `toReviewDomain`, including the listing title (so a
 * moderator doesn't have to open a second tab), moderation audit fields,
 * and a `reportCount` correlated-subquery column (see
 * `ADMIN_SELECT_COLUMNS` below) so a moderator can prioritize a
 * heavily-reported review without opening each one.
 */
function toReviewAdminDomain(row) {
  return {
    ...toReviewDomain(row),
    listingTitle: row.listing_title ?? null,
    partnerId: row.partner_id,
    partnerName: row.partner_name,
    moderationNotes: row.moderation_notes,
    moderatedAt: row.moderated_at,
    moderatedBy: row.moderated_by,
    moderatedByName: row.moderated_by_name,
    reportCount: Number(row.report_count ?? 0),
    openReportCount: Number(row.open_report_count ?? 0),
  };
}

function toReviewReportDomain(row) {
  return {
    id: row.id,
    reviewId: row.review_id,
    reporterUserId: row.reporter_user_id,
    reasonCode: row.reason_code,
    reasonName: row.reason_name,
    details: row.details,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

/**
 * Listing Detail redesign — how a reviewer is named on a public page: the
 * first name and the last name's initial ("Anna K."), never the full name
 * (the admin views keep it). No parameters: only stored columns.
 */
const PUBLIC_REVIEWER_NAME_SQL = `TRIM(CONCAT(u.first_name,
  CASE WHEN u.last_name IS NULL OR u.last_name = '' THEN ''
       ELSE CONCAT(' ', LEFT(u.last_name, 1), '.') END))`;

const REVIEW_SELECT = `
  rv.id, rv.customer_user_id, rv.booking_id, rv.listing_id, rv.rating,
  rv.title, rv.content, rs.code AS status_code,
  rv.vendor_response, rv.vendor_responded_at,
  rv.created_at, rv.updated_at
`;

/** One parameter: the reader's language code, or `null` (`listingTitleIn`). */
const ADMIN_SELECT_COLUMNS = `
  ${REVIEW_SELECT}, rv.moderation_notes, rv.moderated_at, rv.moderated_by,
  ${listingTitleIn('rv.listing_id')} AS listing_title,
  l.partner_id, p.display_name AS partner_name,
  CONCAT(u.first_name, ' ', u.last_name) AS customer_display_name,
  CONCAT(moderator.first_name, ' ', moderator.last_name) AS moderated_by_name,
  (SELECT COUNT(*) FROM review_reports rr WHERE rr.review_id = rv.id) AS report_count,
  (SELECT COUNT(*) FROM review_reports rr
   WHERE rr.review_id = rv.id AND rr.resolved_at IS NULL) AS open_report_count
`;

const ADMIN_FROM_JOINED = `
  FROM reviews rv
  JOIN moderation_statuses rs ON rs.id = rv.status_id
  JOIN users u ON u.id = rv.customer_user_id
  JOIN listings l ON l.id = rv.listing_id
  JOIN partners p ON p.id = l.partner_id
  LEFT JOIN users moderator ON moderator.id = rv.moderated_by
`;

/**
 * A company's reviews as travelers see them: published ones, of listings
 * that still exist. One parameter: the company.
 */
const COMPANY_REVIEWS_FROM = `
  FROM reviews rv
  JOIN moderation_statuses rs ON rs.id = rv.status_id
  JOIN listings l ON l.id = rv.listing_id
  JOIN listing_statuses ls ON ls.id = l.status_id
  JOIN users u ON u.id = rv.customer_user_id
  WHERE l.partner_id = ? AND l.deleted_at IS NULL
    AND rs.code = 'APPROVED' AND rv.deleted_at IS NULL`;

const REPLY_STATUS_CONDITIONS = Object.freeze({
  awaiting: 'rv.vendor_response IS NULL',
  replied: 'rv.vendor_response IS NOT NULL',
});

export class MySqlReviewRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async findByBookingId(bookingId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${REVIEW_SELECT}
       FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       WHERE rv.booking_id = ? AND rv.deleted_at IS NULL
       LIMIT 1`,
      [bookingId],
    );
    return toReviewDomain(rows[0]);
  }

  async findById(id, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${REVIEW_SELECT}
       FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       WHERE rv.id = ? AND rv.deleted_at IS NULL
       LIMIT 1`,
      [id],
    );
    return toReviewDomain(rows[0]);
  }

  async create(
    { customerUserId, bookingId, listingId, rating, title, content },
    connection = this.#pool,
  ) {
    try {
      const [result] = await connection.query(
        `INSERT INTO reviews
           (customer_user_id, booking_id, listing_id, rating, title, content,
            status_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?,
           (SELECT id FROM moderation_statuses WHERE code = 'APPROVED'), ?)`,
        [
          customerUserId,
          bookingId,
          listingId,
          rating,
          title ?? null,
          content ?? null,
          customerUserId,
        ],
      );
      return this.findById(result.insertId, connection);
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  /** Public, cursor-paginated: only ever APPROVED, non-deleted reviews, newest first. */
  /** A customer's own reviews, newest first, each with what it is about. */
  async listByCustomerId(customerUserId, { cursor, limit, languageCode }) {
    const conditions = ['r.customer_user_id = ?', 'r.deleted_at IS NULL'];
    const keyset = idKeyset('r.id', { cursor });
    if (keyset.condition) conditions.push(keyset.condition);

    const [rows] = await this.#pool.query(
      `SELECT r.id, r.customer_user_id, r.booking_id, r.listing_id, r.rating,
              r.title, r.content, ms.code AS status_code, r.vendor_response,
              r.vendor_responded_at, r.created_at, r.updated_at,
              b.booking_reference, l.slug AS listing_slug,
              ${listingTitleIn('r.listing_id')} AS listing_title,
              (l.deleted_at IS NULL AND ${scopePubliclyVisibleListing()}) AS listing_is_public
       FROM reviews r
       JOIN moderation_statuses ms ON ms.id = r.status_id
       JOIN bookings b ON b.id = r.booking_id
       JOIN listings l ON l.id = r.listing_id
       JOIN listing_statuses ls ON ls.id = l.status_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [languageCode, customerUserId, ...keyset.params, limit + 1],
    );
    return buildPageMeta(
      rows.map((row) => ({
        ...toReviewDomain(row),
        bookingReference: row.booking_reference,
        listingTitle: row.listing_title ?? null,
        listingSlug: row.listing_slug,
        listingIsPublic: Boolean(row.listing_is_public),
      })),
      limit,
      (row) => ({ id: row.id }),
    );
  }

  async listByListingId(listingId, { cursor, limit } = {}) {
    const decoded = decodeCursor(cursor);
    const conditions = [
      'rv.listing_id = ?',
      "rs.code = 'APPROVED'",
      'rv.deleted_at IS NULL',
    ];
    const params = [listingId];
    if (
      decoded &&
      decoded.createdAt !== undefined &&
      decoded.id !== undefined
    ) {
      conditions.push('(rv.created_at, rv.id) < (?, ?)');
      params.push(decoded.createdAt, decoded.id);
    }

    const [rows] = await this.#pool.query(
      `SELECT ${REVIEW_SELECT}, ${PUBLIC_REVIEWER_NAME_SQL} AS customer_display_name
       FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       JOIN users u ON u.id = rv.customer_user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY rv.created_at DESC, rv.id DESC
       LIMIT ?`,
      [...params, limit + 1],
    );

    return buildPageMeta(rows.map(toReviewDomain), limit, (row) => ({
      createdAt: row.createdAt,
      id: row.id,
    }));
  }

  /** One company's published reviews, for the people who answer them. */
  async listByPartnerId(
    partnerId,
    {
      listingId,
      rating,
      replyStatus,
      languageCode = null,
      cursor = null,
      sort,
      limit = 20,
    } = {},
  ) {
    const conditions = [];
    const params = [];
    if (listingId !== undefined) {
      conditions.push('rv.listing_id = ?');
      params.push(listingId);
    }
    if (rating !== undefined) {
      conditions.push('rv.rating = ?');
      params.push(rating);
    }
    if (replyStatus !== undefined) {
      conditions.push(REPLY_STATUS_CONDITIONS[replyStatus]);
    }
    const keyset = idKeyset('rv.id', { cursor, sort });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }

    const [rows] = await this.#pool.query(
      `SELECT ${REVIEW_SELECT}, ${PUBLIC_REVIEWER_NAME_SQL} AS customer_display_name,
              ${listingTitleIn('rv.listing_id')} AS listing_title,
              (${scopePubliclyVisibleListing()}) AS can_reply
       ${COMPANY_REVIEWS_FROM}
         ${conditions.map((condition) => `AND ${condition}`).join(' ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [languageCode, partnerId, ...params, limit + 1],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return {
      rows: pageRows.map((row) => ({
        ...toReviewDomain(row),
        listingTitle: row.listing_title ?? null,
        canReply: Boolean(row.can_reply),
      })),
      meta,
    };
  }

  async getSummaryForPartnerId(partnerId) {
    const [[row]] = await this.#pool.query(
      `SELECT COUNT(*) AS review_count, AVG(rv.rating) AS rating_average,
              SUM(rv.vendor_response IS NULL) AS awaiting_reply
       ${COMPANY_REVIEWS_FROM}`,
      [partnerId],
    );
    return {
      reviewCount: Number(row.review_count),
      ratingAverage:
        row.rating_average === null ? null : Number(row.rating_average),
      awaitingReply: Number(row.awaiting_reply ?? 0),
    };
  }

  /** Bulk aggregate lookup — `SearchResultCard`/company-listing grids need one rating per row without an N+1. */
  async getSummariesForListingIds(listingIds) {
    if (listingIds.length === 0) return new Map();
    const placeholders = listingIds.map(() => '?').join(', ');
    const [rows] = await this.#pool.query(
      `SELECT rv.listing_id, AVG(rv.rating) AS rating_average, COUNT(*) AS review_count
       FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       WHERE rv.listing_id IN (${placeholders}) AND rs.code = 'APPROVED' AND rv.deleted_at IS NULL
       GROUP BY rv.listing_id`,
      listingIds,
    );
    return new Map(
      rows.map((row) => [
        row.listing_id,
        {
          ratingAverage: Number(row.rating_average),
          reviewCount: row.review_count,
        },
      ]),
    );
  }

  async getSummaryForListingId(listingId) {
    const summaries = await this.getSummariesForListingIds([listingId]);
    return summaries.get(listingId) ?? { ratingAverage: null, reviewCount: 0 };
  }

  /**
   * P1.5 (Master Roadmap) — the admin moderation queue: every review
   * regardless of status, cursor-paginated newest first. `hasReports`
   * filters to reviews with at least one report, `hasOpenReports` to those
   * with a report nobody has answered with a decision yet.
   */
  async listAdmin({
    moderationStatus,
    hasReports,
    hasOpenReports,
    keyword,
    rating,
    listingId,
    partnerId,
    languageCode = null,
    cursor = null,
    sort,
    limit = 20,
  } = {}) {
    const conditions = ['rv.deleted_at IS NULL'];
    const params = [];

    if (moderationStatus) {
      conditions.push('rs.code = ?');
      params.push(moderationStatus);
    }
    if (hasReports) {
      conditions.push(
        'EXISTS (SELECT 1 FROM review_reports rr WHERE rr.review_id = rv.id)',
      );
    }
    if (hasOpenReports) {
      conditions.push(
        `EXISTS (SELECT 1 FROM review_reports rr
                 WHERE rr.review_id = rv.id AND rr.resolved_at IS NULL)`,
      );
    }
    if (keyword) {
      conditions.push(
        `(rv.title LIKE ? OR rv.content LIKE ? OR p.display_name LIKE ?
          OR EXISTS (SELECT 1 FROM listing_translations search_lt
                     WHERE search_lt.listing_id = rv.listing_id AND search_lt.title LIKE ?))`,
      );
      params.push(...Array(4).fill(`%${keyword}%`));
    }
    if (rating) {
      conditions.push('rv.rating = ?');
      params.push(rating);
    }
    if (listingId) {
      conditions.push('rv.listing_id = ?');
      params.push(listingId);
    }
    if (partnerId) {
      conditions.push('l.partner_id = ?');
      params.push(partnerId);
    }
    const keyset = idKeyset('rv.id', { cursor, sort });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }

    const [rows] = await this.#pool.query(
      `SELECT ${ADMIN_SELECT_COLUMNS} ${ADMIN_FROM_JOINED}
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [languageCode, ...params, limit + 1],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return { rows: pageRows.map(toReviewAdminDomain), meta };
  }

  /** P1.5 — admin detail, bypassing the APPROVED-only visibility rule `findById` enforces. */
  async findByIdAdmin(id, { languageCode = null } = {}) {
    const [rows] = await this.#pool.query(
      `SELECT ${ADMIN_SELECT_COLUMNS} ${ADMIN_FROM_JOINED}
       WHERE rv.id = ? AND rv.deleted_at IS NULL
       LIMIT 1`,
      [languageCode, id],
    );
    return rows[0] ? toReviewAdminDomain(rows[0]) : null;
  }

  /** The review as it is now, held until the transaction ends. */
  async lockById(id, connection) {
    const [rows] = await connection.query(
      `SELECT ${REVIEW_SELECT}
       FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       WHERE rv.id = ? AND rv.deleted_at IS NULL
       FOR UPDATE OF rv`,
      [id],
    );
    return toReviewDomain(rows[0]);
  }

  /**
   * @param {number} id
   * @param {string} statusCode PENDING|APPROVED|REJECTED|FLAGGED
   * @param {string|null} notes
   * @param {number} moderatedBy
   */
  async updateModerationStatus(id, statusCode, notes, moderatedBy, connection) {
    await connection.query(
      `UPDATE reviews
       SET status_id = (SELECT id FROM moderation_statuses WHERE code = ?),
           moderation_notes = ?,
           moderated_by = ?,
           moderated_at = CURRENT_TIMESTAMP(3),
           updated_by = ?
       WHERE id = ?`,
      [statusCode, notes, moderatedBy, moderatedBy, id],
    );
  }

  /**
   * Marks every open report about a review as answered.
   * @returns {Promise<number>} how many were open
   */
  async closeOpenReports(reviewId, resolvedBy, connection) {
    const [result] = await connection.query(
      `UPDATE review_reports
       SET resolved_at = CURRENT_TIMESTAMP(3), resolved_by = ?
       WHERE review_id = ? AND resolved_at IS NULL`,
      [resolvedBy, reviewId],
    );
    return result.affectedRows;
  }

  /**
   * P1.5 (Master Roadmap) — a partner's reply to a review.
   * `responseText === null` clears an existing reply (delete), matching
   * `vendor_responded_at`'s own nullability. `updatedBy` reuses the
   * table's existing generic audit column — no dedicated
   * `vendor_responded_by` column exists, and none is needed.
   */
  async setVendorResponse(id, responseText, updatedBy) {
    await this.#pool.query(
      `UPDATE reviews
       SET vendor_response = ?,
           vendor_responded_at = ?,
           updated_by = ?
       WHERE id = ?`,
      [responseText, responseText === null ? null : new Date(), updatedBy, id],
    );
    return this.findById(id);
  }

  /** Every report filed against one review, oldest first — the admin detail page's own list. */
  async listReportsForReview(reviewId) {
    const [rows] = await this.#pool.query(
      `SELECT rr.id, rr.review_id, rr.reporter_user_id, rr.details, rr.created_at,
              rr.resolved_at, rrr.code AS reason_code, rrr.name AS reason_name
       FROM review_reports rr
       JOIN review_report_reasons rrr ON rrr.id = rr.reason_id
       WHERE rr.review_id = ?
       ORDER BY rr.id ASC`,
      [reviewId],
    );
    return rows.map(toReviewReportDomain);
  }

  /**
   * The table's `uq_review_reports_review_reporter` constraint is the
   * final guarantee against a duplicate report from the same customer —
   * `reviewService.js#reportReview` maps that into a friendly 409, same
   * "let the constraint be the truth, map the error" idiom used
   * throughout this codebase (e.g. `submitReview`'s own booking check).
   */
  async createReport(
    { reviewId, reporterUserId, reasonId, details },
    connection = this.#pool,
  ) {
    try {
      const [result] = await connection.query(
        `INSERT INTO review_reports (review_id, reporter_user_id, reason_id, details)
         VALUES (?, ?, ?, ?)`,
        [reviewId, reporterUserId, reasonId, details ?? null],
      );
      const [rows] = await connection.query(
        `SELECT rr.id, rr.review_id, rr.reporter_user_id, rr.details, rr.created_at,
                rr.resolved_at, rrr.code AS reason_code, rrr.name AS reason_name
         FROM review_reports rr
         JOIN review_report_reasons rrr ON rrr.id = rr.reason_id
         WHERE rr.id = ?
         LIMIT 1`,
        [result.insertId],
      );
      return toReviewReportDomain(rows[0]);
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  /** @returns {Promise<number|null>} */
  async findReasonIdByCode(code, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM review_report_reasons WHERE code = ? LIMIT 1',
      [code],
    );
    return rows[0]?.id ?? null;
  }
}

export default MySqlReviewRepository;
