/**
 * Writes down a reservation made elsewhere — by phone, at the desk, on
 * another site — so that its units are not sold here too.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input, Textarea } from '@desavii/ui/components/form-controls';
import FilterSelect from '../../../../../components/workspace/FilterSelect.jsx';
import {
  EXTERNAL_RESERVATION_SOURCE_CODES,
  INVENTORY_TEXT_MAX_LENGTH,
  useCreateExternalReservationMutation,
} from '../../../../availability/index.js';
import validateQuantity from '../inventoryQuantity.js';
import InventoryDialog from './InventoryDialog.jsx';
import useDateRangeForm from './useDateRangeForm.js';

const PREFIX = 'partner.calendar.external';
const [DEFAULT_SOURCE] = EXTERNAL_RESERVATION_SOURCE_CODES;
// The optional texts of one line, with their labels.
const TEXT_FIELDS = [
  ['guestName', 'guestNameLabel'],
  ['guestPhone', 'guestPhoneLabel'],
  ['externalReference', 'referenceLabel'],
];

export default function ExternalReservationDialog({
  listingId,
  unit,
  dates,
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const create = useCreateExternalReservationMutation(listingId);
  const dateRangeForm = useDateRangeForm({
    initialForm: {
      ...dates,
      quantity: '1',
      sourceCode: DEFAULT_SOURCE,
      guestName: '',
      guestPhone: '',
      externalReference: '',
      notes: '',
    },
    validate: ({ from, to, quantity, sourceCode, ...texts }) => {
      const checked = validateQuantity(quantity, t);
      return {
        errors: checked.error ? { quantity: checked.error } : {},
        values: {
          quantity: checked.value,
          sourceCode,
          ...Object.fromEntries(
            Object.entries(texts).map(([field, text]) => [
              field,
              text.trim() || undefined,
            ]),
          ),
        },
      };
    },
    save: (payload) => create.mutateAsync({ unitId: unit.id, ...payload }),
    onSaved: () => onSaved(t(`${PREFIX}.createSuccess`)),
  });
  const { form, errors, update } = dateRangeForm;

  return (
    <InventoryDialog
      title={t(`${PREFIX}.createTitle`)}
      submitLabel={t(`${PREFIX}.recordAction`)}
      onClose={onClose}
      isSending={create.isPending}
      dateRangeForm={dateRangeForm}
      bookableUnitType={unit.bookable_unit_type}
      quantityLabel={t(`${PREFIX}.quantityLabel`)}
    >
      <FilterSelect
        label={t(`${PREFIX}.sourceLabel`)}
        options={EXTERNAL_RESERVATION_SOURCE_CODES.map((code) => ({
          value: code,
          label: t(`${PREFIX}.sourceCodes.${code}`),
        }))}
        value={form.sourceCode}
        onChange={(sourceCode) => update({ sourceCode })}
      />
      {TEXT_FIELDS.map(([field, labelKey]) => (
        <Input
          key={field}
          label={t(`${PREFIX}.${labelKey}`)}
          value={form[field]}
          error={errors[field]}
          maxLength={INVENTORY_TEXT_MAX_LENGTH[field]}
          onChange={(event) => update({ [field]: event.target.value })}
        />
      ))}
      <Textarea
        label={t('partner.calendar.blocks.notesLabel')}
        value={form.notes}
        maxLength={INVENTORY_TEXT_MAX_LENGTH.externalNotes}
        onChange={(event) => update({ notes: event.target.value })}
      />
    </InventoryDialog>
  );
}

ExternalReservationDialog.propTypes = {
  listingId: PropTypes.number.isRequired,
  unit: PropTypes.shape({
    id: PropTypes.number.isRequired,
    bookable_unit_type: PropTypes.string,
  }).isRequired,
  dates: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  // Given the message to show.
  onSaved: PropTypes.func.isRequired,
};
