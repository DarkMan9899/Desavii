/**
 * MySQL-backed Manager repository (Sprint F).
 *
 * `manager_companies` (migration 0042) is the sole source of truth for
 * "which companies is this Manager assigned to" — mirrors
 * `partner_employees`' soft-delete-safe shape (see that migration's own
 * header comment). The analytics methods below follow
 * `mysqlAdminRepository.js`'s convention: plain
 * parallel raw-SQL aggregates over existing tables, `partner_id IN (...)`-
 * scoped instead of platform-wide, booking value grouped by currency
 * (never summed across currencies, never labeled "revenue").
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import {
  buildPageMeta,
  idKeyset,
  resolveLimit,
} from '../../../infrastructure/database/pagination.js';
import {
  fromBusinessDay,
  throughBusinessDay,
} from '../../../infrastructure/database/businessDay.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';
import { BLOCKING_STATUS_CODES } from '../../../core/domain/twoFactorPolicy.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';
import { ConflictError } from '../../../errors/AppError.js';

/** The listings with the most bookings that an analysis names. */
const MOST_BOOKED_LIMIT = 20;

const alreadyAssigned = () =>
  new ConflictError(
    'This company is already assigned to this manager.',
    'ALREADY_ASSIGNED',
  );

function toPartnerIdList(partnerIds) {
  return Array.isArray(partnerIds) ? partnerIds : [];
}

export class MySqlManagerRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async isAssigned(managerUserId, partnerId) {
    const [rows] = await this.#pool.query(
      `SELECT id FROM manager_companies
       WHERE manager_user_id = ? AND partner_id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [managerUserId, partnerId],
    );
    return rows.length > 0;
  }

  /**
   * Insert-or-revive: a company previously unassigned (soft-deleted) from
   * this same manager can be reassigned without a hard-delete first, same
   * pattern the "active_*" generated-column trick exists to support.
   *
   * Of two requests at once exactly one assigns the company; the other is
   * refused like any repeated one, so the Manager is told once.
   */
  async assignCompany({ managerUserId, partnerId, assignedBy }) {
    const [existingRows] = await this.#pool.query(
      `SELECT id, deleted_at FROM manager_companies
       WHERE manager_user_id = ? AND partner_id = ?
       ORDER BY id DESC LIMIT 1`,
      [managerUserId, partnerId],
    );

    if (existingRows.length > 0 && existingRows[0].deleted_at === null) {
      throw alreadyAssigned();
    }

    if (existingRows.length > 0) {
      const { id } = existingRows[0];
      const [revived] = await this.#pool.query(
        `UPDATE manager_companies
         SET deleted_at = NULL, deleted_by = NULL,
             assigned_at = CURRENT_TIMESTAMP(3), updated_by = ?
         WHERE id = ? AND deleted_at IS NOT NULL`,
        [assignedBy, id],
      );
      if (revived.affectedRows === 0) throw alreadyAssigned();
      return id;
    }

    try {
      const [result] = await this.#pool.query(
        `INSERT INTO manager_companies
           (manager_user_id, partner_id, assigned_at, created_by, updated_by)
         VALUES (?, ?, CURRENT_TIMESTAMP(3), ?, ?)`,
        [managerUserId, partnerId, assignedBy, assignedBy],
      );
      return result.insertId;
    } catch (err) {
      const error = mapMysqlError(err);
      throw error instanceof ConflictError ? alreadyAssigned() : error;
    }
  }

  async unassignCompany({ managerUserId, partnerId, unassignedBy }) {
    const [result] = await this.#pool.query(
      `UPDATE manager_companies
       SET deleted_at = CURRENT_TIMESTAMP(3), deleted_by = ?, updated_by = ?
       WHERE manager_user_id = ? AND partner_id = ? AND deleted_at IS NULL`,
      [unassignedBy, unassignedBy, managerUserId, partnerId],
    );
    return result.affectedRows > 0;
  }

  async listAssignedPartnerIds(managerUserId) {
    const [rows] = await this.#pool.query(
      `SELECT mc.partner_id FROM manager_companies mc
       JOIN partners p ON p.id = mc.partner_id AND p.deleted_at IS NULL
       WHERE mc.manager_user_id = ? AND mc.deleted_at IS NULL`,
      [managerUserId],
    );
    return rows.map((row) => row.partner_id);
  }

  async listAssignmentsForManager(managerUserId) {
    const [rows] = await this.#pool.query(
      `SELECT mc.id, mc.partner_id, mc.assigned_at,
              p.display_name, p.slug, lm.url AS logo_url,
              ms.code AS verification_status_code,
              mms.code AS moderation_status_code
       FROM manager_companies mc
       JOIN partners p ON p.id = mc.partner_id
       JOIN moderation_statuses ms ON ms.id = p.verification_status_id
       JOIN moderation_statuses mms ON mms.id = p.moderation_status_id
       LEFT JOIN media lm ON lm.id = p.logo_media_id AND lm.deleted_at IS NULL
       WHERE mc.manager_user_id = ? AND mc.deleted_at IS NULL
         AND p.deleted_at IS NULL
       ORDER BY p.display_name ASC`,
      [managerUserId],
    );
    return rows;
  }

  /**
   * Assigned now, still holding the MANAGER role, with an account that is
   * not blocked: the conditions under which the API lets them act for it.
   */
  async findActiveManagersOfCompany(partnerId) {
    const [rows] = await this.#pool.query(
      `SELECT mc.manager_user_id, p.display_name
       FROM manager_companies mc
       JOIN partners p ON p.id = mc.partner_id AND p.deleted_at IS NULL
       JOIN users u ON u.id = mc.manager_user_id AND u.deleted_at IS NULL
       JOIN user_statuses us ON us.id = u.status_id AND us.code NOT IN (?)
       JOIN role_user ru ON ru.user_id = u.id
       JOIN roles r ON r.id = ru.role_id AND r.code = 'MANAGER'
       WHERE mc.partner_id = ? AND mc.deleted_at IS NULL
       ORDER BY mc.manager_user_id`,
      [BLOCKING_STATUS_CODES, partnerId],
    );
    return {
      companyName: rows[0]?.display_name ?? null,
      managerUserIds: rows.map((row) => row.manager_user_id),
    };
  }

  /** Admin roster: every user holding the global MANAGER role, with how many existing companies are assigned to them now. */
  async listManagersAdmin({ sort, cursor = null, limit } = {}) {
    const pageSize = resolveLimit(limit);
    const keyset = idKeyset('u.id', { cursor, sort });
    const [rows] = await this.#pool.query(
      `SELECT u.id AS user_id, u.first_name, u.last_name, u.email,
              u.created_at,
              COUNT(p.id) AS assigned_company_count
       FROM users u
       JOIN role_user ru ON ru.user_id = u.id
       JOIN roles r ON r.id = ru.role_id AND r.code = 'MANAGER'
       LEFT JOIN manager_companies mc
         ON mc.manager_user_id = u.id AND mc.deleted_at IS NULL
       LEFT JOIN partners p ON p.id = mc.partner_id AND p.deleted_at IS NULL
       WHERE u.deleted_at IS NULL
       ${keyset.condition ? `AND ${keyset.condition}` : ''}
       GROUP BY u.id, u.first_name, u.last_name, u.email, u.created_at
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [...keyset.params, pageSize + 1],
    );
    return buildPageMeta(rows, pageSize, (row) => ({ id: row.user_id }));
  }

  async findManagerUserById(managerUserId) {
    const [rows] = await this.#pool.query(
      `SELECT u.id AS user_id, u.first_name, u.last_name, u.email,
              u.created_at
       FROM users u
       JOIN role_user ru ON ru.user_id = u.id
       JOIN roles r ON r.id = ru.role_id AND r.code = 'MANAGER'
       WHERE u.id = ? AND u.deleted_at IS NULL
       LIMIT 1`,
      [managerUserId],
    );
    return rows[0] ?? null;
  }

  /** "Listings you created" — a distinct, explicitly-labeled attribution metric (never conflated with "currently assigned company" totals, spec §19). */
  async countListingsCreatedByManager(managerUserId) {
    const [rows] = await this.#pool.query(
      `SELECT COUNT(*) AS total FROM listings
       WHERE created_by = ? AND deleted_at IS NULL`,
      [managerUserId],
    );
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * The bookings received by these companies, by company, status, listing
   * and currency, narrowed by an optional period/company/listing/status
   * filter (spec §20), always server-side. Days are business days
   * (`businessDay.js`). Amounts are never added up across currencies.
   */
  async getAnalytics(partnerIds, filters = {}, languageCode = null) {
    const ids = toPartnerIdList(partnerIds);
    if (ids.length === 0) {
      return {
        total: 0,
        byCompany: [],
        bookingsByStatus: [],
        byListing: [],
        bookingValueByCurrency: [],
      };
    }
    const { dateFrom, dateTo, companyId, listingId, statusCode } = filters;

    const conditions = ['b.partner_id IN (?)', 'b.deleted_at IS NULL'];
    const params = [ids];
    const narrowBy = (condition, value) => {
      if (value === undefined) return;
      conditions.push(condition);
      params.push(value);
    };
    narrowBy('b.partner_id = ?', companyId);
    narrowBy('b.listing_id = ?', listingId);
    narrowBy(fromBusinessDay('b.created_at'), dateFrom);
    narrowBy(throughBusinessDay('b.created_at'), dateTo);
    narrowBy('bs.code = ?', statusCode);
    const received = `FROM bookings b
         JOIN booking_statuses bs ON bs.id = b.status_id`;
    const whereClause = conditions.join(' AND ');

    const [[byCompany], [bookingsByStatus], [byListing], [valueRows]] =
      await Promise.all([
        this.#pool.query(
          `SELECT b.partner_id, p.display_name, COUNT(*) AS total,
                  SUM(bs.code IN ('CONFIRMED', 'COMPLETED')) AS accepted
           ${received}
           JOIN partners p ON p.id = b.partner_id
           WHERE ${whereClause}
           GROUP BY b.partner_id, p.display_name
           ORDER BY total DESC, p.display_name ASC`,
          params,
        ),
        this.#pool.query(
          `SELECT bs.code AS status_code, COUNT(*) AS total
           ${received}
           WHERE ${whereClause}
           GROUP BY bs.code
           ORDER BY total DESC, bs.code`,
          params,
        ),
        this.#pool.query(
          `SELECT most.*, ${listingTitleIn('most.listing_id')} AS title
           FROM (
             SELECT b.listing_id, b.partner_id, COUNT(*) AS booking_count
             ${received}
             WHERE ${whereClause}
             GROUP BY b.listing_id, b.partner_id
             ORDER BY booking_count DESC, b.listing_id ASC
             LIMIT ?
           ) most
           ORDER BY most.booking_count DESC, most.listing_id ASC`,
          [languageCode, ...params, MOST_BOOKED_LIMIT],
        ),
        this.#pool.query(
          `SELECT c.code AS currency_code,
                  SUM(b.total_amount) AS total,
                  AVG(b.total_amount) AS average,
                  COUNT(*) AS sample_size
           ${received}
           JOIN currencies c ON c.id = b.currency_id
           WHERE ${whereClause} AND bs.code IN ('CONFIRMED', 'COMPLETED')
           GROUP BY c.code
           ORDER BY c.code`,
          params,
        ),
      ]);

    return {
      total: byCompany.reduce((sum, row) => sum + Number(row.total), 0),
      byCompany: byCompany.map((row) => ({
        partnerId: row.partner_id,
        displayName: row.display_name,
        total: Number(row.total),
        accepted: Number(row.accepted),
      })),
      bookingsByStatus: bookingsByStatus.map((row) => ({
        statusCode: row.status_code,
        total: Number(row.total),
      })),
      byListing: byListing.map((row) => ({
        listingId: row.listing_id,
        partnerId: row.partner_id,
        title: row.title,
        bookingCount: Number(row.booking_count),
      })),
      bookingValueByCurrency: valueRows.map((row) => ({
        currencyCode: row.currency_code,
        total: Number(row.total),
        average: Number(row.average),
        sampleSize: Number(row.sample_size),
      })),
    };
  }
}

export default MySqlManagerRepository;
