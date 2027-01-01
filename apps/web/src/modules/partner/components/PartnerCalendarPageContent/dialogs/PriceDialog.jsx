/**
 * A price of its own for each of the chosen dates, instead of the unit's
 * usual one: a season, a holiday, a quiet week. The currency is the usual
 * price's, because a stay across dates in two currencies cannot be booked.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import FilterSelect from '../../../../../components/workspace/FilterSelect.jsx';
import useWorkspaceFormat from '../../../../../hooks/useWorkspaceFormat.js';
import { SUPPORTED_CURRENCIES } from '../../../../../utils/currencyPolicy.js';
import {
  useSetAvailabilityMutation,
  validatePriceAmount,
} from '../../../../listings/index.js';
import { daysBetween } from '../inventorySpan.js';
import DateRangeDialog from './DateRangeDialog.jsx';
import useDateRangeForm from './useDateRangeForm.js';

const PREFIX = 'partner.calendar.price';
const FIELD_OF = {
  priceOverrideAmount: 'amount',
  priceOverrideCurrency: 'currency',
};

export default function PriceDialog({
  listingId,
  unit,
  usualPrice,
  dates,
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const { formatAmount } = useWorkspaceFormat();
  const setAvailability = useSetAvailabilityMutation(listingId);

  function findPriceError(amount) {
    const { value, error } = validatePriceAmount(amount, t);
    if (error) return error;
    return value === 0
      ? t('partner.listingWizard.availability.basePriceAmountNotPositive')
      : undefined;
  }

  const dateRangeForm = useDateRangeForm({
    initialForm: {
      ...dates,
      amount: '',
      currency: usualPrice.currency ?? SUPPORTED_CURRENCIES[0],
    },
    validate: ({ amount, currency }) => {
      const error = findPriceError(amount);
      return {
        errors: error ? { amount: error } : {},
        values: {
          unitId: unit.id,
          priceOverrideAmount: Number(amount),
          priceOverrideCurrency: currency,
        },
      };
    },
    save: (payload) => setAvailability.mutateAsync(payload),
    onSaved: () => onSaved(t(`${PREFIX}.saveSuccess`)),
    fieldOf: FIELD_OF,
  });
  const { form, errors, update } = dateRangeForm;

  return (
    <DateRangeDialog
      title={t(`${PREFIX}.title`)}
      submitLabel={t(`${PREFIX}.save`)}
      onClose={onClose}
      isSending={setAvailability.isPending}
      dateRangeForm={dateRangeForm}
      describeDates={(from, to) =>
        t(`${PREFIX}.datesHint`, { count: daysBetween(from, to) + 1 })
      }
    >
      <Input
        label={t(`${PREFIX}.amountLabel`, { currency: form.currency })}
        helperText={
          usualPrice.amount
            ? t(`${PREFIX}.usual`, {
                price: formatAmount(usualPrice.amount, usualPrice.currency),
              })
            : undefined
        }
        inputMode="decimal"
        required
        value={form.amount}
        error={errors.amount}
        onChange={(event) => update({ amount: event.target.value })}
      />
      {!usualPrice.currency && (
        <FilterSelect
          label={t('partner.listingWizard.availability.basePriceCurrency')}
          options={SUPPORTED_CURRENCIES.map((code) => ({
            value: code,
            label: code,
          }))}
          value={form.currency}
          onChange={(currency) => update({ currency })}
        />
      )}
    </DateRangeDialog>
  );
}

PriceDialog.propTypes = {
  listingId: PropTypes.number.isRequired,
  unit: PropTypes.shape({ id: PropTypes.number.isRequired }).isRequired,
  usualPrice: PropTypes.shape({
    amount: PropTypes.string,
    currency: PropTypes.string,
  }).isRequired,
  dates: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  // Given the message to show.
  onSaved: PropTypes.func.isRequired,
};
