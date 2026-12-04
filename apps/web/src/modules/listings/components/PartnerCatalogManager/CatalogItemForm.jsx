/**
 * CatalogItemForm — Phase B5. One catalog offering: its name and
 * description per language, an optional price (blank = shown without a
 * price, 0 = free — never confused), a pricing basis the listing's category
 * allows, whether guests may request it with a booking (then a price and a
 * per-booking limit), venue-declared food information for food only, a
 * listing photo, and public visibility / availability.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Input,
  Textarea,
  Select,
  Switch,
  Checkbox,
} from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import apiErrorPropType from '../../../../components/ApiErrorAlert/apiErrorPropType.js';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import { CURRENCY_CODES } from '../../constants/currencies.js';
import { DIETARY_MARKERS } from '../../constants/dietaryMarkers.js';
import {
  MENU_ITEM_TITLE_MAX_LENGTH,
  MENU_ITEM_DESCRIPTION_MAX_LENGTH,
} from '../../constants/textLimits.js';
import { validatePriceAmount } from '../../utils/priceAmountValidation.js';
import { OFFERING_TYPES, isQuantityFixed } from '../../utils/listingCatalog.js';
import {
  hasAnyTitle,
  toTranslationFormState,
  toTranslationsPayload,
} from '../../utils/catalogTranslations.js';
import ListingMediaPicker from '../OfferingManagement/ListingMediaPicker.jsx';
import styles from './PartnerCatalogManager.module.scss';

/** The technical ceiling of a per-booking limit (mirrors the API). */
const MAX_QUANTITY_LIMIT = 500;

export default function CatalogItemForm({
  listingId,
  offeringType,
  pricingBases,
  initial = null,
  isSubmitting = false,
  submitLabel,
  onSubmit,
  onCancel,
  serverError = null,
}) {
  const { t } = useTranslation();
  const isEditing = initial !== null;
  const [texts, setTexts] = useState(() =>
    toTranslationFormState(initial?.translations, true),
  );
  const [priceAmount, setPriceAmount] = useState(
    initial?.price_amount != null ? String(initial.price_amount) : '',
  );
  const [currency, setCurrency] = useState(
    initial?.price_currency_code ?? CURRENCY_CODES[0],
  );
  const [pricingBasis, setPricingBasis] = useState(
    initial?.pricing_basis ?? pricingBases[0],
  );
  const [isPreorderable, setIsPreorderable] = useState(
    initial?.is_preorderable ?? false,
  );
  const [maxQuantity, setMaxQuantity] = useState(
    String(initial?.max_quantity_per_booking ?? 1),
  );
  const [dietaryMarkers, setDietaryMarkers] = useState(
    initial?.dietary_markers ?? [],
  );
  const [mediaId, setMediaId] = useState(initial?.media_id ?? null);
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [isAvailable, setIsAvailable] = useState(initial?.is_available ?? true);
  const [priceError, setPriceError] = useState(undefined);
  const isFood = offeringType === OFFERING_TYPES.FOOD_BEVERAGE;
  const quantityFixed = isQuantityFixed(pricingBasis);

  function setText(code, field, value) {
    setTexts((current) => ({
      ...current,
      [code]: { ...current[code], [field]: value },
    }));
  }

  function handleSubmit() {
    const { value: price, error } = validatePriceAmount(priceAmount, t, {
      required: isPreorderable,
    });
    setPriceError(error);
    if (error) return;
    const limit = Math.min(
      MAX_QUANTITY_LIMIT,
      Math.max(1, Math.trunc(Number(maxQuantity) || 1)),
    );
    onSubmit({
      translations: toTranslationsPayload(texts, {
        existing: isEditing ? initial.translations : {},
        withDescription: true,
      }),
      priceAmount: price,
      priceCurrencyCode: price === null ? null : currency,
      pricingBasis,
      isPreorderable,
      maxQuantityPerBooking: isPreorderable && !quantityFixed ? limit : null,
      dietaryMarkers: isFood ? dietaryMarkers : [],
      mediaId,
      isActive,
      isAvailable,
    });
  }

  return (
    <Stack gap="4">
      {SUPPORTED_LOCALES.map((code) => (
        <fieldset key={code} className={styles.languageGroup}>
          <legend className={styles.legend}>
            {t(`partner.listingWizard.contentLocale.${code}`)}
          </legend>
          <Stack gap="2">
            <Input
              label={t('partner.catalog.itemTitle')}
              value={texts[code].title}
              maxLength={MENU_ITEM_TITLE_MAX_LENGTH}
              onChange={(event) => setText(code, 'title', event.target.value)}
            />
            <Textarea
              label={t('partner.catalog.itemDescription')}
              value={texts[code].description}
              maxLength={MENU_ITEM_DESCRIPTION_MAX_LENGTH}
              rows={2}
              onChange={(event) =>
                setText(code, 'description', event.target.value)
              }
            />
          </Stack>
        </fieldset>
      ))}
      <p className={styles.hint}>{t('partner.catalog.translationHint')}</p>

      <Inline gap="4" wrap align="flex-end">
        <Input
          type="number"
          min={0}
          step={0.01}
          label={t('partner.catalog.price')}
          helperText={t('partner.catalog.priceHelp')}
          value={priceAmount}
          error={priceError}
          onChange={(event) => {
            setPriceAmount(event.target.value);
            setPriceError(undefined);
          }}
        />
        <Select
          label={t('partner.listingMenu.priceCurrencyLabel')}
          options={CURRENCY_CODES.map((code) => ({ value: code, label: code }))}
          value={currency}
          onChange={setCurrency}
        />
        <Select
          label={t('partner.catalog.pricingBasis')}
          options={pricingBases.map((basis) => ({
            value: basis,
            label: t(`partner.catalog.bases.${basis}`),
          }))}
          value={pricingBasis}
          onChange={setPricingBasis}
        />
      </Inline>

      <Switch
        checked={isPreorderable}
        onChange={(event) => setIsPreorderable(event.target.checked)}
        label={t('partner.catalog.preorderable')}
      />
      <p className={styles.hint}>
        {isPreorderable
          ? t('partner.catalog.preorderableHelp')
          : t('partner.catalog.displayOnlyHelp')}
      </p>
      {isPreorderable && !quantityFixed && (
        <Input
          type="number"
          min={1}
          max={MAX_QUANTITY_LIMIT}
          label={t('partner.catalog.maxQuantity')}
          helperText={t('partner.catalog.maxQuantityHelp')}
          value={maxQuantity}
          onChange={(event) => setMaxQuantity(event.target.value)}
        />
      )}

      {isFood && (
        <fieldset className={styles.languageGroup}>
          <legend className={styles.legend}>
            {t('partner.listingMenu.dietaryMarkersLabel')}
          </legend>
          <p className={styles.hint}>{t('partner.catalog.dietaryHelp')}</p>
          <Inline gap="4" wrap>
            {DIETARY_MARKERS.map((marker) => (
              <Checkbox
                key={marker}
                checked={dietaryMarkers.includes(marker)}
                onChange={() =>
                  setDietaryMarkers((current) =>
                    current.includes(marker)
                      ? current.filter((code) => code !== marker)
                      : [...current, marker],
                  )
                }
                label={t(`pages.listingDetail.menu.dietaryMarkers.${marker}`)}
              />
            ))}
          </Inline>
        </fieldset>
      )}

      <ListingMediaPicker
        listingId={listingId}
        value={mediaId}
        onChange={setMediaId}
      />
      <Switch
        checked={isActive}
        onChange={(event) => setIsActive(event.target.checked)}
        label={t('partner.catalog.itemVisible')}
      />
      <Switch
        checked={isAvailable}
        onChange={(event) => setIsAvailable(event.target.checked)}
        label={t('partner.catalog.itemAvailable')}
      />
      <ApiErrorAlert error={serverError} />
      <Inline gap="2">
        <Button
          variant="primary"
          size="sm"
          loading={isSubmitting}
          disabled={!hasAnyTitle(texts)}
          onClick={() => handleSubmit()}
        >
          {submitLabel}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('partner.listingWizard.cancel')}
        </Button>
      </Inline>
    </Stack>
  );
}

CatalogItemForm.propTypes = {
  listingId: PropTypes.number.isRequired,
  offeringType: PropTypes.oneOf(Object.values(OFFERING_TYPES)).isRequired,
  pricingBases: PropTypes.arrayOf(PropTypes.string).isRequired,
  // A managed catalog item (`GET /listings/:id/catalog/manage`), when editing.
  // eslint-disable-next-line react/forbid-prop-types
  initial: PropTypes.object,
  isSubmitting: PropTypes.bool,
  submitLabel: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  serverError: apiErrorPropType,
};
