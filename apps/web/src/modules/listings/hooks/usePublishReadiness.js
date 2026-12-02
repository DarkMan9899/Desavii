/**
 * `usePublishReadiness` — Phase A1's one read of "what still blocks this
 * listing", shared by the stepper, the per-step notice and the Review
 * step. It wraps `GET /listings/:id/completeness`, the same server
 * evaluator that submission enforces, so nothing here re-derives a rule.
 *
 * `issuesByStepId` groups the blocking issues by the wizard step that
 * fixes them; `sections` is the server's per-section rule count, used for
 * the "complete" checklist rows.
 */

import { useListingCompletenessQuery } from '../queries/useListingCompletenessQuery.js';
import {
  getReadinessStepId,
  isMenuReadinessItem,
} from '../utils/publishReadiness.js';

const EMPTY = Object.freeze([]);

export function usePublishReadiness(listingId) {
  const query = useListingCompletenessQuery(listingId);
  const { data } = query;

  const issues = data?.issues ?? EMPTY;
  const issuesByStepId = {};
  issues.forEach((issue) => {
    const stepId = getReadinessStepId(issue);
    if (!stepId) return;
    issuesByStepId[stepId] = [...(issuesByStepId[stepId] ?? []), issue];
  });
  // A restaurant's menu has its own page, so its items are listed apart.
  const menuIssues = issues.filter(isMenuReadinessItem);
  return {
    query,
    isLoaded: Boolean(data),
    isReady: data?.is_publish_ready === true,
    percentComplete: data?.percent_complete ?? 0,
    requiredTotal: data?.required_total ?? 0,
    requiredPassed: data?.required_passed ?? 0,
    requiresPublicationPeriod: data?.requires_publication_period === true,
    sections: data?.sections ?? EMPTY,
    issues,
    issuesByStepId,
    menuIssues,
    recommendations: data?.recommendations ?? EMPTY,
  };
}

export default usePublishReadiness;
