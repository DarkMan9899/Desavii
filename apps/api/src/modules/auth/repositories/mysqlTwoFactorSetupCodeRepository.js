/**
 * MySQL repository for `two_factor_setup_codes` (migration 0061): the
 * operator-issued code an account needs for its first authenticator.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

export class MySqlTwoFactorSetupCodeRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** A new code replaces the earlier one, which stops working. */
  async replace(
    { userId, salt, hash, expiresAt, createdAt },
    connection = this.#pool,
  ) {
    await connection.query(
      `INSERT INTO two_factor_setup_codes (user_id, code_salt, code_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE
         code_salt = new.code_salt, code_hash = new.code_hash,
         expires_at = new.expires_at, created_at = new.created_at`,
      [userId, salt, hash, expiresAt, createdAt],
    );
  }

  async findByUserId(userId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT code_salt, code_hash, expires_at FROM two_factor_setup_codes WHERE user_id = ?',
      [userId],
    );
    const [row] = rows;
    if (!row) return null;
    return {
      salt: row.code_salt,
      hash: row.code_hash,
      expiresAt: row.expires_at,
    };
  }

  /** @returns {Promise<boolean>} whether there was a code to remove */
  async delete(userId, connection = this.#pool) {
    const [result] = await connection.query(
      'DELETE FROM two_factor_setup_codes WHERE user_id = ?',
      [userId],
    );
    return result.affectedRows === 1;
  }
}

export default MySqlTwoFactorSetupCodeRepository;
