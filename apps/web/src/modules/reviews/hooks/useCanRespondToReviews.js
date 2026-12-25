/**
 * May the signed-in user reply to reviews of the company with this public
 * slug? Mirrors the API's `RESPOND_TO_REVIEWS` rule (D24, Phase 1.4): the
 * company's Owner or Manager — a staff MANAGER membership, or a platform
 * Manager assigned to that company. The public Listing Detail carries only
 * the company slug, so both sources are matched by slug.
 *
 * A convenience only: `reviewService.js #assertCanRespondToReview` is the
 * real check. The assigned-companies request is made only for a signed-in
 * platform Manager on a listing with a company.
 */

import { useAuth } from '../../../contexts/AuthContext.jsx';
import { MANAGER_AREA_ROLES } from '../../../utils/authDestinations.js';
import { useMyManagedCompaniesQuery } from '../../managers/index.js';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../../availability/utils/partnerCapabilities.js';

export function useCanRespondToReviews(companySlug) {
  const { isAuthenticated, partnerships, roles } = useAuth();
  const hasCompany = isAuthenticated && Boolean(companySlug);
  const isPlatformManager = (roles ?? []).some((role) =>
    MANAGER_AREA_ROLES.includes(role),
  );
  const managedCompaniesQuery = useMyManagedCompaniesQuery({
    enabled: hasCompany && isPlatformManager,
  });

  if (!hasCompany) return false;

  const isRespondingMember = (partnerships ?? []).some(
    (membership) =>
      membership.slug === companySlug &&
      roleHasCapability(
        membership.role,
        PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
      ),
  );
  const isAssignedManager =
    isPlatformManager &&
    (managedCompaniesQuery.data ?? []).some(
      (company) => company.slug === companySlug,
    );

  return isRespondingMember || isAssignedManager;
}

export default useCanRespondToReviews;
