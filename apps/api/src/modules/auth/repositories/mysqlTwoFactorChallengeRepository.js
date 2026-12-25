/**
 * MySQL repository for `two_factor_challenges` (migration 0060) — the
 * short-lived, single-use steps between a correct password and a session.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

function toDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    purpose: row.purpose,
    sessionId: row.session_id,
    secretEncrypted: row.secret_encrypted,
    attempts: row.attempts,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
  };
}

export class MySqlTwoFactorChallengeRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async create(challenge, connection = this.#pool) {
    await connection.query(
      `INSERT INTO two_factor_challenges
        (token_hash, user_id, purpose, session_id, secret_encrypted, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        challenge.tokenHash,
        challenge.userId,
        challenge.purpose,
        challenge.sessionId ?? null,
        challenge.secretEncrypted ?? null,
        challenge.expiresAt,
        challenge.createdAt,
      ],
    );
  }

  async lockByTokenHash(tokenHash, connection) {
    const [rows] = await connection.query(
      'SELECT * FROM two_factor_challenges WHERE token_hash = ? FOR UPDATE',
      [tokenHash],
    );
    return toDomain(rows[0]);
  }

  async setSecret(id, secretEncrypted, connection = this.#pool) {
    await connection.query(
      'UPDATE two_factor_challenges SET secret_encrypted = ? WHERE id = ?',
      [secretEncrypted, id],
    );
  }

  async recordAttempt(id, connection = this.#pool) {
    await connection.query(
      'UPDATE two_factor_challenges SET attempts = attempts + 1 WHERE id = ?',
      [id],
    );
  }

  /** The pending secret is dropped with the step that needed it. */
  async consume(id, consumedAt, connection = this.#pool) {
    await connection.query(
      'UPDATE two_factor_challenges SET consumed_at = ?, secret_encrypted = NULL WHERE id = ?',
      [consumedAt, id],
    );
  }

  /** Removes the account's finished steps, so the table never grows with use. */
  async deleteFinishedForUser(userId, now, connection = this.#pool) {
    await connection.query(
      'DELETE FROM two_factor_challenges WHERE user_id = ? AND (consumed_at IS NOT NULL OR expires_at <= ?)',
      [userId, now],
    );
  }

  /** Cancels every open step of the account, or only those with one of `purposes`. */
  async deleteAllForUser(
    userId,
    { purposes = null } = {},
    connection = this.#pool,
  ) {
    if (purposes) {
      await connection.query(
        'DELETE FROM two_factor_challenges WHERE user_id = ? AND purpose IN (?)',
        [userId, purposes],
      );
      return;
    }
    await connection.query(
      'DELETE FROM two_factor_challenges WHERE user_id = ?',
      [userId],
    );
  }
}

export default MySqlTwoFactorChallengeRepository;
