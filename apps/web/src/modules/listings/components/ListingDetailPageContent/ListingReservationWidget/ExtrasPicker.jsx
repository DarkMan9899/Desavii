/**
 * ExtrasPicker — Phase B5: choosing optional extras from the listing's own
 * catalog inside the booking panel (a dialog on desktop, a step of the
 * booking sheet on mobile — exactly where a restaurant's dishes are
 * chosen). Each item shows its price and basis and, once chosen, what it
 * comes to for this booking ("3 nights × 2 people"). An item counted per
 * person or per booking is a simple add/remove; a countable one uses a
 * stepper up to the partner's limit. The footer keeps the count and the
 * estimate in view with the one truthful line: requested, paid at the
 * venue, confirmed by the partner — nothing is charged now.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { Checkbox } from '@desavii/ui/components/form-controls';
import PriceInCurrency from '../../../../../components/Money/PriceInCurrency.jsx';
import QuantityStepper from './QuantityStepper.jsx';
import {
  isQuantityFixed,
  maxExtraQuantity,
} from '../../../utils/listingCatalog.js';
import styles from './MenuPreorder.module.scss';

function basisSuffix(t, basis) {
  return basis === 'PER_ITEM'
    ? undefined
    : t(`pages.listingDetail.catalog.basis.${basis}`);
}

export default function ExtrasPicker({
  sections,
  quantities,
  selection,
  locale,
  onChangeQuantity,
  onDone,
  onClear,
  headingLevel = 3,
  needsBookingDetails = false,
}) {
  const { t } = useTranslation();
  const SectionHeading = `h${headingLevel}`;
  const lineById = new Map(
    selection.lines.map((line) => [line.catalogItemId, line]),
  );
  const isMixedCurrency =
    selection.lines.length > 0 && !selection.subtotalAmount;

  return (
    <div className={styles.picker}>
      <p className={styles.intro}>
        {t('pages.listingDetail.reservation.extras.intro')}
      </p>
      {/* Per-night, per-person and per-day extras need the booking's dates
          and party before they can be priced, so they appear afterwards. */}
      {needsBookingDetails && (
        <p className={styles.intro}>
          {t('pages.listingDetail.reservation.extras.needsDetails')}
        </p>
      )}
      <div className={styles.sections}>
        {sections.map((section) => (
          <section key={section.id} aria-label={section.title}>
            <SectionHeading className={styles.sectionTitle}>
              {section.title}
            </SectionHeading>
            <ul className={styles.dishList}>
              {section.items.map((item) => {
                const quantity = quantities[item.id] ?? 0;
                const line = lineById.get(item.id);
                // Requested once (or at most once): a labelled checkbox,
                // stacked under the name so a phone keeps both readable.
                const isToggle =
                  isQuantityFixed(item.pricing_basis) ||
                  maxExtraQuantity(item) === 1;
                return (
                  <li
                    key={item.id}
                    className={
                      isToggle
                        ? `${styles.dish} ${styles.dishToggle}`
                        : styles.dish
                    }
                  >
                    <div className={styles.dishText}>
                      <span className={styles.dishTitle}>{item.title}</span>
                      {item.description && (
                        <span className={styles.dishDescription}>
                          {item.description}
                        </span>
                      )}
                      <span className={styles.dishPrice}>
                        <PriceInCurrency
                          amount={item.price_amount}
                          currency={item.price_currency_code}
                          locale={locale}
                          size="sm"
                          suffix={basisSuffix(t, item.pricing_basis)}
                        />
                      </span>
                      {line && line.multiplier > 1 && (
                        <span className={styles.dishDescription}>
                          {t(
                            'pages.listingDetail.reservation.extras.lineEstimate',
                            {
                              multiplier: line.multiplier,
                              basis: basisSuffix(t, item.pricing_basis) ?? '',
                            },
                          )}
                        </span>
                      )}
                    </div>
                    {isToggle ? (
                      <Checkbox
                        checked={quantity > 0}
                        onChange={(event) =>
                          onChangeQuantity(
                            item.id,
                            event.target.checked ? 1 : 0,
                          )
                        }
                        label={t('pages.listingDetail.reservation.extras.add', {
                          title: item.title,
                        })}
                      />
                    ) : (
                      <QuantityStepper
                        compact
                        label={item.title}
                        value={quantity}
                        min={0}
                        max={maxExtraQuantity(item)}
                        onChange={(next) => onChangeQuantity(item.id, next)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className={styles.footer}>
        <div className={styles.footerTotals} aria-live="polite">
          <span className={styles.footerCount}>
            {t('pages.listingDetail.reservation.extras.count', {
              count: selection.lines.length,
            })}
          </span>
          {selection.subtotalAmount && (
            <PriceInCurrency
              amount={selection.subtotalAmount}
              currency={selection.currency}
              locale={locale}
              size="md"
            />
          )}
        </div>
        {isMixedCurrency && (
          <p className={styles.limit} role="status">
            {t('pages.listingDetail.reservation.extras.mixedCurrency')}
          </p>
        )}
        <p className={styles.payNote}>
          {t('pages.listingDetail.reservation.extras.payAtVenue')}
        </p>
        <div className={styles.footerActions}>
          {selection.lines.length > 0 && (
            <Button variant="ghost" onClick={onClear}>
              {t('pages.listingDetail.reservation.extras.clear')}
            </Button>
          )}
          <Button variant="primary" onClick={onDone}>
            {t('pages.listingDetail.reservation.preorder.done')}
          </Button>
        </div>
      </div>
    </div>
  );
}

const lineShape = PropTypes.shape({
  catalogItemId: PropTypes.number.isRequired,
  quantity: PropTypes.number.isRequired,
  multiplier: PropTypes.number.isRequired,
});

ExtrasPicker.propTypes = {
  sections: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      title: PropTypes.string.isRequired,
      items: PropTypes.arrayOf(
        PropTypes.shape({
          id: PropTypes.number.isRequired,
          title: PropTypes.string.isRequired,
          description: PropTypes.string,
          price_amount: PropTypes.string.isRequired,
          price_currency_code: PropTypes.string.isRequired,
          pricing_basis: PropTypes.string.isRequired,
          max_quantity_per_booking: PropTypes.number,
        }),
      ).isRequired,
    }),
  ).isRequired,
  quantities: PropTypes.objectOf(PropTypes.number).isRequired,
  selection: PropTypes.shape({
    lines: PropTypes.arrayOf(lineShape).isRequired,
    subtotalAmount: PropTypes.string,
    currency: PropTypes.string,
  }).isRequired,
  locale: PropTypes.string.isRequired,
  onChangeQuantity: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
  onClear: PropTypes.func.isRequired,
  headingLevel: PropTypes.oneOf([3, 4]),
  needsBookingDetails: PropTypes.bool,
};
