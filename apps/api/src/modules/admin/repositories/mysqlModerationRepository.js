/**
 * MySQL-backed moderation reads: how much waits for a decision, and the
 * decisions already made (`audit_logs`, the one record of them).
 *
 * Every waiting count uses the condition of the list it opens
 * (`status=PENDING_REVIEW`, `verificationStatus=PENDING`, …), so the number
 * and the list always agree.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import {
  BUSINESS_TODAY,
  fromBusinessDay,
  throughBusinessDay,
} from '../../../infrastructure/database/businessDay.js';
import { listingTitleIn } from '../../../infrastructure/database/listingTitle.js';
import {
  buildPageMeta,
  idKeyset,
} from '../../../infrastructure/database/pagination.js';

// Which status a decision set. A listing's record also names the listing
// status that followed from it, so the moderation status is read first.
const DECISION = `COALESCE(
  al.after_snapshot->>'$.moderationStatusCode',
  al.after_snapshot->>'$.verificationStatusCode',
  al.after_snapshot->>'$.statusCode')`;

function readStatus(snapshot) {
  return (
    snapshot?.moderationStatusCode ??
    snapshot?.verificationStatusCode ??
    snapshot?.statusCode ??
    null
  );
}

function toDecisionDomain(row) {
  return {
    id: row.id,
    action: row.action,
    targetId: row.target_id,
    decision: readStatus(row.after_snapshot),
    previous: readStatus(row.before_snapshot),
    notes: row.after_snapshot?.notes ?? row.after_snapshot?.reviewNote ?? null,
    closedReports: row.after_snapshot?.closedReports ?? 0,
    listingTitle: row.listing_title,
    companyName: row.company_name,
    actorName:
      [row.first_name, row.last_name].filter(Boolean).join(' ') || null,
    createdAt: row.created_at,
  };
}

/** The conditions shared by the list and the totals. */
function toConditions({
  actions,
  targetType,
  targetId,
  decision,
  actorId,
  dateFrom,
  dateTo,
}) {
  const conditions = ['al.action IN (?)'];
  const params = [actions];
  const add = (condition, value) => {
    if (value === undefined) return;
    conditions.push(condition);
    params.push(value);
  };
  // The index over one record's history starts with its type.
  add('al.target_type = ?', targetType);
  add('al.target_id = ?', targetId);
  add(`${DECISION} = ?`, decision);
  add('al.actor_id = ?', actorId);
  add(fromBusinessDay('al.created_at'), dateFrom);
  add(throughBusinessDay('al.created_at'), dateTo);
  return { conditions, params };
}

export class MySqlModerationRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** Today's business date (`YYYY-MM-DD`), as the database sees it. */
  async readToday() {
    const [[row]] = await this.#pool.query(`SELECT ${BUSINESS_TODAY} AS today`);
    return row.today;
  }

  async countWaitingListings() {
    return this.#count(
      `SELECT COUNT(*) AS total FROM listings l
       JOIN listing_statuses ls ON ls.id = l.status_id
       WHERE ls.code = 'PENDING_REVIEW' AND l.deleted_at IS NULL`,
    );
  }

  async countWaitingCompanies() {
    return this.#count(
      `SELECT COUNT(*) AS total FROM partners p
       JOIN moderation_statuses vms ON vms.id = p.verification_status_id
       WHERE vms.code = 'PENDING' AND p.deleted_at IS NULL`,
    );
  }

  async countWaitingReviews() {
    return this.#count(
      `SELECT COUNT(*) AS total FROM reviews rv
       JOIN moderation_statuses rs ON rs.id = rv.status_id
       WHERE rs.code = 'PENDING' AND rv.deleted_at IS NULL`,
    );
  }

  /** Reviews with a report nobody has answered, not the reports themselves. */
  async countReportedReviews() {
    return this.#count(
      `SELECT COUNT(DISTINCT rr.review_id) AS total FROM review_reports rr
       JOIN reviews rv ON rv.id = rr.review_id
       WHERE rr.resolved_at IS NULL AND rv.deleted_at IS NULL`,
    );
  }

  async #count(sql) {
    const [[row]] = await this.#pool.query(sql);
    return Number(row.total);
  }

  /**
   * @param {object} filters
   * @param {string[]} filters.actions - the audit actions to read; never empty
   */
  async listDecisions({
    languageCode = null,
    cursor = null,
    limit = 20,
    ...filters
  }) {
    const { conditions, params } = toConditions(filters);
    const keyset = idKeyset('al.id', { cursor });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }
    const [rows] = await this.#pool.query(
      `SELECT al.id, al.action, al.target_id, al.before_snapshot,
              al.after_snapshot, al.created_at, u.first_name, u.last_name,
              ${listingTitleIn('l.id')} AS listing_title,
              p.display_name AS company_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       LEFT JOIN reviews rv
         ON al.target_type = 'review' AND rv.id = al.target_id
       LEFT JOIN listings l
         ON l.id = IF(al.target_type = 'listing', al.target_id, rv.listing_id)
       LEFT JOIN partners p
         ON p.id = IF(al.target_type = 'partner', al.target_id, l.partner_id)
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [languageCode, ...params, limit + 1],
    );
    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return { rows: pageRows.map(toDecisionDomain), meta };
  }

  /** How many decisions of each kind, and how many of them `userId` made. */
  async countDecisions({ userId, ...filters }) {
    const { conditions, params } = toConditions(filters);
    const [rows] = await this.#pool.query(
      `SELECT al.action, ${DECISION} AS decision, COUNT(*) AS total,
              SUM(al.actor_id <=> ?) AS own
       FROM audit_logs al
       WHERE ${conditions.join(' AND ')}
       GROUP BY al.action, decision`,
      [userId, ...params],
    );
    return rows.map((row) => ({
      action: row.action,
      decision: row.decision,
      total: Number(row.total),
      own: Number(row.own),
    }));
  }
}

export default MySqlModerationRepository;
