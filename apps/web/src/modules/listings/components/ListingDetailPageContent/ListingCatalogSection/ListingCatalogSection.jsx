/**
 * ListingCatalogSection — Phase B5. One page section of a non-restaurant
 * listing's catalog: its food & drinks, its services & equipment, or its
 * packages — browsable without starting a booking. Only real, visible
 * offerings reach it (the server drops hidden items and empty sections);
 * the caller renders nothing when there are none.
 *
 * When some items can be requested with a booking, one line says exactly
 * what that means: requested in the booking panel, settled at the venue,
 * subject to the partner's confirmation — never prepaid.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Section, Stack } from '@desavii/ui/components/layout';
import OfferingSections from '../OfferingCatalog/OfferingSections.jsx';
import { toOfferingSection } from '../../../utils/listingCatalog.js';
import styles from '../OfferingCatalog/OfferingCatalog.module.scss';

export default function ListingCatalogSection({
  sections,
  heading,
  locale,
  sectionId,
}) {
  const { t } = useTranslation();
  if (sections.length === 0) return null;
  const offeringSections = sections.map(toOfferingSection);
  const items = offeringSections.flatMap((section) => section.items);
  const hasRequestable = items.some(
    (item) => item.isPreorderable && item.isAvailable,
  );
  const hasDietary = items.some((item) => item.dietaryMarkers.length > 0);

  return (
    <Section spacing="none" aria-labelledby={sectionId}>
      <Stack gap="4">
        <h2 id={sectionId}>{heading}</h2>
        {hasRequestable && (
          <p className={styles.intro}>
            {t('pages.listingDetail.catalog.requestNote')}
          </p>
        )}
        <OfferingSections
          sections={offeringSections}
          anchorPrefix={sectionId}
          navLabel={t('pages.listingDetail.catalog.sectionNav', { heading })}
          locale={locale}
        />
        {hasDietary && (
          <p className={styles.note}>
            {t('pages.listingDetail.catalog.dietaryDeclared')}
          </p>
        )}
      </Stack>
    </Section>
  );
}

ListingCatalogSection.propTypes = {
  // `GET /listings/:id/catalog` sections of one offering type.
  // eslint-disable-next-line react/forbid-prop-types
  sections: PropTypes.arrayOf(PropTypes.object).isRequired,
  heading: PropTypes.string.isRequired,
  locale: PropTypes.string.isRequired,
  sectionId: PropTypes.string.isRequired,
};
