/**
 * PartnerApplicationPageContent — `/:locale/partner/apply`. Behind
 * `RequireAuth` only: an applicant has no company yet.
 *
 * `GET /partners/applications` decides what is shown, following the
 * backend's own states (`partnerService.js`): the application in progress,
 * or an empty form for a first company, after a rejection, or for another
 * company of somebody who already has one (Phase 1.5). Only a second
 * application in progress is refused, by the backend.
 *
 * There are no document uploads: the page asks for what the backend
 * requires for a review. It keeps the public hero of `Become a Partner`,
 * the page that leads here.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Handshake } from 'lucide-react';
import {
  Alert,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import { Container, Stack } from '@desavii/ui/components/layout';
import EditorialPageHero from '../../../../components/EditorialPageHero/EditorialPageHero.jsx';
import EmailVerificationNotice from '../../../../components/EmailVerificationNotice/EmailVerificationNotice.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import useNoIndex from '../../../../seo/useNoIndex.js';
import { IN_PROGRESS_STATUSES } from '../../constants/applicationForm.js';
import { useMyApplicationsQuery } from '../../queries/useMyApplicationsQuery.js';
import ApplicationForm from './ApplicationForm.jsx';
import ApplicationInProgress from './ApplicationInProgress.jsx';
import ApplicationSteps from './ApplicationSteps.jsx';
import ApprovedCompanies from './ApprovedCompanies.jsx';
import styles from './PartnerApplicationPageContent.module.scss';

const PREFIX = 'partnerOnboarding';

function Applications() {
  const { t } = useTranslation();
  const query = useMyApplicationsQuery();

  if (query.isPending) return <Skeleton variant="text" width="60%" />;
  if (query.isError && !query.data) {
    return (
      <ErrorState
        title={t(`${PREFIX}.error.title`)}
        headingLevel={2}
        retryLabel={t(`${PREFIX}.error.retry`)}
        onRetry={query.refetch}
      />
    );
  }

  const having = (...statuses) =>
    query.data.filter(({ verification_status: status }) =>
      statuses.includes(status),
    );
  const [inProgress] = having(...IN_PROGRESS_STATUSES);
  const approved = having('APPROVED');
  const isUnderReview = inProgress?.verification_status === 'PENDING';

  return (
    <DetailColumns
      aside={
        <>
          <ApplicationSteps current={isUnderReview ? 'review' : 'apply'} />
          {approved.length > 0 && <ApprovedCompanies companies={approved} />}
        </>
      }
    >
      <Stack gap="6">
        <EmailVerificationNotice />
        {!inProgress && having('REJECTED').length > 0 && (
          <Alert variant="info">{t(`${PREFIX}.status.rejectedNotice`)}</Alert>
        )}
        {inProgress ? (
          <ApplicationInProgress summary={inProgress} />
        ) : (
          <ApplicationForm />
        )}
      </Stack>
    </DetailColumns>
  );
}

export default function PartnerApplicationPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  useNoIndex();

  return (
    <Container size="wide" className={styles.page}>
      <EditorialPageHero
        breadcrumbItems={[
          { label: t('nav.home'), href: `/${locale}` },
          { label: t(`${PREFIX}.heading`), href: `/${locale}/partner/apply` },
        ]}
        heroSeed="partner-apply"
        icon={Handshake}
        title={t(`${PREFIX}.heading`)}
        lead={t(`${PREFIX}.lead`)}
      />
      <Applications />
    </Container>
  );
}
