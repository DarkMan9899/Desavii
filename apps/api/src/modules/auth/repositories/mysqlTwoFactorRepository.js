/**
 * MySQL repository for an account's active second factor: its encrypted
 * authenticator secret and its recovery codes (migration 0060). A row in
 * `user_two_factor` means two-factor authentication is on.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';

function toDomain(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    secretEncrypted: row.secret_encrypted,
    recoverySalt: row.recovery_salt,
    lastUsedStep: row.last_used_step,
    failedAttempts: row.failed_attempts,
    lockedUntil: row.locked_until,
    enabledAt: row.enabled_at,
  };
}

export class MySqlTwoFactorRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async findByUserId(userId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT * FROM user_two_factor WHERE user_id = ?',
      [userId],
    );
    return toDomain(rows[0]);
  }

  /** Locks the row, so two attempts with the same code are judged in turn. */
  async lockByUserId(userId, connection) {
    const [rows] = await connection.query(
      'SELECT * FROM user_two_factor WHERE user_id = ? FOR UPDATE',
      [userId],
    );
    return toDomain(rows[0]);
  }

  /** @throws ConflictError when the account already has a second factor */
  async create(factor, connection = this.#pool) {
    try {
      await connection.query(
        `INSERT INTO user_two_factor (user_id, secret_encrypted, recovery_salt, last_used_step, enabled_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          factor.userId,
          factor.secretEncrypted,
          factor.recoverySalt,
          factor.lastUsedStep,
          factor.enabledAt,
        ],
      );
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  async delete(userId, connection = this.#pool) {
    await connection.query(
      'DELETE FROM two_factor_recovery_codes WHERE user_id = ?',
      [userId],
    );
    const [result] = await connection.query(
      'DELETE FROM user_two_factor WHERE user_id = ?',
      [userId],
    );
    return result.affectedRows === 1;
  }

  /** An accepted authenticator code clears the failure count. */
  async recordAcceptedStep(userId, step, connection = this.#pool) {
    await connection.query(
      'UPDATE user_two_factor SET last_used_step = ?, failed_attempts = 0, locked_until = NULL WHERE user_id = ?',
      [step, userId],
    );
  }

  async recordFailure(
    userId,
    { failedAttempts, lockedUntil },
    connection = this.#pool,
  ) {
    await connection.query(
      'UPDATE user_two_factor SET failed_attempts = ?, locked_until = ? WHERE user_id = ?',
      [failedAttempts, lockedUntil, userId],
    );
  }

  async clearFailures(userId, connection = this.#pool) {
    await connection.query(
      'UPDATE user_two_factor SET failed_attempts = 0, locked_until = NULL WHERE user_id = ?',
      [userId],
    );
  }

  /** Replaces the whole batch: every earlier code stops working. */
  async replaceRecoveryCodes(
    userId,
    { salt, hashes, createdAt },
    connection = this.#pool,
  ) {
    await connection.query(
      'UPDATE user_two_factor SET recovery_salt = ? WHERE user_id = ?',
      [salt, userId],
    );
    await connection.query(
      'DELETE FROM two_factor_recovery_codes WHERE user_id = ?',
      [userId],
    );
    await connection.query(
      'INSERT INTO two_factor_recovery_codes (user_id, code_hash, created_at) VALUES ?',
      [hashes.map((hash) => [userId, hash, createdAt])],
    );
  }

  /** @returns {Promise<boolean>} whether this call used up an unused code */
  async consumeRecoveryCode(
    userId,
    { codeHash, usedAt },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      'UPDATE two_factor_recovery_codes SET used_at = ? WHERE user_id = ? AND code_hash = ? AND used_at IS NULL',
      [usedAt, userId, codeHash],
    );
    return result.affectedRows === 1;
  }

  async countUnusedRecoveryCodes(userId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT COUNT(*) AS total FROM two_factor_recovery_codes WHERE user_id = ? AND used_at IS NULL',
      [userId],
    );
    return Number(rows[0].total);
  }
}

export default MySqlTwoFactorRepository;
