/**
 * What the company can do with a booking, following its status
 * (`bookingStatusTransitions.js` on the server): a request waiting for the
 * answer is confirmed or rejected; a confirmed booking is completed, marked
 * as a no-show or cancelled. Every other status offers nothing. The page
 * renders `dialog` once.
 */

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReasonDialog from '../../../components/workspace/ReasonDialog.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import useWorkspaceAction from '../../../hooks/useWorkspaceAction.js';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../availability/index.js';
import {
  useCancelBookingMutation,
  useCompleteBookingMutation,
  useConfirmBookingMutation,
  useMarkNoShowMutation,
  useRejectBookingMutation,
} from '../../bookings/index.js';

const PREFIX = 'partner.bookings.detail';
// What the API accepts.
const REASON_MAX_LENGTH = 500;

/** @param {{id: number, status: string} | undefined} booking */
export default function useCompanyBookingActions(id, booking) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const runAction = useWorkspaceAction();
  const canManage = usePartnerCapability(PARTNER_CAPABILITIES.MANAGE_BOOKINGS);
  const confirmMutation = useConfirmBookingMutation(id);
  const completeMutation = useCompleteBookingMutation(id);
  const noShowMutation = useMarkNoShowMutation(id);
  // The decisions the customer is told a reason for, by their texts.
  const mutationByDialog = {
    reject: useRejectBookingMutation(id),
    cancel: useCancelBookingMutation(id),
  };
  const [openDialog, setOpenDialog] = useState(null);
  const closeDialog = useCallback(() => setOpenDialog(null), []);

  const direct = (
    name,
    mutation,
    { isPrimary, isDestructive, isConfirmed = true } = {},
  ) => ({
    id: name,
    label: t(`${PREFIX}.${name}Action`),
    isPrimary,
    isRunning: mutation.isPending,
    run: () =>
      runAction({
        confirmation: isConfirmed
          ? {
              title: t(`${PREFIX}.${name}ConfirmTitle`),
              description: t(`${PREFIX}.${name}ConfirmDescription`),
              confirmLabel: t(`${PREFIX}.${name}Action`),
              isDestructive,
            }
          : undefined,
        perform: () => mutation.mutateAsync(),
        successMessage: t(`${PREFIX}.${name}Success`),
        errorMessage: t(`${PREFIX}.${name}Error`),
      }),
  });
  const explained = (name) => ({
    id: name,
    label: t(`${PREFIX}.${name}Action`),
    run: () => setOpenDialog(name),
  });

  const actionsByStatus = {
    PENDING_VENDOR: () => [
      direct('confirm', confirmMutation, {
        isPrimary: true,
        isConfirmed: false,
      }),
      explained('reject'),
    ],
    CONFIRMED: () => [
      direct('complete', completeMutation, { isPrimary: true }),
      direct('noShow', noShowMutation, { isDestructive: true }),
      explained('cancel'),
    ],
  };
  const actions = canManage ? (actionsByStatus[booking?.status]?.() ?? []) : [];

  const dialog = openDialog && (
    <ReasonDialog
      isOpen
      onClose={closeDialog}
      title={t(`${PREFIX}.${openDialog}ConfirmTitle`)}
      description={t(`${PREFIX}.${openDialog}ConfirmDescription`)}
      reasonLabel={t('partner.bookings.reason.label')}
      helperText={t('partner.bookings.reason.helper')}
      maxLength={REASON_MAX_LENGTH}
      confirmLabel={t(`${PREFIX}.${openDialog}ConfirmAction`)}
      isDestructive
      onConfirm={async (reason) => {
        await mutationByDialog[openDialog].mutateAsync(reason || undefined);
        showToast(t(`${PREFIX}.${openDialog}Success`), { variant: 'success' });
      }}
    />
  );

  return { actions, dialog };
}
