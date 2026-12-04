/**
 * ListingMenuSection — Pass 3 remediation (Restaurant vertical). Renders
 * a RESTAURANT listing's real, partner-authored menu (migration 0045):
 * one or more menus, each an ordered list of sections, each an ordered
 * list of priced items. Never fabricates dishes from the listing's
 * description — renders nothing when the partner hasn't authored a menu
 * yet, same "real content or nothing" rule `ListingFaqSection` already
 * follows.
 *
 * Phase B5: the public read returns visible content only (the defensive
 * filters below stay for an older cached response), each dish's price is
 * shown in its own currency (a USD/EUR dish is never relabelled as AMD),
 * with its photo, and the sections are browsable through the shared
 * `OfferingSections` (section links, "Show all" for a long section) — the
 * same presentation the listing catalog uses. Dietary markers are labelled
 * as the venue's own declaration. A menu the restaurant publishes for
 * browsing only says so, so a guest never looks for a pre-order that the
 * booking panel (rightly) does not offer.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Section, Stack } from '@desavii/ui/components/layout';
import OfferingSections from '../OfferingCatalog/OfferingSections.jsx';
import { toMenuOfferingSection } from '../../../utils/listingCatalog.js';
import catalogStyles from '../OfferingCatalog/OfferingCatalog.module.scss';
import styles from './ListingMenuSection.module.scss';

function visibleSections(menu) {
  return menu.sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.is_active),
    }))
    .filter((section) => section.items.length > 0)
    .map(toMenuOfferingSection);
}

export default function ListingMenuSection({
  menus = [],
  locale = undefined,
  sectionId = undefined,
}) {
  const { t, i18n } = useTranslation();
  const displayLocale = locale ?? i18n.language;
  const activeMenus = menus
    .filter((menu) => menu.is_active)
    .map((menu) => ({ ...menu, offeringSections: visibleSections(menu) }))
    .filter((menu) => menu.offeringSections.length > 0);
  if (activeMenus.length === 0) return null;
  const hasDietary = activeMenus.some((menu) =>
    menu.offeringSections.some((section) =>
      section.items.some((item) => item.dietaryMarkers.length > 0),
    ),
  );

  return (
    <Section spacing="none" aria-label={t('pages.listingDetail.menu.heading')}>
      <h2 id={sectionId}>{t('pages.listingDetail.menu.heading')}</h2>
      <Stack gap="8">
        {activeMenus.map((menu) => (
          <div key={menu.id} className={styles.menu}>
            <div className={styles.menuHeader}>
              <h3 className={styles.menuName}>{menu.name}</h3>
              {menu.description && (
                <p className={styles.menuDescription}>{menu.description}</p>
              )}
              {menu.accepts_preorders === false && (
                <p className={catalogStyles.note}>
                  {t('pages.listingDetail.menu.browseOnly')}
                </p>
              )}
            </div>
            <OfferingSections
              sections={menu.offeringSections}
              anchorPrefix={`menu-${menu.id}`}
              navLabel={t('pages.listingDetail.catalog.sectionNav', {
                heading: menu.name,
              })}
              locale={displayLocale}
              headingLevel={4}
            />
          </div>
        ))}
        {hasDietary && (
          <p className={catalogStyles.note}>
            {t('pages.listingDetail.catalog.dietaryDeclared')}
          </p>
        )}
      </Stack>
    </Section>
  );
}

ListingMenuSection.propTypes = {
  menus: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      name: PropTypes.string.isRequired,
      description: PropTypes.string,
      is_active: PropTypes.bool.isRequired,
      accepts_preorders: PropTypes.bool,
      sections: PropTypes.arrayOf(
        PropTypes.shape({
          id: PropTypes.number.isRequired,
          title: PropTypes.string.isRequired,
          items: PropTypes.arrayOf(
            PropTypes.shape({
              id: PropTypes.number.isRequired,
              title: PropTypes.string.isRequired,
              description: PropTypes.string,
              price_amount: PropTypes.oneOfType([
                PropTypes.number,
                PropTypes.string,
              ]).isRequired,
              price_currency_code: PropTypes.string.isRequired,
              media_url: PropTypes.string,
              media_thumbnail_url: PropTypes.string,
              dietary_markers: PropTypes.arrayOf(PropTypes.string),
              is_active: PropTypes.bool.isRequired,
            }),
          ).isRequired,
        }),
      ).isRequired,
    }),
  ),
  locale: PropTypes.string,
  sectionId: PropTypes.string,
};
