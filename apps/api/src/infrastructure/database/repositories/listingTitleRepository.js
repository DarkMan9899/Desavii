/**
 * The title of a listing for a message about it — shared/cross-module, like
 * `languageRepository.js`.
 */

import { getMysqlPool } from '../mysqlPool.js';

/**
 * In the asked language, else in the default one, else in any there is.
 * @param {number} listingId
 * @param {string} languageCode - e.g. 'hy'
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [connection]
 * @returns {Promise<string|null>}
 */
export async function findListingTitle(
  listingId,
  languageCode,
  connection = getMysqlPool(),
) {
  const [[row]] = await connection.query(
    `SELECT lt.title
     FROM listing_translations lt
     JOIN languages l ON l.id = lt.language_id
     WHERE lt.listing_id = ? AND lt.title <> ''
     ORDER BY l.code = ? DESC, l.is_default DESC, l.id ASC
     LIMIT 1`,
    [listingId, languageCode],
  );
  return row?.title ?? null;
}

export default { findListingTitle };
