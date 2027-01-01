/**
 * Moves the workspace to another of the person's companies and opens a page
 * there: `openCompany(companyId, partnerHref('bookings'))`.
 *
 * The company and the address change together, as one transition: a
 * record's page moves the workspace back to the record's own company
 * (`useAlignActiveCompany`), so it must not be on screen with the new one.
 */

import { startTransition, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePartnerContext } from '../../../contexts/PartnerContext.jsx';

export default function useOpenCompany() {
  const navigate = useNavigate();
  const { activePartnerId, setActivePartnerId } = usePartnerContext();

  return useCallback(
    (companyId, address) =>
      startTransition(() => {
        if (companyId !== activePartnerId) setActivePartnerId(companyId);
        navigate(address);
      }),
    [activePartnerId, setActivePartnerId, navigate],
  );
}
