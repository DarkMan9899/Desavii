/**
 * RequireAssignedCompany — stands before every Manager Workspace page about
 * companies. The assignments have their own request
 * (`ManagerProvider.jsx`), so until it is answered there is no company to
 * act for; a manager without any is told so instead of being shown empty or
 * forbidden pages. UI only: the API scopes every request itself.
 */

import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  EmptyState,
  ErrorState,
} from '@desavii/ui/components/feedback-overlays';
import PageLoader from '../components/PageLoader/PageLoader.jsx';
import { useManagerContext } from '../contexts/ManagerContext.jsx';

const HEADING_LEVEL = 1;

export default function RequireAssignedCompany() {
  const { t } = useTranslation();
  const { activeCompany, isPending, isError, refetch } = useManagerContext();

  if (activeCompany) return <Outlet />;
  if (isPending) return <PageLoader />;
  if (isError) {
    return (
      <ErrorState
        title={t('manager.companies.error')}
        headingLevel={HEADING_LEVEL}
        retryLabel={t('workspace.common.retry')}
        onRetry={refetch}
      />
    );
  }
  return (
    <EmptyState
      title={t('manager.companies.none.title')}
      description={t('manager.companies.none.description')}
      headingLevel={HEADING_LEVEL}
    />
  );
}
