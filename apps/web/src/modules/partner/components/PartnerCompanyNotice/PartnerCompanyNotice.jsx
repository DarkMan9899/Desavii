/**
 * PartnerCompanyNotice — the notice about the company the Partner or the
 * Employee Workspace acts for. The memberships are read once per visit, so
 * the company's own record, which is read again as the person works, decides
 * as soon as it is there.
 */

import CompanyStandingNotice from '../../../../components/CompanyStandingNotice/CompanyStandingNotice.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useMyCompanyProfileQuery } from '../../queries/useMyCompanyProfileQuery.js';

export default function PartnerCompanyNotice() {
  const { activePartner } = usePartnerContext();
  const { data: profile } = useMyCompanyProfileQuery(activePartner.partner_id);

  return (
    <CompanyStandingNotice
      company={
        profile
          ? {
              partner_id: activePartner.partner_id,
              standing: profile.standing,
              verification_status: profile.verification_status,
              role: activePartner.role,
              suspension_reason: profile.suspension_reason,
            }
          : activePartner
      }
    />
  );
}
