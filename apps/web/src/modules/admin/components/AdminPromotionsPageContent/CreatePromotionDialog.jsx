/**
 * Promotes a listing on Home, in its category, or in both. Prices come
 * from the catalogue; only a custom period asks for its last day.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  Checkbox,
  Input,
  Textarea,
} from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import {
  PLACEMENT_CODES,
  useCreateAdvertisementMutation,
  usePlacementCatalogQuery,
} from '../../../advertising/index.js';
import { useCategoriesQuery } from '../../../search/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import AdminDateField from '../shared/AdminDateField.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import FormDialog from '../shared/FormDialog.jsx';
import ChosenListing from './ChosenListing.jsx';
import {
  BOTH_PLACEMENTS,
  createEmptyForm,
  isComplete,
  needsCategory,
  needsEndDate,
  offeredProducts,
  placementsOf,
  toRequest,
} from './promotionForm.js';
import PromotionErrorAlert from './PromotionErrorAlert.jsx';

const PREFIX = 'admin.promotions.create';
const MAX_PRIORITY = 1000;
const MAX_NOTE_LENGTH = 500;
const PRODUCT_LABELS = {
  [PLACEMENT_CODES.HOME]: 'homeProductLabel',
  [PLACEMENT_CODES.CATEGORY]: 'categoryProductLabel',
};

export default function CreatePromotionDialog({
  initialListing = null,
  onClose,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { showToast } = useToast();
  const { formatAmount, formatNumber } = useAdminFormat();
  const catalogQuery = usePlacementCatalogQuery();
  const categoriesQuery = useCategoriesQuery({ locale });
  const createMutation = useCreateAdvertisementMutation();
  const [listing, setListing] = useState(initialListing);
  const listingQuery = useAdminListingDetailQuery(listing?.id);
  const [form, setForm] = useState(createEmptyForm);
  const [error, setError] = useState(null);
  const [isHalfDone, setIsHalfDone] = useState(false);
  const change = (fields) => setForm((current) => ({ ...current, ...fields }));

  const catalog = catalogQuery.data ?? [];
  // A listing is promoted only in a category it belongs to.
  const ownCategoryIds = listingQuery.data?.category_ids;
  const categories = (categoriesQuery.data ?? []).filter(
    ({ id }) => !ownCategoryIds || ownCategoryIds.includes(id),
  );

  const describeProduct = (product) =>
    t(
      `${PREFIX}.${product.duration_days === null ? 'productCustomLabel' : 'productDurationLabel'}`,
      {
        days: formatNumber(product.duration_days),
        price: formatAmount(product.price_amount, product.currency_code),
      },
    );

  const handleSubmit = async () => {
    setError(null);
    const placements = placementsOf(form);
    let saved = 0;
    try {
      // One after another: the second must not start if the first fails.
      for (; saved < placements.length; saved += 1) {
        // eslint-disable-next-line no-await-in-loop -- see above
        await createMutation.mutateAsync(
          toRequest(catalog, form, placements[saved], listing.id),
        );
      }
      showToast(t(`${PREFIX}.success`), { variant: 'success' });
      onClose();
    } catch (failure) {
      setError(failure);
      if (saved > 0) {
        // The first promotion exists: another try makes only the second.
        change({ placementCode: placements[saved] });
        setIsHalfDone(true);
      }
    }
  };

  return (
    <FormDialog
      onClose={onClose}
      title={t(`${PREFIX}.title`)}
      submitLabel={t(`${PREFIX}.submitAction`)}
      onSubmit={handleSubmit}
      isSending={createMutation.isPending}
      isDisabled={!listing || !isComplete(catalog, form)}
    >
      {isHalfDone && (
        <Alert variant="info" title={t(`${PREFIX}.homeCreated`)} />
      )}
      <PromotionErrorAlert error={error} />
      <ChosenListing
        listing={listing}
        onChoose={(chosen) => {
          setListing(chosen);
          change({ categoryId: '' });
        }}
      />
      <AdminFilterSelect
        label={t(`${PREFIX}.placementLabel`)}
        options={[
          ...Object.values(PLACEMENT_CODES).map((code) => ({
            value: code,
            label: t(`advertising.placements.${code}`),
          })),
          { value: BOTH_PLACEMENTS, label: t(`${PREFIX}.bothPlacementsLabel`) },
        ]}
        value={form.placementCode}
        onChange={(placementCode) => change({ placementCode, productIds: {} })}
      />
      {needsCategory(form) && (
        <AdminFilterSelect
          label={t(`${PREFIX}.categoryLabel`)}
          options={categories.map(({ id, name }) => ({
            value: String(id),
            label: name,
          }))}
          value={form.categoryId}
          onChange={(categoryId) => change({ categoryId })}
        />
      )}
      {placementsOf(form).map((code, _index, all) => (
        <AdminFilterSelect
          key={code}
          label={t(
            `${PREFIX}.${all.length > 1 ? PRODUCT_LABELS[code] : 'productLabel'}`,
          )}
          options={offeredProducts(catalog, form, code).map((product) => ({
            value: String(product.id),
            label: describeProduct(product),
          }))}
          value={form.productIds[code] ?? ''}
          onChange={(productId) =>
            change({ productIds: { ...form.productIds, [code]: productId } })
          }
        />
      ))}
      <AdminDateField
        label={t(`${PREFIX}.startDateLabel`)}
        value={form.startDate}
        minDate={getBusinessToday()}
        onChange={(startDate) => change({ startDate, endDate: '' })}
      />
      {needsEndDate(catalog, form) && (
        <AdminDateField
          label={t(`${PREFIX}.endDateLabel`)}
          value={form.endDate}
          minDate={form.startDate}
          onChange={(endDate) => change({ endDate })}
        />
      )}
      <Input
        label={t(`${PREFIX}.priorityLabel`)}
        type="number"
        min="0"
        max={MAX_PRIORITY}
        value={form.displayPriority}
        placeholder="0"
        onChange={(event) => change({ displayPriority: event.target.value })}
      />
      <Checkbox
        label={t(`${PREFIX}.markPaidNowLabel`)}
        checked={form.markPaidNow}
        onChange={(event) => change({ markPaidNow: event.target.checked })}
      />
      <Textarea
        label={t(`${PREFIX}.noteLabel`)}
        value={form.note}
        maxLength={MAX_NOTE_LENGTH}
        onChange={(event) => change({ note: event.target.value })}
      />
    </FormDialog>
  );
}

CreatePromotionDialog.propTypes = {
  // The listing the page is already about.
  initialListing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
  }),
  onClose: PropTypes.func.isRequired,
};
