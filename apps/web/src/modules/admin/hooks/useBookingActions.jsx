/**
 * What an administrator can do with a booking, following its status
 * (`bookingStatusTransitions.js` on the server): a request waiting for the
 * host is confirmed or rejected; a confirmed booking is completed, marked
 * as a no-show or cancelled; an open refund review is resolved. Every
 * other status offers nothing. The page renders `dialog` once.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import ReasonDialog from '../components/shared/ReasonDialog.jsx';
import { useAdminCancelBookingMutation } from '../mutations/useAdminCancelBookingMutation.js';
import { useAdminCompleteBookingMutation } from '../mutations/useAdminCompleteBookingMutation.js';
import { useAdminConfirmBookingMutation } from '../mutations/useAdminConfirmBookingMutation.js';
import { useAdminMarkNoShowMutation } from '../mutations/useAdminMarkNoShowMutation.js';
import { useAdminRejectBookingMutation } from '../mutations/useAdminRejectBookingMutation.js';
import { useAdminResolveRefundReviewMutation } from '../mutations/useAdminResolveRefundReviewMutation.js';
import useAdminAction from './useAdminAction.js';

const PREFIX = 'admin.bookingDetail';

export default function useBookingActions(booking) {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { showToast } = useToast();
  const runAction = useAdminAction();
  const confirmMutation = useAdminConfirmBookingMutation();
  const completeMutation = useAdminCompleteBookingMutation();
  const noShowMutation = useAdminMarkNoShowMutation();
  // The decisions that take a reason, by the name of their dialog texts.
  const mutationByDialog = {
    reject: useAdminRejectBookingMutation(),
    cancel: useAdminCancelBookingMutation(),
    resolveRefundReview: useAdminResolveRefundReviewMutation(),
  };
  const [openDialog, setOpenDialog] = useState(null);
  const closeDialog = useCallback(() => setOpenDialog(null), []);

  const id = booking?.id;
  const confirmed = (name, mutation, options = {}) => ({
    id: name,
    label: t(`${PREFIX}.${name}Action`),
    isPrimary: options.isPrimary,
    isRunning: mutation.isPending,
    run: () =>
      runAction({
        confirmation: {
          title: t(`${PREFIX}.${name}ConfirmTitle`),
          description: t(`${PREFIX}.${name}ConfirmDescription`),
          confirmLabel: t(`${PREFIX}.${name}Action`),
          isDestructive: options.isDestructive,
        },
        perform: () => mutation.mutateAsync({ id }),
        successMessage: t(`${PREFIX}.${name}Success`),
        errorMessage: t(`${PREFIX}.actionError`),
      }),
  });
  const explained = (name) => ({
    id: name,
    label: t(`${PREFIX}.${name}Action`),
    run: () => setOpenDialog(name),
  });

  const isWaiting = booking?.status === 'PENDING_VENDOR';
  const isConfirmed = booking?.status === 'CONFIRMED';
  const may = (permission) => permissions.includes(permission);

  const actions = [
    isWaiting &&
      may('booking.confirm') &&
      confirmed('confirm', confirmMutation, { isPrimary: true }),
    isWaiting && may('booking.reject') && explained('reject'),
    isConfirmed &&
      may('booking.confirm') &&
      confirmed('complete', completeMutation, { isPrimary: true }),
    isConfirmed &&
      may('booking.confirm') &&
      confirmed('noShow', noShowMutation, { isDestructive: true }),
    isConfirmed && may('booking.cancel_any') && explained('cancel'),
  ].filter(Boolean);

  const refundReviewAction =
    booking?.refund_status === 'REQUIRES_MANUAL_REVIEW' && may('payment.refund')
      ? explained('resolveRefundReview')
      : null;

  const isReasonRequired = openDialog === 'resolveRefundReview';
  const dialog = openDialog && (
    <ReasonDialog
      isOpen
      onClose={closeDialog}
      title={t(`${PREFIX}.reasonDialog.${openDialog}.title`)}
      description={t(`${PREFIX}.reasonDialog.${openDialog}.description`)}
      reasonLabel={t(
        `${PREFIX}.reasonDialog.${isReasonRequired ? 'reasonLabelRequired' : 'reasonLabelOptional'}`,
      )}
      requiredMessage={
        isReasonRequired
          ? t(`${PREFIX}.reasonDialog.reasonRequired`)
          : undefined
      }
      confirmLabel={t(`${PREFIX}.reasonDialog.${openDialog}.confirmAction`)}
      isDestructive
      onConfirm={async (reason) => {
        await mutationByDialog[openDialog].mutateAsync({
          id,
          reason: reason || undefined,
        });
        showToast(t(`${PREFIX}.${openDialog}Success`), { variant: 'success' });
      }}
    />
  );

  return { actions, refundReviewAction, dialog };
}
