/**
 * What an administrator can do with a promotion, following its status
 * (`advertisementStatusTransitions.js` on the server). Everything that is
 * final or puts the listing in front of visitors asks first; pausing and
 * resuming undo each other and do not.
 */

import { useTranslation } from 'react-i18next';
import {
  useApproveAdvertisementMutation,
  useCancelAdvertisementMutation,
  useMarkAdvertisementPaidMutation,
  usePauseAdvertisementMutation,
  useRejectAdvertisementMutation,
  useResumeAdvertisementMutation,
} from '../../../advertising/index.js';
import useAdminAction from '../../hooks/useAdminAction.js';

const PREFIX = 'admin.promotions.actions';
const ACTIONS_BY_STATUS = {
  REQUEST_SUBMITTED: ['reject', 'extend'],
  AWAITING_OFFLINE_PAYMENT: ['markPaid', 'extend', 'cancel'],
  PAID_MANUAL: ['approve', 'extend', 'cancel'],
  APPROVED: ['extend', 'cancel'],
  SCHEDULED: ['pause', 'extend', 'cancel'],
  ACTIVE: ['pause', 'extend', 'cancel'],
  PAUSED: ['resume', 'extend', 'cancel'],
};
const PRIMARY_ACTIONS = ['markPaid', 'approve'];
const CONFIRMED_ACTIONS = ['markPaid', 'approve', 'reject', 'cancel'];
const DESTRUCTIVE_ACTIONS = ['reject', 'cancel'];

/** @param {{onExtend: (promotion: object) => void}} options */
export default function usePromotionActions({ onExtend }) {
  const { t } = useTranslation();
  const runAction = useAdminAction();
  const mutations = {
    markPaid: useMarkAdvertisementPaidMutation(),
    approve: useApproveAdvertisementMutation(),
    reject: useRejectAdvertisementMutation(),
    cancel: useCancelAdvertisementMutation(),
    pause: usePauseAdvertisementMutation(),
    resume: useResumeAdvertisementMutation(),
  };

  function toAction(promotion, id) {
    const label = t(`${PREFIX}.${id}Action`);
    if (id === 'extend') return { id, label, run: () => onExtend(promotion) };

    const mutation = mutations[id];
    return {
      id,
      label,
      isPrimary: PRIMARY_ACTIONS.includes(id),
      isRunning: mutation.isPending && mutation.variables?.id === promotion.id,
      run: () =>
        runAction({
          confirmation: CONFIRMED_ACTIONS.includes(id)
            ? {
                title: t(`${PREFIX}.${id}ConfirmTitle`),
                description: t(`${PREFIX}.${id}ConfirmDescription`),
                confirmLabel: label,
                isDestructive: DESTRUCTIVE_ACTIONS.includes(id),
              }
            : undefined,
          perform: () => mutation.mutateAsync({ id: promotion.id }),
          successMessage: t(`${PREFIX}.${id}Success`),
          errorMessage: t(`${PREFIX}.actionError`),
        }),
    };
  }

  return function getActions(promotion) {
    return (ACTIONS_BY_STATUS[promotion.status_code] ?? []).map((id) =>
      toAction(promotion, id),
    );
  };
}
