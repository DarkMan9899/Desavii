/**
 * What the Visibility column of a company says. Guests see a company only
 * while it is approved and not suspended, so a company whose approval was
 * withdrawn is not "Visible", although nobody suspended it.
 *
 * @param {{moderation_status: string, standing?: string}} company
 * @returns {string} a status of the `partnerModeration` kind
 */
export function companyVisibility({ moderation_status: status, standing }) {
  const isWithdrawn = standing === 'NOT_APPROVED' && status === 'APPROVED';
  return isWithdrawn ? 'HIDDEN' : status;
}

export default companyVisibility;
