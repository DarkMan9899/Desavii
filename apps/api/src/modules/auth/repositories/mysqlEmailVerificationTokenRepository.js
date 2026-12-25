/**
 * MySQL repository for `email_verification_tokens` (migration 0061): the
 * one live verification link an existing, unverified account asked for.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

export class MySqlEmailVerificationTokenRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async replace({ userId, tokenHash, expiresAt, createdAt }) {
    await this.#pool.query(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE
         token_hash = new.token_hash, expires_at = new.expires_at, created_at = new.created_at`,
      [userId, tokenHash, expiresAt, createdAt],
    );
  }

  /** @returns {Promise<boolean>} whether this account's live link was used up by this call */
  async consume({ userId, tokenHash, now }, connection = this.#pool) {
    const [result] = await connection.query(
      'DELETE FROM email_verification_tokens WHERE user_id = ? AND token_hash = ? AND expires_at > ?',
      [userId, tokenHash, now],
    );
    return result.affectedRows === 1;
  }
}

export default MySqlEmailVerificationTokenRepository;
