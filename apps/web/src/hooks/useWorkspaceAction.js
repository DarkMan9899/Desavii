/**
 * Runs one action of a workspace the same way on every page: ask first
 * when it has consequences, perform it, then say what happened. A failure
 * is explained by its real cause when the server named one, and by the
 * page's own message otherwise. A page that knows its failures better
 * gives a function of the error instead of a message, and an action that
 * can go through with a bad result (a connection test) gives a function of
 * the result, or none when the result shows by itself (another page opens).
 */

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
  getApiErrorSummary,
} from '../utils/apiErrorFeedback.js';

function describeFailure(t, error, errorMessage) {
  if (typeof errorMessage === 'function') return errorMessage(error);
  return getApiErrorKind(error) === API_ERROR_KINDS.UNKNOWN
    ? errorMessage
    : getApiErrorSummary(t, error);
}

export default function useWorkspaceAction() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { showToast } = useToast();

  return useCallback(
    /**
     * @param {{
     *   confirmation?: {title: string, description?: string, confirmLabel: string, cancelLabel?: string, isDestructive?: boolean},
     *   perform: () => Promise<any>,
     *   successMessage?: string | ((result: any) => {text: string, variant: string}),
     *   errorMessage: string | ((error: object) => string),
     * }} action
     * @returns {Promise<boolean>} whether the action went through
     */
    async ({ confirmation, perform, successMessage, errorMessage }) => {
      if (confirmation) {
        const { isDestructive, ...texts } = confirmation;
        const isConfirmed = await confirm({
          cancelLabel: t('common.cancel'),
          ...texts,
          variant: isDestructive ? 'danger' : 'primary',
        });
        if (!isConfirmed) return false;
      }
      try {
        const result = await perform();
        if (!successMessage) return true;
        const { text, variant } =
          typeof successMessage === 'function'
            ? successMessage(result)
            : { text: successMessage, variant: 'success' };
        showToast(text, { variant });
        return true;
      } catch (error) {
        showToast(describeFailure(t, error, errorMessage), {
          variant: 'danger',
        });
        return false;
      }
    },
    [confirm, showToast, t],
  );
}
