/**
 * MySQL repository for `pending_registrations` (migration 0061) —
 * registrations whose email address is not confirmed yet. Dates are written
 * and compared by the application, as in every table of this module.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

function toDomain(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    normalizedEmail: row.normalized_email,
    passwordHash: row.password_hash,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    attempts: row.attempts,
    expiresAt: row.expires_at,
  };
}

export class MySqlPendingRegistrationRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  async create(registration) {
    await this.#pool.query(
      `INSERT INTO pending_registrations
        (email, normalized_email, password_hash, first_name, last_name, phone,
         token_hash, resend_token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        registration.email,
        registration.normalizedEmail,
        registration.passwordHash,
        registration.firstName,
        registration.lastName,
        registration.phone,
        registration.tokenHash,
        registration.resendTokenHash,
        registration.expiresAt,
        registration.createdAt,
      ],
    );
  }

  async findByResendTokenHash(resendTokenHash) {
    const [rows] = await this.#pool.query(
      'SELECT * FROM pending_registrations WHERE resend_token_hash = ?',
      [resendTokenHash],
    );
    return toDomain(rows[0]);
  }

  async lockByTokenHash(tokenHash, connection) {
    const [rows] = await connection.query(
      'SELECT * FROM pending_registrations WHERE token_hash = ? FOR UPDATE',
      [tokenHash],
    );
    return toDomain(rows[0]);
  }

  /** A new link replaces the earlier one, which stops working. */
  async replaceToken(id, tokenHash) {
    await this.#pool.query(
      'UPDATE pending_registrations SET token_hash = ? WHERE id = ?',
      [tokenHash, id],
    );
  }

  async recordAttempt(id, connection) {
    await connection.query(
      'UPDATE pending_registrations SET attempts = attempts + 1 WHERE id = ?',
      [id],
    );
  }

  async delete(id, connection) {
    await connection.query('DELETE FROM pending_registrations WHERE id = ?', [
      id,
    ]);
  }
}

export default MySqlPendingRegistrationRepository;
