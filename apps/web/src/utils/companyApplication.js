/**
 * The application of a company that is not approved: being written, waiting
 * for a reviewer, returned to its owner or rejected. Until the approval the
 * company is prepared in its workspace and guests do not see it (D06); its
 * owner follows it, and corrects it when asked to, on the application page.
 */

const OPEN_STATUSES = ['DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'];

/** @param {{verification_status?: string}} company - as the API returns it */
export function hasOpenApplication({ verification_status: status }) {
  return OPEN_STATUSES.includes(status);
}

export default hasOpenApplication;
