/**
 * MySQL repository for `email_outbox` (migration 0062). Every change of a
 * row's state is one conditional UPDATE, so that of several API instances
 * only one sends an email.
 */

import { EMAIL_STATUS } from '../../../core/domain/emailKind.js';
import { deleteBatch } from '../../../infrastructure/database/deleteBatch.js';
import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

const DELETED_PER_BATCH = 500;

function toDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    kind: row.kind,
    userId: row.user_id,
    notificationId: row.notification_id,
    recipientEmail: row.recipient_email,
    locale: row.locale,
    payload:
      typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at,
    expiresAt: row.expires_at,
    lastError: row.last_error,
    providerMessageId: row.provider_message_id,
  };
}

export class MySqlEmailOutboxRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** @returns {Promise<number|null>} `null` when this notification has its email already */
  async create(email) {
    const [result] = await this.#pool.query(
      `INSERT INTO email_outbox
        (idempotency_key, kind, user_id, notification_id, recipient_email,
         locale, payload, next_attempt_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id = id`,
      [
        email.idempotencyKey,
        email.kind,
        email.userId,
        email.notificationId,
        email.recipientEmail,
        email.locale,
        email.payload && JSON.stringify(email.payload),
        email.createdAt,
        email.expiresAt,
        email.createdAt,
      ],
    );
    return result.affectedRows === 1 ? result.insertId : null;
  }

  async findById(id) {
    const [rows] = await this.#pool.query(
      'SELECT * FROM email_outbox WHERE id = ?',
      [id],
    );
    return toDomain(rows[0]);
  }

  /**
   * Reserves a due email for this process until `leaseUntil`. If the process
   * dies in between, the email becomes due again by itself.
   */
  async claim(id, { now, leaseUntil }) {
    const [result] = await this.#pool.query(
      `UPDATE email_outbox SET attempts = attempts + 1, next_attempt_at = ?
        WHERE id = ? AND status = ? AND next_attempt_at <= ? AND expires_at > ?`,
      [leaseUntil, id, EMAIL_STATUS.PENDING, now, now],
    );
    return result.affectedRows === 1 ? this.findById(id) : null;
  }

  async finish(id, { status, finishedAt, error = null, messageId = null }) {
    await this.#pool.query(
      `UPDATE email_outbox
          SET status = ?, finished_at = ?, last_error = ?, provider_message_id = ?
        WHERE id = ? AND status = ?`,
      [status, finishedAt, error, messageId, id, EMAIL_STATUS.PENDING],
    );
  }

  async postpone(id, { nextAttemptAt, error }) {
    await this.#pool.query(
      `UPDATE email_outbox SET next_attempt_at = ?, last_error = ?
        WHERE id = ? AND status = ?`,
      [nextAttemptAt, error, id, EMAIL_STATUS.PENDING],
    );
  }

  /** A newer email of this kind replaces the ones still waiting. */
  async replaceWaiting({ kind, userId, now }) {
    await this.#pool.query(
      `UPDATE email_outbox SET status = ?, finished_at = ?
        WHERE kind = ? AND user_id = ? AND status = ?`,
      [EMAIL_STATUS.OBSOLETE, now, kind, userId, EMAIL_STATUS.PENDING],
    );
  }

  async findDueIds(now, limit) {
    const [rows] = await this.#pool.query(
      `SELECT id FROM email_outbox
        WHERE status = ? AND next_attempt_at <= ? AND expires_at > ?
        ORDER BY next_attempt_at, id LIMIT ?`,
      [EMAIL_STATUS.PENDING, now, now, limit],
    );
    return rows.map((row) => row.id);
  }

  /** @returns {Promise<number>} how many emails ran out of time */
  async expireOverdue(now) {
    const [result] = await this.#pool.query(
      `UPDATE email_outbox SET status = ?, finished_at = ?
        WHERE status = ? AND expires_at <= ? AND next_attempt_at <= ?`,
      [EMAIL_STATUS.EXPIRED, now, EMAIL_STATUS.PENDING, now, now],
    );
    return result.affectedRows;
  }

  async deleteFinishedBefore(date) {
    return deleteBatch(this.#pool, {
      table: 'email_outbox',
      where: 'finished_at <= ?',
      params: [date],
      limit: DELETED_PER_BATCH,
    });
  }
}

export default MySqlEmailOutboxRepository;
