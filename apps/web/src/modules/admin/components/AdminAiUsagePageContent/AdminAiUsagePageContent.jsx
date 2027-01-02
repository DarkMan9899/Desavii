/**
 * AdminAiUsagePageContent — `/:locale/admin/ai/usage`. How much every AI
 * feature is used, how often it fails, and the last calls. Read only.
 */

import { useTranslation } from 'react-i18next';
import { AiUsageReport } from '../../../ai/index.js';
import { useAdminAiUsageQuery } from '../../queries/useAdminAiUsageQuery.js';
import AdminPage from '../shared/AdminPage.jsx';

export default function AdminAiUsagePageContent() {
  const { t } = useTranslation();
  const query = useAdminAiUsageQuery();

  return (
    <AdminPage
      title={t('admin.aiUsage.heading')}
      description={t('admin.aiUsage.description')}
    >
      <AiUsageReport query={query} />
    </AdminPage>
  );
}
