/**
 * SessionNotice — tells someone who finds themselves on the login page
 * without having signed out why that happened (TD-064).
 */

import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

export default function SessionNotice() {
  const { t } = useTranslation();
  const { sessionNotice } = useAuth();
  if (!sessionNotice) return null;
  return (
    <Alert variant="info">{t(`auth.sessionNotice.${sessionNotice}`)}</Alert>
  );
}
