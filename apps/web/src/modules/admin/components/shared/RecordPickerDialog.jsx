/**
 * Finds one record by name and does something with it: whom to make a
 * manager, which company to assign.
 */

import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import FormDialog from './FormDialog.jsx';
import RecordPicker, { recordPickerPropTypes } from './RecordPicker.jsx';
import styles from './RecordPickerDialog.module.scss';

export default function RecordPickerDialog({
  isOpen,
  onClose,
  title,
  description = undefined,
  searchLabel,
  searchPlaceholder = undefined,
  keyword,
  onSearch,
  query,
  options,
  emptyText,
  confirmLabel,
  onConfirm,
}) {
  const [chosenId, setChosenId] = useState(null);
  const [error, setError] = useState(null);
  const [isSending, setIsSending] = useState(false);
  // A choice that the search has since filtered out is no longer made.
  const chosen = options.find(
    (option) => option.id === chosenId && !option.unavailableNote,
  );

  useEffect(() => {
    if (!isOpen) return;
    setChosenId(null);
    setError(null);
  }, [isOpen]);

  const handleConfirm = async () => {
    setError(null);
    setIsSending(true);
    try {
      await onConfirm(chosen);
      onClose();
    } catch (failure) {
      setError(failure);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      submitLabel={confirmLabel}
      onSubmit={handleConfirm}
      isSending={isSending}
      isDisabled={!chosen}
    >
      {description && <p className={styles.description}>{description}</p>}
      <ApiErrorAlert error={error} />
      <RecordPicker
        title={title}
        searchLabel={searchLabel}
        searchPlaceholder={searchPlaceholder}
        keyword={keyword}
        onSearch={onSearch}
        query={query}
        options={options}
        emptyText={emptyText}
        chosenId={chosen?.id}
        onChoose={(option) => setChosenId(option.id)}
      />
    </FormDialog>
  );
}

RecordPickerDialog.propTypes = {
  ...recordPickerPropTypes,
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  description: PropTypes.string,
  confirmLabel: PropTypes.string.isRequired,
  // Rejects when it failed; the dialog then stays open and says why.
  onConfirm: PropTypes.func.isRequired,
};
