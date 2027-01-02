/**
 * PartnerListingCreationContent — `/:locale/partner/listings/new`. The
 * first steps of the wizard, until the listing exists; from then on it is
 * edited at its own address, in the company it was created for. A link to
 * this address that already names a listing goes there as well.
 *
 * The wizard offers only companies where this person may create listings
 * (Owner or Manager): any other choice would be refused by the API.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  PARTNER_CAPABILITIES,
  roleHasCapability,
} from '../../../availability/index.js';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import { PartnerListingWizard } from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import {
  LISTING_PAGES,
  listingPagePath,
} from '../PartnerListingPage/listingPages.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import WizardSheet from '../shared/WizardSheet.jsx';

export default function PartnerListingCreationContent() {
  const { t } = useTranslation();
  const workspace = useCompanyWorkspace();
  const { search } = useLocation();
  const [searchParams] = useSearchParams();
  const partnerHref = usePartnerHref();
  const { partnerships, activePartnerId } = usePartnerContext();
  const listingCompanies = useMemo(
    () =>
      partnerships.filter(({ role }) =>
        roleHasCapability(role, PARTNER_CAPABILITIES.MANAGE_LISTINGS),
      ),
    [partnerships],
  );

  const listingId = Number(searchParams.get('listingId'));
  if (Number.isInteger(listingId) && listingId > 0) {
    const path = listingPagePath(listingId, LISTING_PAGES.EDIT);
    return <Navigate replace to={`${partnerHref(path)}${search}`} />;
  }

  return (
    <PartnerPage
      title={t('partner.listingPages.new.heading')}
      description={t('partner.listingPages.new.description')}
      trail={[{ label: t(`${workspace}.listings.heading`), path: 'listings' }]}
    >
      <WizardSheet>
        {' '}
        <PartnerListingWizard
          partnerships={listingCompanies}
          defaultPartnerId={activePartnerId}
          exitPath={partnerHref()}
        />
      </WizardSheet>
    </PartnerPage>
  );
}
