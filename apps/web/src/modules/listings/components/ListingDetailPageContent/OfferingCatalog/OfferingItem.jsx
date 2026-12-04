/**
 * OfferingItem — Phase B5. One offering on Listing Detail: a restaurant
 * dish or a catalog item (food & drinks, a service, a package). Shared by
 * the restaurant menu and the listing catalog so both read the same.
 *
 * Truthful by construction:
 * - the price is shown in its own currency (`PriceInCurrency`), with its
 *   pricing basis ("per night"); `0` reads "Free"; no price shows no price
 *   (never "free");
 * - dietary markers are the venue's own declaration, never a claim of ours;
 * - text served in another language than the page carries its `lang`.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import PriceInCurrency from '../../../../../components/Money/PriceInCurrency.jsx';
import styles from './OfferingCatalog.module.scss';

function isZero(amount) {
  return Number(amount) === 0;
}

export default function OfferingItem({ item, locale }) {
  const { t } = useTranslation();
  const lang =
    item.contentLanguage && item.contentLanguage !== locale
      ? item.contentLanguage
      : undefined;
  const hasPrice = item.priceAmount !== null && item.priceAmount !== undefined;
  const basis =
    item.pricingBasis && item.pricingBasis !== 'PER_ITEM'
      ? t(`pages.listingDetail.catalog.basis.${item.pricingBasis}`)
      : undefined;

  return (
    <li
      className={`${styles.item} ${item.isAvailable === false ? styles.itemUnavailable : ''}`}
    >
      {item.mediaUrl && (
        <img
          className={styles.itemImage}
          src={item.thumbnailUrl ?? item.mediaUrl}
          alt=""
          width={112}
          height={84}
          loading="lazy"
          decoding="async"
        />
      )}
      <div className={styles.itemBody}>
        <div className={styles.itemHeader}>
          <span className={styles.itemTitle} lang={lang}>
            {item.title}
          </span>
          {hasPrice && (
            <span className={styles.itemPrice}>
              {isZero(item.priceAmount) ? (
                t('pages.listingDetail.catalog.free')
              ) : (
                <PriceInCurrency
                  amount={item.priceAmount}
                  currency={item.currency}
                  locale={locale}
                  size="sm"
                  suffix={basis}
                />
              )}
            </span>
          )}
        </div>
        {item.description && (
          <p className={styles.itemDescription} lang={lang}>
            {item.description}
          </p>
        )}
        {(item.dietaryMarkers?.length > 0 ||
          item.isAvailable === false ||
          item.isPreorderable) && (
          <ul
            className={styles.itemTags}
            aria-label={t('pages.listingDetail.catalog.itemDetails')}
          >
            {item.isAvailable === false && (
              <li className={styles.tagMuted}>
                {t('pages.listingDetail.catalog.unavailable')}
              </li>
            )}
            {item.isPreorderable && item.isAvailable !== false && (
              <li className={styles.tagRequest}>
                {t('pages.listingDetail.catalog.requestable')}
              </li>
            )}
            {(item.dietaryMarkers ?? []).map((marker) => (
              <li key={marker} className={styles.tag}>
                {t(`pages.listingDetail.menu.dietaryMarkers.${marker}`, {
                  defaultValue: marker,
                })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export const offeringItemShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  contentLanguage: PropTypes.string,
  priceAmount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  currency: PropTypes.string,
  pricingBasis: PropTypes.string,
  mediaUrl: PropTypes.string,
  thumbnailUrl: PropTypes.string,
  dietaryMarkers: PropTypes.arrayOf(PropTypes.string),
  isAvailable: PropTypes.bool,
  isPreorderable: PropTypes.bool,
});

OfferingItem.propTypes = {
  item: offeringItemShape.isRequired,
  locale: PropTypes.string.isRequired,
};
