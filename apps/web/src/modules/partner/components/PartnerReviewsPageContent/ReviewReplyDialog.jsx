/** Writes the company's public answer to a review, or changes it. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Textarea } from '@desavii/ui/components/form-controls';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import FormDialog from '../../../../components/workspace/FormDialog.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useReplyToReviewMutation } from '../../../reviews/index.js';

// What the API accepts.
const MAX_LENGTH = 2000;
const ROWS = 5;

export default function ReviewReplyDialog({ review, onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const mutation = useReplyToReviewMutation(review.listing_id);
  const [text, setText] = useState(review.vendor_response ?? '');
  const [isMissing, setIsMissing] = useState(false);

  const send = async () => {
    const response = text.trim();
    if (!response) {
      setIsMissing(true);
      return;
    }
    try {
      await mutation.mutateAsync({ id: review.id, response });
    } catch {
      // Shown in the dialog, which keeps the text.
      return;
    }
    showToast(t('reviews.reply.success'), { variant: 'success' });
    onClose();
  };

  return (
    <FormDialog
      isOpen
      onClose={onClose}
      title={t('reviews.reply.title')}
      submitLabel={t('reviews.reply.submitAction')}
      onSubmit={send}
      isSending={mutation.isPending}
    >
      <ApiErrorAlert error={mutation.error} />
      <Textarea
        label={t('reviews.reply.responseLabel')}
        helperText={t('partner.reviews.replyHelper')}
        rows={ROWS}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIsMissing(false);
        }}
        error={isMissing ? t('partner.reviews.replyRequired') : undefined}
        maxLength={MAX_LENGTH}
        required
      />
    </FormDialog>
  );
}

ReviewReplyDialog.propTypes = {
  review: PropTypes.shape({
    id: PropTypes.number.isRequired,
    listing_id: PropTypes.number.isRequired,
    vendor_response: PropTypes.string,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};
