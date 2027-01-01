/**
 * The frame of every Admin dialog that sends something: its fields, a way
 * out and the button that sends, which Enter in a field presses too. While
 * it is sending it cannot be closed.
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import { Modal } from '@desavii/ui/components/feedback-overlays';

export default function FormDialog({
  isOpen = true,
  onClose,
  title,
  submitLabel,
  onSubmit,
  isSending = false,
  isDisabled = false,
  isDestructive = false,
  size = 'md',
  children,
}) {
  const { t } = useTranslation();
  // The button lives in the dialog's footer, outside the form.
  const formId = useId();

  function handleSubmit(event) {
    event.preventDefault();
    // A dialog opened inside another one is not this form's business.
    event.stopPropagation();
    onSubmit();
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      preventClose={isSending}
      size={size}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={isDestructive ? 'destructive' : 'primary'}
            type="submit"
            formId={formId}
            loading={isSending}
            disabled={isDisabled}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      {/* The page explains what is missing in its own language. */}
      <form id={formId} onSubmit={handleSubmit} noValidate>
        <Stack gap="4">{children}</Stack>
      </form>
    </Modal>
  );
}

FormDialog.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
  submitLabel: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  isSending: PropTypes.bool,
  // Something required is still missing.
  isDisabled: PropTypes.bool,
  isDestructive: PropTypes.bool,
  size: PropTypes.oneOf(['sm', 'md', 'lg']),
  children: PropTypes.node.isRequired,
};
