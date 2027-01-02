/**
 * PartnerAiUsagePageContent — `/:locale/partner/ai/usage`: how much the
 * selected company uses the AI tools (`GET /ai/partner/usage`).
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import WorkspacePage from '../../../../components/workspace/WorkspacePage.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { usePartnerAiUsageQuery } from '../../queries/usePartnerAiUsageQuery.js';
import AiUsageReport from '../AiUsageReport/AiUsageReport.jsx';

export default function PartnerAiUsagePageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { activePartnerId } = usePartnerContext();
  const query = usePartnerAiUsageQuery(activePartnerId);

  return (
    <WorkspacePage
      home={{ label: t('partner.nav.dashboard'), href: `/${locale}/partner` }}
      title={t('partner.aiUsage.heading')}
      description={t('partner.aiUsage.description')}
    >
      <AiUsageReport query={query} />
    </WorkspacePage>
  );
}
