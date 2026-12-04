/**
 * ItemForm — Pass 6 (Partner Menu Authoring). Title/description/price/
 * currency/dietary markers, plus an edit-only active toggle (same
 * "isActive doesn't exist yet at creation" rule `MenuForm.jsx` already
 * follows — `createItemSchema` has no `isActive` field, only
 * `updateItemSchema` does).
 *
 * Phase B5: a dish photo is chosen from the listing's own photos
 * (`ListingMediaPicker`); when editing, an emptied description and "No
 * photo" are sent as `null`, which the API now clears.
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
import { CURRENCY_CODES } from '../../constants/currencies.js';
import { DIETARY_MARKERS } from '../../constants/dietaryMarkers.js';
import ListingMediaPicker from '../OfferingManagement/ListingMediaPicker.jsx';
import {
  MENU_ITEM_TITLE_MAX_LENGTH,
  MENU_ITEM_DESCRIPTION_MAX_LENGTH,
} from '../../constants/textLimits.js';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import apiErrorPropType from '../../../../components/ApiErrorAlert/apiErrorPropType.js';
import useApiFieldErrors from '../../../../hooks/useApiFieldErrors.js';
import { validatePriceAmount } from '../../utils/priceAmountValidation.js';

const INLINE_API_PATHS = [
  'title',
  'description',
  'priceAmount',
  'priceCurrencyCode',
];

export default function ItemForm({
  listingId,
  initialValues = {},
  isEditing = false,
  isSubmitting = false,
  submitLabel,
  onSubmit,
  onCancel = undefined,
  serverError = null,
}) {
  const { t } = useTranslation();
  const { fieldError, clearFieldError } = useApiFieldErrors(serverError);
  const [title, setTitle] = useState(initialValues.title ?? '');
  const [description, setDescription] = useState(
    initialValues.description ?? '',
  );
  const [priceAmount, setPriceAmount] = useState(
    initialValues.priceAmount != null ? String(initialValues.priceAmount) : '',
  );
  const [priceCurrencyCode, setPriceCurrencyCode] = useState(
    initialValues.priceCurrencyCode ?? CURRENCY_CODES[0],
  );
  const [dietaryMarkers, setDietaryMarkers] = useState(
    initialValues.dietaryMarkers ?? [],
  );
  const [isActive, setIsActive] = useState(initialValues.isActive ?? true);
  const [mediaId, setMediaId] = useState(initialValues.mediaId ?? null);
  // Step L4.1 (brief §8, §15-16, §22-23) — the price field's own
  // client-side validation error, shown immediately next to the field.
  const [priceError, setPriceError] = useState(undefined);

  const titleMissing = title.trim() === '';

  function toggleMarker(marker) {
    setDietaryMarkers((current) =>
      current.includes(marker)
        ? current.filter((code) => code !== marker)
        : [...current, marker],
    );
  }

  function handleSubmit() {
    const { value: parsedPrice, error: priceValidationError } =
      validatePriceAmount(priceAmount, t);
    setPriceError(priceValidationError);
    if (priceValidationError) return;

    const trimmedDescription = description.trim();
    // Editing: an emptied description / "No photo" clears (null); creating:
    // nothing is sent for an empty field.
    const emptyValue = isEditing ? null : undefined;
    onSubmit({
      title: title.trim(),
      description: trimmedDescription === '' ? emptyValue : trimmedDescription,
      priceAmount: parsedPrice,
      priceCurrencyCode,
      dietaryMarkers,
      mediaId: mediaId ?? emptyValue,
      ...(isEditing ? { isActive } : {}),
    });
  }

  return (
    <Stack gap="3">
      <Input
        label={t('partner.listingMenu.itemTitleLabel')}
        placeholder={t('partner.listingMenu.itemTitlePlaceholder')}
        value={title}
        maxLength={MENU_ITEM_TITLE_MAX_LENGTH}
        error={fieldError('title')}
        onChange={(event) => {
          setTitle(event.target.value);
          clearFieldError('title');
        }}
        required
      />
      <Textarea
        label={t('partner.listingMenu.itemDescriptionLabel')}
        value={description}
        maxLength={MENU_ITEM_DESCRIPTION_MAX_LENGTH}
        error={fieldError('description')}
        onChange={(event) => {
          setDescription(event.target.value);
          clearFieldError('description');
        }}
        rows={2}
      />
      <Inline gap="4" wrap align="flex-end">
        <Input
          type="number"
          min={0}
          step={0.01}
          label={t('partner.listingMenu.priceAmountLabel')}
          value={priceAmount}
          error={priceError ?? fieldError('priceAmount')}
          onChange={(event) => {
            setPriceAmount(event.target.value);
            setPriceError(undefined);
            clearFieldError('priceAmount');
          }}
          required
        />
        <Select
          label={t('partner.listingMenu.priceCurrencyLabel')}
          options={CURRENCY_CODES.map((code) => ({ value: code, label: code }))}
          value={priceCurrencyCode}
          error={fieldError('priceCurrencyCode')}
          onChange={(value) => {
            setPriceCurrencyCode(value);
            clearFieldError('priceCurrencyCode');
          }}
        />
      </Inline>
      <Stack gap="2">
        <span>{t('partner.listingMenu.dietaryMarkersLabel')}</span>
        <Inline gap="4" wrap>
          {DIETARY_MARKERS.map((marker) => (
            <Checkbox
              key={marker}
              checked={dietaryMarkers.includes(marker)}
              onChange={() => toggleMarker(marker)}
              label={t(`pages.listingDetail.menu.dietaryMarkers.${marker}`)}
            />
          ))}
        </Inline>
      </Stack>
      <ListingMediaPicker
        listingId={listingId}
        value={mediaId}
        onChange={setMediaId}
      />
      {isEditing && (
        <Switch
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          label={t('partner.listingMenu.itemActiveLabel')}
        />
      )}
      <ApiErrorAlert
        error={serverError}
        inlinePaths={INLINE_API_PATHS}
        fieldLabels={{
          dietaryMarkers: t('partner.listingMenu.dietaryMarkersLabel'),
        }}
      />
      <Inline gap="2">
        <Button
          variant="primary"
          size="sm"
          loading={isSubmitting}
          disabled={titleMissing}
          onClick={() => handleSubmit()}
        >
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {t('partner.listingWizard.cancel')}
          </Button>
        )}
      </Inline>
    </Stack>
  );
}

ItemForm.propTypes = {
  listingId: PropTypes.number.isRequired,
  initialValues: PropTypes.shape({
    title: PropTypes.string,
    description: PropTypes.string,
    priceAmount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    priceCurrencyCode: PropTypes.string,
    dietaryMarkers: PropTypes.arrayOf(PropTypes.string),
    mediaId: PropTypes.number,
    isActive: PropTypes.bool,
  }),
  isEditing: PropTypes.bool,
  isSubmitting: PropTypes.bool,
  submitLabel: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
  serverError: apiErrorPropType,
};
