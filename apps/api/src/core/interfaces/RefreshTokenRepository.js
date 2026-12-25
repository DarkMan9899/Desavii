/**
 * RefreshTokenRepository port.
 *
 * Domain-layer interface implemented by
 * `src/modules/auth/repositories/mysqlRefreshTokenRepository.js`. Backs
 * `API_SPECIFICATION.md` §7's rotation/reuse-detection/logout-all
 * mechanics (migration 0012's `refresh_tokens` table).
 *
 * @typedef {object} RefreshTokenRecord
 * @property {number} id
 * @property {number} userId
 * @property {string} familyId
 * @property {string} tokenHash
 * @property {string|null} deviceLabel
 * @property {number|null} replacedByTokenId
 * @property {Date|null} revokedAt
 * @property {Date} expiresAt
 */

/* eslint-disable class-methods-use-this, no-unused-vars */
export class RefreshTokenRepository {
  /** @param {object} entry @returns {Promise<RefreshTokenRecord>} */
  async create(entry) {
    throw new Error(
      'RefreshTokenRepository.create must be implemented by a concrete adapter.',
    );
  }

  /** @param {string} tokenHash @returns {Promise<RefreshTokenRecord|null>} */
  async findByTokenHash(tokenHash) {
    throw new Error(
      'RefreshTokenRepository.findByTokenHash must be implemented by a concrete adapter.',
    );
  }

  /**
   * Revokes `id` only if it is not already revoked, recording its successor.
   * @param {number} id @param {number|null} replacedByTokenId
   * @returns {Promise<boolean>} whether this call revoked it
   */
  async rotate(id, replacedByTokenId) {
    throw new Error(
      'RefreshTokenRepository.rotate must be implemented by a concrete adapter.',
    );
  }

  /** @param {string} familyId @returns {Promise<number>} count of tokens revoked */
  async revokeFamily(familyId) {
    throw new Error(
      'RefreshTokenRepository.revokeFamily must be implemented by a concrete adapter.',
    );
  }

  /**
   * @param {number} userId
   * @param {{ exceptFamilyId?: string|null }} [options] - a session to keep
   * @returns {Promise<number>} count of tokens revoked
   */
  async revokeAllForUser(userId, options) {
    throw new Error(
      'RefreshTokenRepository.revokeAllForUser must be implemented by a concrete adapter.',
    );
  }
}
/* eslint-enable class-methods-use-this, no-unused-vars */

export default RefreshTokenRepository;
