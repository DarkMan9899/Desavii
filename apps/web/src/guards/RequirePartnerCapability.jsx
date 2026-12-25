/**
 * Route guard for a Partner Workspace page that only some D24 company
 * roles may open (Phase 1.4) — e.g. listing administration for Owner and
 * Managers, integrations and finances for the Owner. Mounted inside the
 * `RequirePartner` + `PartnerProvider` group, so the active membership is
 * always resolved; a direct visit without the capability gets the same
 * `ForbiddenPage` every other guard renders. UI only: the API enforces the
 * same matrix on every request.
 */

import PropTypes from 'prop-types';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';
import { usePartnerCapability } from '../modules/availability/hooks/usePartnerCapability.js';
import { PARTNER_CAPABILITIES } from '../modules/availability/utils/partnerCapabilities.js';

export default function RequirePartnerCapability({ capability, children }) {
  const isAllowed = usePartnerCapability(capability);

  if (!isAllowed) {
    return <ForbiddenPage />;
  }

  return children;
}

RequirePartnerCapability.propTypes = {
  capability: PropTypes.oneOf(Object.values(PARTNER_CAPABILITIES)).isRequired,
  children: PropTypes.node.isRequired,
};
