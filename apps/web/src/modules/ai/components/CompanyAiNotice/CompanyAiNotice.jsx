/**
 * Says why the company's AI is not there. A decision this tab has not heard
 * of yet may have changed that, so the person's access is read again once.
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

export default function CompanyAiNotice() {
  const { t } = useTranslation();
  const { refreshUser } = useAuth();

  useEffect(() => {
    // Unread access leaves the notice as it was.
    refreshUser().catch(() => {});
  }, [refreshUser]);

  return (
    <Alert variant="info" title={t('ai.company.title')}>
      {t('ai.company.text')}
    </Alert>
  );
}
