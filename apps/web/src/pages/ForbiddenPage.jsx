/**
 * 403 page (FRONTEND_ARCHITECTURE.md §4.5/§27) — rendered whenever a
 * `RequireRole`/`RequirePermission` guard fails, or a query resolves a
 * `FORBIDDEN` API error (that second trigger is future-page work; the
 * guard trigger is wired now, in `guards/RequireRole.jsx`). A guard that
 * stands in for a whole workspace wraps it in `ErrorLayout`; inside a
 * workspace it replaces the page only.
 */

import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import useNoIndex from '../seo/useNoIndex.js';

export default function ForbiddenPage() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  useNoIndex();

  return (
    <EmptyState
      headingLevel={1}
      title={t('errors.forbidden.title')}
      description={t('errors.forbidden.description')}
      actionLabel={t('errors.forbidden.action')}
      onAction={() => navigate(locale ? `/${locale}` : '/')}
    />
  );
}
