/**
 * Finishes a sign-out the server could not confirm (TD-062): it is sent
 * again when the app starts, when the browser is back online and when the
 * window gets focus. The person is told only once the server has confirmed
 * it. While this browser stays closed or offline the session remains valid
 * on the server until it expires, or is ended from another device.
 */

import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import * as authApi from '../api/auth.js';
import { isSignOutPending } from '../api/pendingSignOut.js';
import { useToast } from '../contexts/ToastContext.jsx';

const RETRY_EVENTS = ['online', 'focus'];

export default function usePendingSignOut() {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const retry = useCallback(async () => {
    if (!isSignOutPending()) return;
    try {
      const isConfirmed = await authApi.retryPendingLogout();
      if (isConfirmed) {
        showToast(t('auth.logout.confirmedLater'), { variant: 'success' });
      }
    } catch {
      // Still unreachable: it stays pending for the next event.
    }
  }, [showToast, t]);

  useEffect(() => {
    retry();
    RETRY_EVENTS.forEach((event) => window.addEventListener(event, retry));
    return () =>
      RETRY_EVENTS.forEach((event) => window.removeEventListener(event, retry));
  }, [retry]);
}
