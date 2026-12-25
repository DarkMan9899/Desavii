/**
 * MySQL repository for the clean-up of rows that expired unused (TD-090).
 * Each of these tables belongs to this module and has an `expires_at` that
 * the application writes; an expired row can no longer be used by anybody.
 */

import { deleteBatch } from '../../../infrastructure/database/deleteBatch.js';
import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

const ROWS_PER_BATCH = 500;
const TABLES = [
  { table: 'pending_registrations', key: 'id' },
  { table: 'password_reset_tokens', key: 'id' },
  { table: 'two_factor_challenges', key: 'id' },
  { table: 'email_verification_tokens', key: 'user_id' },
  { table: 'two_factor_setup_codes', key: 'user_id' },
];

export class MySqlExpiredDataRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /** @returns {Promise<number>} how many rows this batch found, all tables together */
  async deleteExpiredBefore(date) {
    const counts = await Promise.all(
      TABLES.map(({ table, key }) =>
        deleteBatch(this.#pool, {
          table,
          key,
          where: 'expires_at <= ?',
          params: [date],
          limit: ROWS_PER_BATCH,
        }),
      ),
    );
    return counts.reduce((sum, count) => sum + count, 0);
  }
}

export default MySqlExpiredDataRepository;
