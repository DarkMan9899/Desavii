/**
 * MySQL repository for `user_sessions` (migration 0060).
 *
 * Every date is passed in from the application and compared there or
 * against another application-written date, never against the database
 * clock, so all values share one time zone.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';

const USER_AGENT_MAX_LENGTH = 512;
const DEVICE_LABEL_MAX_LENGTH = 255;

const SELECT_COLUMNS = `
  id, user_id, device_label, user_agent, two_factor_verified_at, last_used_at, expires_at, revoked_at, created_at
`;

function toDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    deviceLabel: row.device_label,
    userAgent: row.user_agent,
    twoFactorVerifiedAt: row.two_factor_verified_at,
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

export class MySqlUserSessionRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async create(session, connection = this.#pool) {
    try {
      await connection.query(
        `INSERT INTO user_sessions
          (id, user_id, device_label, user_agent, two_factor_verified_at, last_used_at, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          session.id,
          session.userId,
          session.deviceLabel?.slice(0, DEVICE_LABEL_MAX_LENGTH) ?? null,
          session.userAgent?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
          session.twoFactorVerifiedAt ?? null,
          session.createdAt,
          session.expiresAt,
          session.createdAt,
        ],
      );
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  async findById(id, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${SELECT_COLUMNS} FROM user_sessions WHERE id = ? LIMIT 1`,
      [id],
    );
    return toDomain(rows[0]);
  }

  /**
   * Everything one authenticated request needs to know about its caller, in
   * a single primary-key lookup: is the session live, may the account be
   * used, is its address verified, which global roles does it hold now, and
   * is a second factor on.
   */
  async findAccess(sessionId, userId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT s.two_factor_verified_at, s.created_at, s.expires_at, s.revoked_at, us.code AS status_code, u.is_email_verified,
              EXISTS (SELECT 1 FROM user_two_factor tf WHERE tf.user_id = u.id) AS is_two_factor_enabled,
              (SELECT GROUP_CONCAT(r.code) FROM role_user ru JOIN roles r ON r.id = ru.role_id
               WHERE ru.user_id = u.id) AS role_codes
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
       JOIN user_statuses us ON us.id = u.status_id
       WHERE s.id = ? AND s.user_id = ?
       LIMIT 1`,
      [sessionId, userId],
    );
    const [row] = rows;
    if (!row) return null;
    return {
      twoFactorVerifiedAt: row.two_factor_verified_at,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      statusCode: row.status_code,
      isEmailVerified: Boolean(row.is_email_verified),
      isTwoFactorEnabled: Boolean(row.is_two_factor_enabled),
      roleCodes: row.role_codes ? row.role_codes.split(',') : [],
    };
  }

  async listLiveForUser(userId, now, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${SELECT_COLUMNS} FROM user_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY last_used_at DESC`,
      [userId, now],
    );
    return rows.map(toDomain);
  }

  async touch(id, { lastUsedAt, expiresAt }, connection = this.#pool) {
    await connection.query(
      'UPDATE user_sessions SET last_used_at = ?, expires_at = ? WHERE id = ? AND revoked_at IS NULL',
      [lastUsedAt, expiresAt, id],
    );
  }

  async markTwoFactorVerified(id, verifiedAt, connection = this.#pool) {
    await connection.query(
      'UPDATE user_sessions SET two_factor_verified_at = ? WHERE id = ?',
      [verifiedAt, id],
    );
  }

  /** @returns {Promise<boolean>} whether this call ended a live session */
  async revoke(id, { revokedAt, reason }, connection = this.#pool) {
    const [result] = await connection.query(
      'UPDATE user_sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL',
      [revokedAt, reason, id],
    );
    return result.affectedRows === 1;
  }

  /** Ends the account's live sessions, optionally keeping one. @returns {Promise<string[]>} their ids */
  async revokeAllForUser(
    userId,
    { revokedAt, reason, exceptSessionId = null },
    connection = this.#pool,
  ) {
    const [rows] = await connection.query(
      'SELECT id FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL AND id <> ?',
      [userId, exceptSessionId ?? ''],
    );
    const ids = rows.map((row) => row.id);
    if (ids.length > 0) {
      await connection.query(
        'UPDATE user_sessions SET revoked_at = ?, revoked_reason = ? WHERE id IN (?) AND revoked_at IS NULL',
        [revokedAt, reason, ids],
      );
    }
    return ids;
  }
}

export default MySqlUserSessionRepository;
