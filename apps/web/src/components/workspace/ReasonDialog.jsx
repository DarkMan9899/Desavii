/**
 * Asks why before a decision that needs an explanation. The dialog closes
 * only when the decision went through: after a failure it stays open with
 * the typed reason and says what went wrong.
 */

import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Textarea } from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ApiErrorAlert from '../ApiErrorAlert/ApiErrorAlert.jsx';
import FormDialog from './FormDialog.jsx';
import styles from './ReasonDialog.module.scss';

export default function ReasonDialog({
  isOpen,
  onClose,
  title,
  description = undefined,
  reasonLabel,
  placeholder = undefined,
  helperText = undefined,
  requiredMessage = undefined,
  maxLength = undefined,
  confirmLabel,
  isDestructive = false,
  getErrorTitle = undefined,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const [error, setError] = useState(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    setIsMissing(false);
    setError(null);
  }, [isOpen]);

  const handleConfirm = async () => {
    if (requiredMessage && reason.trim() === '') {
      setIsMissing(true);
      return;
    }
    setError(null);
    setIsSending(true);
    try {
      await onConfirm(reason.trim());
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
      isDestructive={isDestructive}
    >
      {description && <p className={styles.description}>{description}</p>}
      {error && getErrorTitle ? (
        <Alert variant="danger" title={getErrorTitle(error)} />
      ) : (
        <ApiErrorAlert error={error} />
      )}
      <Textarea
        label={reasonLabel}
        placeholder={placeholder}
        helperText={helperText}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setIsMissing(false);
        }}
        error={isMissing ? requiredMessage : undefined}
        required={Boolean(requiredMessage)}
        maxLength={maxLength}
      />
    </FormDialog>
  );
}

ReasonDialog.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  reasonLabel: PropTypes.string.isRequired,
  placeholder: PropTypes.string,
  helperText: PropTypes.string,
  // Makes the reason required: what to say when it is missing.
  requiredMessage: PropTypes.string,
  maxLength: PropTypes.number,
  confirmLabel: PropTypes.string.isRequired,
  isDestructive: PropTypes.bool,
  // Says what went wrong, where the page knows better than the status code.
  getErrorTitle: PropTypes.func,
  // Rejects when the decision failed.
  onConfirm: PropTypes.func.isRequired,
};
