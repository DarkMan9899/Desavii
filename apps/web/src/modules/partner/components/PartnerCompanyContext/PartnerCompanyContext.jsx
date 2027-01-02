/**
 * PartnerCompanyContext — the company the Partner or the Employee Workspace
 * acts for, in the header of every page, with the person's role there. With
 * several companies its name is the selector that changes it
 * (`PartnerCompanySwitcher`); it leads to the workspace's page about the
 * company (`profilePath`).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import CompanyIdentity from '../../../../components/CompanyIdentity/CompanyIdentity.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import { useMyCompanyProfileQuery } from '../../queries/useMyCompanyProfileQuery.js';
import PartnerCompanySwitcher from '../PartnerCompanySwitcher/PartnerCompanySwitcher.jsx';

export default function PartnerCompanyContext({ profilePath = 'profile' }) {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const { activePartner, partnerships } = usePartnerContext();
  // The membership itself carries no logo.
  const { data: profile } = useMyCompanyProfileQuery(activePartner.partner_id);

  return (
    <CompanyIdentity
      company={activePartner}
      logoUrl={profile?.logo_url}
      relation={t(`partner.staff.roles.${activePartner.role}`, {
        defaultValue: activePartner.role,
      })}
      isVerified={
        profile?.is_verified ?? activePartner.verification_status === 'APPROVED'
      }
      href={partnerHref(profilePath)}
      linkLabel={t('partner.companySwitcher.openProfile', {
        company: activePartner.display_name,
      })}
      switcher={partnerships.length > 1 && <PartnerCompanySwitcher />}
    />
  );
}

PartnerCompanyContext.propTypes = {
  // Below the start of the workspace.
  profilePath: PropTypes.string,
};
