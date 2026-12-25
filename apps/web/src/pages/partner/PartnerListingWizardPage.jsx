/**
 * Partner Listing Wizard page. Phase 1.5 (multi-company): a new listing
 * defaults to the workspace's active company, and the wizard's company
 * choice offers only companies where this user may create listings
 * (MANAGE_LISTINGS: Owner or Manager, D24). An Employee membership in
 * another company is never offered as a target the API would refuse.
 */

import { useMemo } from 'react';
import { PartnerListingWizard } from '../../modules/listings/index.js';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../../modules/availability/index.js';

export default function PartnerListingWizardPage() {
  const { partnerships, activePartnerId } = usePartnerContext();
  const listingCompanies = useMemo(
    () =>
      partnerships.filter((partnership) =>
        roleHasCapability(
          partnership.role,
          PARTNER_CAPABILITIES.MANAGE_LISTINGS,
        ),
      ),
    [partnerships],
  );
  return (
    <PartnerListingWizard
      partnerships={listingCompanies}
      defaultPartnerId={activePartnerId}
    />
  );
}
