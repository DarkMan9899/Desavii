/**
 * CatalogItemRow — Phase B5. One offering in the Partner catalog editor:
 * its name, photo, price and basis, and plain-language status tags (shown
 * or hidden, available or paused, requestable with a booking or display
 * only, which languages it is written in).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button, Badge } from '@desavii/ui/components/primitives';
import { Inline } from '@desavii/ui/components/layout';
import { PriceTag } from '@desavii/ui/components/data-display';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import { pickEditorText } from '../../utils/catalogTranslations.js';
import { isQuantityFixed } from '../../utils/listingCatalog.js';
import styles from './PartnerCatalogManager.module.scss';

/**
 * Whether guests can request the item, and how many. A basis that already
 * counts people or the booking (per person, per person per night, per
 * booking) is requested once and scaled by the booking — no "up to".
 */
function requestLabel(t, item) {
  if (!item.is_preorderable) return t('partner.catalog.displayOnlyTag');
  if (isQuantityFixed(item.pricing_basis)) {
    return t('partner.catalog.requestableFixedTag');
  }
  return t('partner.catalog.requestableTag', {
    count: item.max_quantity_per_booking ?? 1,
  });
}

export default function CatalogItemRow({ item, onEdit, onDelete, reorder }) {
  const { t, i18n } = useTranslation();
  const text = pickEditorText(item.translations, i18n.language);
  const title = text?.title ?? '';
  const hasPrice = item.price_amount !== null;

  return (
    <li className={styles.itemRow}>
      {item.media_url && (
        <img
          className={styles.thumb}
          src={item.media_thumbnail_url ?? item.media_url}
          alt=""
          width={64}
          height={48}
          loading="lazy"
          decoding="async"
        />
      )}
      <div className={styles.itemMain}>
        <div className={styles.itemLine}>
          <strong className={styles.itemName}>{title}</strong>
          {hasPrice && Number(item.price_amount) === 0 && (
            <span>{t('pages.listingDetail.catalog.free')}</span>
          )}
          {hasPrice && Number(item.price_amount) !== 0 && (
            // The price exactly as authored, in its own currency — never a
            // visitor display-currency conversion.
            <PriceTag
              amount={Number(item.price_amount)}
              currencyCode={item.price_currency_code}
              locale={i18n.language}
              size="sm"
              suffix={
                item.pricing_basis === 'PER_ITEM'
                  ? undefined
                  : t(`pages.listingDetail.catalog.basis.${item.pricing_basis}`)
              }
            />
          )}
        </div>
        <Inline gap="1" wrap>
          {!item.is_active && (
            <Badge
              variant="warning"
              size="sm"
              label={t('partner.catalog.hidden')}
            />
          )}
          {!item.is_available && (
            <Badge
              variant="warning"
              size="sm"
              label={t('partner.catalog.paused')}
            />
          )}
          <Badge variant="neutral" size="sm" label={requestLabel(t, item)} />
          {SUPPORTED_LOCALES.filter((code) => !item.translations[code]).map(
            (code) => (
              <Badge
                key={code}
                variant="neutral"
                size="sm"
                label={t('partner.catalog.missingLanguage', {
                  language: code.toUpperCase(),
                })}
              />
            ),
          )}
        </Inline>
        <Inline gap="2" align="center" wrap>
          <Button variant="ghost" size="sm" onClick={onEdit}>
            {t('partner.listingMenu.editAction')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete}>
            {t('partner.listingMenu.deleteAction')}
          </Button>
          {reorder}
        </Inline>
      </div>
    </li>
  );
}

CatalogItemRow.propTypes = {
  // A managed catalog item (`GET /listings/:id/catalog/manage`).
  // eslint-disable-next-line react/forbid-prop-types
  item: PropTypes.object.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  reorder: PropTypes.node.isRequired,
};
