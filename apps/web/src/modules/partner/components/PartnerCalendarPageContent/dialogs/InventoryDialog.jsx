/**
 * A calendar dialog that takes units out of the calendar: it says how many
 * nights or days that is, by the unit's own way of counting, and how many
 * units.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import { INT_UNSIGNED_MAX } from '../../../../availability/index.js';
import { describeInventorySpan } from '../inventorySpan.js';
import DateRangeDialog from './DateRangeDialog.jsx';

export default function InventoryDialog({
  bookableUnitType = undefined,
  quantityLabel,
  children,
  ...dialog
}) {
  const { t } = useTranslation();
  const { form, errors, update } = dialog.dateRangeForm;

  const describeDates = (from, to) => {
    const span = describeInventorySpan(bookableUnitType, from, to);
    return t('partner.calendar.blocks.editSpanHint', {
      span: t(`partner.calendar.records.${span.unit}`, { count: span.count }),
    });
  };

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading -- the same dialog, for units
    <DateRangeDialog {...dialog} describeDates={describeDates}>
      <Input
        label={quantityLabel}
        type="number"
        min={1}
        max={INT_UNSIGNED_MAX}
        step={1}
        required
        value={form.quantity}
        error={errors.quantity}
        onChange={(event) => update({ quantity: event.target.value })}
      />
      {children}
    </DateRangeDialog>
  );
}

InventoryDialog.propTypes = {
  bookableUnitType: PropTypes.string,
  quantityLabel: PropTypes.string.isRequired,
  dateRangeForm: PropTypes.shape({
    form: PropTypes.shape({ quantity: PropTypes.string.isRequired }).isRequired,
    errors: PropTypes.shape({ quantity: PropTypes.string }).isRequired,
    update: PropTypes.func.isRequired,
  }).isRequired,
  children: PropTypes.node.isRequired,
};
