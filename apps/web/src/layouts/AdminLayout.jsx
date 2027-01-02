/**
 * AdminLayout — the Admin Workspace: the shared `WorkspaceShell` with the
 * Admin sections.
 *
 * Composed behind `RequireAuth` + `RequireRole` (`routes/index.jsx`).
 *
 * The sections come from `adminNavigation.js`, the one map of admin
 * sections, their routes and the permission each one's page needs, so a
 * link and its page always agree:
 *  - the menu and the page search list only the sections this role can
 *    open (a dead-end 403 is not a read-only view — Phase 14.10);
 *  - a section the role cannot open, reached by a typed or bookmarked
 *    URL, renders `ForbiddenPage` in place of the page instead of a page
 *    whose data request can only fail.
 * Neither is a security boundary: every request is authorized by the API.
 */

import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import WorkspaceShell from './WorkspaceShell.jsx';
import useAdminSections from './admin/useAdminSections.js';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';

export default function AdminLayout() {
  const { t } = useTranslation();
  const navigation = useAdminSections();

  return (
    <WorkspaceShell
      workspace="admin"
      menuLabel={t('nav.admin')}
      navigation={navigation}
    >
      {navigation.canOpenCurrent ? <Outlet /> : <ForbiddenPage />}
    </WorkspaceShell>
  );
}
