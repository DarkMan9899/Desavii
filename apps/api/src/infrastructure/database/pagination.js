/**
 * Cursor-based pagination helper.
 *
 * Implements the `meta.{next_cursor,has_more,limit}` envelope shape from
 * `API_SPECIFICATION.md` §8-9 (already used verbatim by
 * `src/middleware/errorHandler.js` and `src/monitoring/healthRoutes.js`).
 * Cursors are opaque, base64url-encoded JSON of the last row's sort-key
 * values — never a raw numeric offset, so pagination stays stable under
 * concurrent inserts/deletes (a plain `OFFSET` shifts under writes;
 * a keyset cursor does not).
 */

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export function encodeCursor(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

/** Malformed/tampered cursors resolve to `null` ("start from the top"), never a 500. */
export function decodeCursor(cursor) {
  if (!cursor) return null;
  try {
    return JSON.parse(
      Buffer.from(String(cursor), 'base64url').toString('utf8'),
    );
  } catch {
    return null;
  }
}

export function resolveLimit(requestedLimit, options = {}) {
  const { defaultLimit = DEFAULT_LIMIT, maxLimit = MAX_LIMIT } = options;
  const parsed = Number(requestedLimit);
  if (!Number.isInteger(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(parsed, maxLimit);
}

/**
 * Builds the `{ rows, meta }` page result from a Repository query that
 * intentionally over-fetched by one row (`LIMIT limit + 1`) — the extra
 * row lets `has_more` be determined without a separate `COUNT(*)` query,
 * and is stripped before returning.
 *
 * @param {any[]} rows - up to `limit + 1` rows, already sorted by cursor key
 * @param {number} limit
 * @param {(row: any) => any} getCursorValue - extracts the sort-key value(s) from a row
 */
export function buildPageMeta(rows, limit, getCursorValue) {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows[pageRows.length - 1];
  return {
    rows: pageRows,
    meta: {
      next_cursor:
        hasMore && lastRow ? encodeCursor(getCursorValue(lastRow)) : null,
      has_more: hasMore,
      limit,
    },
  };
}

/** How an id-ordered list may be sorted: ids grow with creation time. */
export const SORT_ORDERS = Object.freeze(['newest', 'oldest']);

/**
 * The `ORDER BY` of an id-ordered list and, past its first page, the
 * condition that continues after the cursor's row — always in the same
 * direction, so the two can never disagree.
 *
 * @param {string} column - a trusted column reference, e.g. `u.id`
 * @param {{cursor?: string|null, sort?: string}} [options]
 * @returns {{orderBy: string, condition: string|null, params: any[]}}
 */
export function idKeyset(column, { cursor = null, sort = 'newest' } = {}) {
  const isOldestFirst = sort === 'oldest';
  const decoded = decodeCursor(cursor);
  return {
    orderBy: `${column} ${isOldestFirst ? 'ASC' : 'DESC'}`,
    condition: decoded?.id ? `${column} ${isOldestFirst ? '>' : '<'} ?` : null,
    params: decoded?.id ? [decoded.id] : [],
  };
}

/**
 * The same for a list ordered by a day, the earliest first; rows of one
 * day are told apart by their id.
 *
 * @param {string} dateColumn - a trusted `DATE` reference, never `NULL`
 * @param {string} idColumn - a trusted reference
 * @param {{cursor?: string|null}} [options] - a cursor of `{ date, id }`
 */
export function dateKeyset(dateColumn, idColumn, { cursor = null } = {}) {
  const decoded = decodeCursor(cursor);
  const continues = Boolean(decoded?.id && decoded?.date);
  return {
    orderBy: `${dateColumn} ASC, ${idColumn} ASC`,
    condition: continues ? `(${dateColumn}, ${idColumn}) > (?, ?)` : null,
    params: continues ? [decoded.date, decoded.id] : [],
  };
}

export const PAGINATION_DEFAULTS = Object.freeze({
  DEFAULT_LIMIT,
  MAX_LIMIT,
});
