/**
 * PartnerApplicationPageContent — `/:locale/partner/apply`. Behind
 * `RequireAuth` only: an applicant may have no company yet.
 *
 * A person may own any number of companies, each with an application of
 * its own (D02). The page lists them and shows one at a time, named by the
 * address (`useOpenApplication.js`), or the empty form of one more.
 *
 * There are no document uploads: the page asks for what the backend
 * requires for a review. It keeps the public hero of `Become a Partner`,
 * the page that leads here.
 */

import PropTypes from 'prop-types';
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
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { setActiveCompanyPreference } from '../../../../utils/activeCompanyPreference.js';
import useCurrentAccess from '../../hooks/useCurrentAccess.js';
import useOpenApplication from '../../hooks/useOpenApplication.js';
import { useMyApplicationsQuery } from '../../queries/useMyApplicationsQuery.js';
import ApplicationForm from './ApplicationForm.jsx';
import ApplicationSteps from './ApplicationSteps.jsx';
import CompanyApplication from './CompanyApplication.jsx';
import CompanyList from './CompanyList.jsx';
import CompanyPreparation from './CompanyPreparation.jsx';
import styles from './PartnerApplicationPageContent.module.scss';

const PREFIX = 'partnerOnboarding';

const STEP_OF_STATUS = { PENDING: 'review', APPROVED: 'start' };

function CompanyOnPage({ companies }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { company, isMissing, open } = useOpenApplication(companies);
  useCurrentAccess(companies);

  const openCreated = (id) => {
    setActiveCompanyPreference('partner', user?.id, id);
    open(id);
  };

  let content = <ApplicationForm onCreated={openCreated} />;
  if (isMissing) {
    content = (
      <Alert variant="warning">{t(`${PREFIX}.companies.missing`)}</Alert>
    );
  } else if (company) {
    content = <CompanyApplication key={company.partner_id} summary={company} />;
  }

  return (
    <DetailColumns
      aside={
        <>
          <ApplicationSteps
            current={STEP_OF_STATUS[company?.verification_status] ?? 'apply'}
          />
          {company && <CompanyPreparation company={company} />}
        </>
      }
    >
      <Stack gap="6">
        <EmailVerificationNotice />
        {companies.length > 0 && (
          <CompanyList companies={companies} openId={company?.partner_id} />
        )}
        {content}
      </Stack>
    </DetailColumns>
  );
}

CompanyOnPage.propTypes = {
  // `GET /partners/applications`.
  companies: PropTypes.arrayOf(
    PropTypes.shape({
      partner_id: PropTypes.number.isRequired,
      verification_status: PropTypes.string.isRequired,
    }),
  ).isRequired,
};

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
  return <CompanyOnPage companies={query.data} />;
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
