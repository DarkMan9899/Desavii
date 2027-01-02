/** Says that online payments are switched off, so records are history only. */

import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';

export default function PaymentsPausedNotice() {
  const { t } = useTranslation();
  return (
    <Alert variant="info" title={t('admin.payments.pausedBanner.title')}>
      {t('admin.payments.pausedBanner.description')}
    </Alert>
  );
}
