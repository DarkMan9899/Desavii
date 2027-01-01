/**
 * Returns all or part of a payment. The dialog closes only when the refund
 * was issued: after a failure it stays open with what was typed.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input, Textarea } from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useCreateRefundMutation } from '../../../payments/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import FormDialog from '../shared/FormDialog.jsx';

const SMALLEST_AMOUNT = '0.01';

export default function RefundDialog({ payment, onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { formatAmount } = useAdminFormat();
  const createRefund = useCreateRefundMutation();
  const [amount, setAmount] = useState(payment.refundable_amount);
  const [reason, setReason] = useState('');
  const [amountError, setAmountError] = useState(undefined);
  const [hasFailed, setHasFailed] = useState(false);
  const text = (key, values) => t(`admin.payments.detail.${key}`, values);
  const available = formatAmount(payment.refundable_amount, payment.currency);

  const handleConfirm = async () => {
    const value = Number(amount);
    if (!(value > 0) || value > Number(payment.refundable_amount)) {
      setAmountError(text('refundAmountInvalid', { amount: available }));
      return;
    }
    setHasFailed(false);
    try {
      await createRefund.mutateAsync({
        paymentId: payment.id,
        amount,
        reason: reason.trim() || undefined,
      });
      showToast(text('refundSuccess'), { variant: 'success' });
      onClose();
    } catch {
      setHasFailed(true);
    }
  };

  return (
    <FormDialog
      onClose={onClose}
      title={text('refundDialogTitle')}
      submitLabel={text('refundConfirmAction')}
      onSubmit={handleConfirm}
      isSending={createRefund.isPending}
      isDestructive
    >
      <p>
        {text(
          payment.is_simulated
            ? 'refundDialogDescription'
            : 'refundRealDescription',
        )}
      </p>
      {hasFailed && <Alert variant="danger" title={text('refundError')} />}
      <Input
        type="number"
        label={text('refundAmountLabel')}
        helperText={text('refundAmountHelp', { amount: available })}
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
          setAmountError(undefined);
        }}
        error={amountError}
        min={SMALLEST_AMOUNT}
        max={payment.refundable_amount}
        step={SMALLEST_AMOUNT}
        required
      />
      <Textarea
        label={text('refundReasonLabel')}
        placeholder={text('refundReasonPlaceholder')}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
    </FormDialog>
  );
}

RefundDialog.propTypes = {
  payment: PropTypes.shape({
    id: PropTypes.number.isRequired,
    currency: PropTypes.string,
    refundable_amount: PropTypes.string.isRequired,
    is_simulated: PropTypes.bool,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};
