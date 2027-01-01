/**
 * SQL for business days (Asia/Yerevan calendar dates) over `DATETIME`
 * columns such as `created_at`.
 *
 * Those columns hold the wall clock of the database session, whatever its
 * time zone is. `NOW()` and `UTC_TIMESTAMP()` are constant within one
 * statement, so their difference tells how far that clock is from UTC;
 * nothing depends on the server or the Node process being in one zone.
 *
 * `column` is always a trusted reference written in the code, never input.
 */

// Asia/Yerevan is UTC+4 all year: the same offset the analytics
// repositories use for their business-day boundaries.
const BUSINESS_UTC_OFFSET_MINUTES = 240;
const SESSION_TO_BUSINESS_MINUTES = `(TIMESTAMPDIFF(MINUTE, NOW(), UTC_TIMESTAMP()) + ${BUSINESS_UTC_OFFSET_MINUTES})`;

/** Today's business date as `YYYY-MM-DD`. */
export const BUSINESS_TODAY = `DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${BUSINESS_UTC_OFFSET_MINUTES} MINUTE), '%Y-%m-%d')`;

/** The business date of a moment as `YYYY-MM-DD`. */
export function businessDayOf(column) {
  return `DATE_FORMAT(DATE_ADD(${column}, INTERVAL ${SESSION_TO_BUSINESS_MINUTES} MINUTE), '%Y-%m-%d')`;
}

/**
 * On or after the start of a business day — one parameter, `YYYY-MM-DD`.
 * The shift is applied to the bound, not the column, so an index on the
 * column stays usable.
 */
export function fromBusinessDay(column) {
  return `${column} >= DATE_SUB(CAST(? AS DATETIME), INTERVAL ${SESSION_TO_BUSINESS_MINUTES} MINUTE)`;
}

/** Up to the end of a business day — one parameter, `YYYY-MM-DD`. */
export function throughBusinessDay(column) {
  return `${column} < DATE_SUB(DATE_ADD(CAST(? AS DATETIME), INTERVAL 1 DAY), INTERVAL ${SESSION_TO_BUSINESS_MINUTES} MINUTE)`;
}
