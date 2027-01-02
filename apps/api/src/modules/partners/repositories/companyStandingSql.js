/**
 * The company half of public visibility, for SQL (Phase 03.1): approved,
 * not suspended, not deleted. The same rule as
 * `core/domain/companyStanding.js`; every query that shows a company or its
 * listings to guests uses this fragment, so no surface can drift from it.
 */

const COLUMN = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/;

/**
 * @param {string} partnerIdColumn - the column holding the company's id,
 *   e.g. `l.partner_id`
 * @returns {string} a boolean SQL expression
 */
export function scopeActiveCompany(partnerIdColumn) {
  if (!COLUMN.test(partnerIdColumn)) {
    throw new TypeError(`"${partnerIdColumn}" is not a valid SQL column.`);
  }
  return `EXISTS (
    SELECT 1 FROM partners company
    JOIN moderation_statuses company_verification
      ON company_verification.id = company.verification_status_id
    JOIN moderation_statuses company_moderation
      ON company_moderation.id = company.moderation_status_id
    WHERE company.id = ${partnerIdColumn} AND company.deleted_at IS NULL
      AND company_verification.code = 'APPROVED'
      AND company_moderation.code = 'APPROVED')`;
}

export default scopeActiveCompany;
