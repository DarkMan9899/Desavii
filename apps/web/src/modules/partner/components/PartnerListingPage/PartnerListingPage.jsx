/**
 * The frame of every page of one listing: its name, status and the way
 * between its pages, so whoever edits rooms or hours always sees which
 * listing it is. `children` is a function of the loaded listing.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import SectionNav from '../../../../components/workspace/SectionNav.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import {
  getLocalizedTranslation,
  useBookableUnitProfile,
  useListingQuery,
} from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import {
  LISTING_PAGES,
  listingPagePath,
  listingPages,
} from './listingPages.js';

const PREFIX = 'partner.listingPages';

export default function PartnerListingPage({ page, children }) {
  const { t } = useTranslation();
  const workspace = useCompanyWorkspace();
  const { locale, id } = useParams();
  const partnerHref = usePartnerHref();
  const query = useListingQuery(Number(id));
  const listing = query.data;
  const unitProfile = useBookableUnitProfile(listing);
  const trail = [
    { label: t(`${workspace}.listings.heading`), path: 'listings' },
  ];

  if (!listing) {
    return (
      <PartnerPage title={t('partner.common.listing')} trail={trail}>
        <DetailState query={query} errorTitle={t(`${PREFIX}.loadError`)} />
      </PartnerPage>
    );
  }

  const label = (item) =>
    item === LISTING_PAGES.UNITS && unitProfile
      ? t(`partner.listingWizard.unitTerms.${unitProfile.terms}.heading`)
      : t(`${PREFIX}.nav.${item}`);

  return (
    <PartnerPage
      title={
        getLocalizedTranslation(listing.translations, locale)?.title ??
        listing.slug
      }
      trail={trail}
      actions={<StatusBadge kind="listing" status={listing.status} />}
    >
      <SectionNav
        label={t(`${PREFIX}.nav.label`)}
        items={listingPages(listing.listing_type).map((item) => ({
          id: item,
          label: label(item),
          href: partnerHref(listingPagePath(listing.id, item)),
        }))}
        current={page}
      />
      {children(listing)}
    </PartnerPage>
  );
}

PartnerListingPage.propTypes = {
  page: PropTypes.oneOf(Object.values(LISTING_PAGES)).isRequired,
  children: PropTypes.func.isRequired,
};
