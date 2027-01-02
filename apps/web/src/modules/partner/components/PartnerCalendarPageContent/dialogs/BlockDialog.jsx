/**
 * Takes a number of units out of the calendar for a while, or changes a
 * block made before (`POST` and `PATCH /availability/blocks`). The server
 * swaps the old dates for the new ones in one step, so a refused change
 * leaves the block exactly as it was.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Textarea } from '@desavii/ui/components/form-controls';
import FilterSelect from '../../../../../components/workspace/FilterSelect.jsx';
import {
  BLOCK_REASON_CODES,
  INVENTORY_TEXT_MAX_LENGTH,
  useCreateInventoryBlockMutation,
  useUpdateInventoryBlockMutation,
} from '../../../../availability/index.js';
import validateQuantity from '../inventoryQuantity.js';
import InventoryDialog from './InventoryDialog.jsx';
import useDateRangeForm from './useDateRangeForm.js';

const PREFIX = 'partner.calendar.blocks';
const [DEFAULT_REASON] = BLOCK_REASON_CODES;

const toForm = ({ block, dates }) =>
  block
    ? {
        from: block.date_from,
        to: block.date_to,
        quantity: String(block.quantity),
        reasonCode: block.reason_code,
        notes: block.notes ?? '',
      }
    : { ...dates, quantity: '1', reasonCode: DEFAULT_REASON, notes: '' };

export default function BlockDialog({
  listingId,
  unit,
  block = undefined,
  dates = undefined,
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const create = useCreateInventoryBlockMutation(listingId);
  const change = useUpdateInventoryBlockMutation(listingId);
  const dateRangeForm = useDateRangeForm({
    initialForm: toForm({ block, dates }),
    validate: ({ quantity, reasonCode, notes }) => {
      const checked = validateQuantity(quantity, t);
      return {
        errors: checked.error ? { quantity: checked.error } : {},
        values: {
          quantity: checked.value,
          reasonCode,
          notes: notes.trim() || undefined,
        },
      };
    },
    save: (payload) =>
      block
        ? change.mutateAsync({ id: block.id, ...payload })
        : create.mutateAsync({ unitId: unit.id, ...payload }),
    onSaved: () => onSaved(t(`${PREFIX}.${block ? 'edit' : 'create'}Success`)),
  });
  const { form, update } = dateRangeForm;

  return (
    <InventoryDialog
      title={t(`${PREFIX}.${block ? 'editTitle' : 'createTitle'}`)}
      submitLabel={t(`${PREFIX}.${block ? 'editSave' : 'blockAction'}`)}
      onClose={onClose}
      isSending={create.isPending || change.isPending}
      dateRangeForm={dateRangeForm}
      bookableUnitType={unit.bookable_unit_type}
      quantityLabel={t(`${PREFIX}.quantityLabel`)}
    >
      <FilterSelect
        label={t(`${PREFIX}.reasonLabel`)}
        options={BLOCK_REASON_CODES.map((code) => ({
          value: code,
          label: t(`${PREFIX}.reasonCodes.${code}`),
        }))}
        value={form.reasonCode}
        onChange={(reasonCode) => update({ reasonCode })}
      />
      <Textarea
        label={t(`${PREFIX}.notesLabel`)}
        value={form.notes}
        maxLength={INVENTORY_TEXT_MAX_LENGTH.blockNotes}
        onChange={(event) => update({ notes: event.target.value })}
      />
    </InventoryDialog>
  );
}

BlockDialog.propTypes = {
  listingId: PropTypes.number.isRequired,
  unit: PropTypes.shape({
    id: PropTypes.number.isRequired,
    bookable_unit_type: PropTypes.string,
  }).isRequired,
  // The block to change; without one, a new block for `dates`.
  block: PropTypes.shape({
    id: PropTypes.number.isRequired,
    date_from: PropTypes.string.isRequired,
    date_to: PropTypes.string.isRequired,
    quantity: PropTypes.number.isRequired,
    reason_code: PropTypes.string.isRequired,
    notes: PropTypes.string,
  }),
  dates: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }),
  onClose: PropTypes.func.isRequired,
  // Given the message to show.
  onSaved: PropTypes.func.isRequired,
};
