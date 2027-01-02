/**
 * CompanyReviewContent — `/:locale/moderator/companies/:id`. What a company
 * submitted, with the decision on its application beside it, whether guests
 * see the company, and every earlier decision about it.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  CompanyDetailsPanel,
  CompanyVisibilityPanel,
  PartnerReviewPanel,
  StaffPage,
  StaffRecordFallback,
  useAdminPartnerDetailQuery,
  useAdminPartnersQuery,
} from '../../../admin/index.js';
import { COMPANY_QUEUE, QUEUE_PREVIEW_SIZE } from '../../constants/queues.js';
import { SUBJECTS } from '../../constants/decisions.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import DecisionLayout from '../shared/DecisionLayout.jsx';
import NextWaiting from '../shared/NextWaiting.jsx';
import RecordDecisions from '../shared/RecordDecisions.jsx';
import CompanyListingsPanel from './CompanyListingsPanel.jsx';

export default function CompanyReviewContent() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { permissions } = useAuth();
  const href = useModeratorHref();
  const query = useAdminPartnerDetailQuery(id);
  const queueQuery = useAdminPartnersQuery({
    ...COMPANY_QUEUE,
    limit: QUEUE_PREVIEW_SIZE,
  });
  const company = query.data;
  const trail = [{ label: t('moderator.nav.companies'), path: 'companies' }];

  if (!company) {
    return (
      <StaffRecordFallback
        trail={trail}
        query={query}
        errorTitle={t('moderator.company.error')}
      />
    );
  }

  return (
    <StaffPage title={company.display_name} trail={trail}>
      <DecisionLayout
        decision={
          <>
            <PartnerReviewPanel partner={company} />
            <NextWaiting
              query={queueQuery}
              currentId={company.id}
              hrefOf={(next) => href(`companies/${next.id}`)}
              nameOf={(next) => next.display_name}
            />
            <CompanyVisibilityPanel partner={company} />
            <RecordDecisions subject={SUBJECTS.COMPANY} id={company.id} />
          </>
        }
      >
        <CompanyDetailsPanel partner={company} />
        {permissions.includes('listing.moderate') && (
          <CompanyListingsPanel partnerId={company.id} />
        )}
      </DecisionLayout>
    </StaffPage>
  );
}
