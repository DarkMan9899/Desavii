/**
 * What only some categories have: a restaurant's menu, another listing's
 * services and packages, opening hours. Each is shown as its guests will
 * see it, and only when the partner has filled it in.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Card } from '@desavii/ui/components/primitives';
import { GuestSections } from '../../../admin/index.js';
import {
  ListingCatalogSection,
  ListingOpeningHoursSection,
  groupCatalogSections,
  useListingCatalogQuery,
  useListingMenusByLocale,
  useListingOpeningHoursQuery,
} from '../../../listings/index.js';
import MenuPanel from './MenuPanel.jsx';

const RESTAURANT = 'RESTAURANT';
const HEADING_KEYS = {
  dining: 'pages.listingDetail.catalog.headingDining',
  services: 'pages.listingDetail.catalog.headingServices',
  packages: 'pages.listingDetail.catalog.headingPackages',
};

export default function CategoryPanels({ listing, missingText }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const isRestaurant = listing.listing_type === RESTAURANT;
  const menus = useListingMenusByLocale(isRestaurant ? listing.id : undefined);
  const catalogQuery = useListingCatalogQuery(
    isRestaurant ? undefined : listing.id,
    locale,
  );
  const hoursQuery = useListingOpeningHoursQuery(listing.id);

  const menusByLocale = Object.fromEntries(
    menus.map(({ locale: code, query }) => [code, query.data ?? []]),
  );
  const groups = Object.entries(
    groupCatalogSections(catalogQuery.data?.sections),
  ).filter(([, sections]) => sections.length > 0);
  const hours = hoursQuery.data ?? [];
  const isMissingPart = [
    ...menus.map(({ query }) => query),
    catalogQuery,
    hoursQuery,
  ].some((query) => query.isError);

  return (
    <>
      {isMissingPart && (
        // Nothing shown must never read as nothing submitted.
        <Alert variant="danger" title={missingText} />
      )}
      <MenuPanel menusByLocale={menusByLocale} />
      {groups.map(([group, sections]) => (
        <Card key={group} padding="lg">
          <GuestSections>
            <ListingCatalogSection
              sections={sections}
              heading={t(HEADING_KEYS[group])}
              locale={locale}
              sectionId={group}
            />
          </GuestSections>
        </Card>
      ))}
      {hours.length > 0 && (
        <Card padding="lg">
          <GuestSections>
            <ListingOpeningHoursSection
              weeklyHours={hours}
              locale={locale}
              sectionId="openingHours"
            />
          </GuestSections>
        </Card>
      )}
    </>
  );
}

CategoryPanels.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    listing_type: PropTypes.string.isRequired,
  }).isRequired,
  // Said when a part could not be loaded.
  missingText: PropTypes.string.isRequired,
};
