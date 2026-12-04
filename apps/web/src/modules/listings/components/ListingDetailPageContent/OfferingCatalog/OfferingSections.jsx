/**
 * OfferingSections — Phase B5. A browsable, organised catalog: in-page
 * section links (plain anchors, like `ListingSectionNav`) once there is more
 * than one section, then each section's items. A long section shows its
 * first items and an explicit "Show all" control, so a 50-item drinks list
 * stays readable on a phone without hiding anything from a screen reader
 * that asks for it. Shared by the restaurant menu and the listing catalog.
 */

import { useId, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import OfferingItem, { offeringItemShape } from './OfferingItem.jsx';
import styles from './OfferingCatalog.module.scss';

/** Items shown before "Show all" in a long section. */
export const COLLAPSED_ITEM_COUNT = 6;

function OfferingSection({ section, anchorId, locale, headingLevel }) {
  const { t } = useTranslation();
  const listId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const Heading = `h${headingLevel}`;
  const isLong = section.items.length > COLLAPSED_ITEM_COUNT;
  const visibleItems =
    isLong && !isExpanded
      ? section.items.slice(0, COLLAPSED_ITEM_COUNT)
      : section.items;

  return (
    <section className={styles.section} aria-labelledby={anchorId}>
      {/* The section link targets the heading, like every Listing Detail
          section (`ListingSectionNav`), so a jump lands on the title. */}
      <Heading
        id={anchorId}
        className={styles.sectionTitle}
        lang={section.titleLanguage}
      >
        {section.title}
      </Heading>
      <ul id={listId} className={styles.itemList}>
        {visibleItems.map((item) => (
          <OfferingItem key={item.id} item={item} locale={locale} />
        ))}
      </ul>
      {isLong && (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={isExpanded}
          aria-controls={listId}
          onClick={() => setIsExpanded((value) => !value)}
        >
          {isExpanded
            ? t('pages.listingDetail.catalog.showFewer')
            : t('pages.listingDetail.catalog.showAll', {
                count: section.items.length,
                section: section.title,
              })}
        </button>
      )}
    </section>
  );
}

const sectionShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  titleLanguage: PropTypes.string,
  items: PropTypes.arrayOf(offeringItemShape).isRequired,
});

OfferingSection.propTypes = {
  section: sectionShape.isRequired,
  anchorId: PropTypes.string.isRequired,
  locale: PropTypes.string.isRequired,
  headingLevel: PropTypes.oneOf([3, 4]).isRequired,
};

export default function OfferingSections({
  sections,
  anchorPrefix,
  navLabel,
  locale,
  headingLevel = 3,
}) {
  if (sections.length === 0) return null;
  const anchorOf = (section) => `${anchorPrefix}-${section.id}`;
  return (
    <div className={styles.catalog}>
      {sections.length > 1 && (
        <nav className={styles.nav} aria-label={navLabel}>
          <ul className={styles.navList}>
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  className={styles.navLink}
                  href={`#${anchorOf(section)}`}
                  lang={section.titleLanguage}
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {sections.map((section) => (
        <OfferingSection
          key={section.id}
          section={section}
          anchorId={anchorOf(section)}
          locale={locale}
          headingLevel={headingLevel}
        />
      ))}
    </div>
  );
}

OfferingSections.propTypes = {
  sections: PropTypes.arrayOf(sectionShape).isRequired,
  anchorPrefix: PropTypes.string.isRequired,
  navLabel: PropTypes.string.isRequired,
  locale: PropTypes.string.isRequired,
  headingLevel: PropTypes.oneOf([3, 4]),
};
