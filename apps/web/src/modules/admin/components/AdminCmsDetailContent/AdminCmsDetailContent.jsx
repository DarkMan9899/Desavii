/**
 * AdminCmsDetailContent — `/:locale/admin/cms/:id`. One content page: its
 * address and visibility, and its text in every language, each saved on
 * its own.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useAdminCmsPageDetailQuery } from '../../queries/useAdminCmsPageDetailQuery.js';
import { cmsPageName, cmsPublicHref } from '../../utils/cmsPages.js';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import CmsSettingsPanel from './CmsSettingsPanel.jsx';
import CmsTextPanel from './CmsTextPanel.jsx';

export default function AdminCmsDetailContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const { permissions } = useAuth();
  const canWrite = permissions.includes('cms.manage');
  const query = useAdminCmsPageDetailQuery(Number(id));
  const page = query.data;
  const publicHref = page && cmsPublicHref(locale, page.slug);

  return (
    <AdminPage
      title={page ? cmsPageName(t, page.slug) : t('admin.cms.pageHeading')}
      description={
        page && !publicHref ? t('admin.cms.notShownDescription') : undefined
      }
      trail={[{ label: t('admin.cms.heading'), path: 'cms' }]}
      actions={
        publicHref && (
          <AdminLink href={publicHref}>{t('admin.cms.viewOnSite')}</AdminLink>
        )
      }
    >
      {page ? (
        <>
          <CmsSettingsPanel page={page} canWrite={canWrite} />
          <CmsTextPanel
            page={page}
            onSaved={query.refetch}
            canWrite={canWrite}
          />
        </>
      ) : (
        <AdminDetailState
          query={query}
          errorTitle={t('admin.cms.errorTitle')}
        />
      )}
    </AdminPage>
  );
}
