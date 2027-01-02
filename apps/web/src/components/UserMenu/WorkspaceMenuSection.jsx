/**
 * WorkspaceMenuSection (Phase 1.6) — the account menu's "Workspace" group:
 * one item per workspace this signed-in person may open
 * (`resolveAvailableWorkspaces`, the same rules as the route guards), each
 * leading to that workspace's landing page. The workspace the current page
 * belongs to is marked `aria-current`; on the public site none is. Rendered
 * only when there is something to choose between (two or more workspaces),
 * so a single-workspace account sees the menu exactly as before.
 *
 * Choosing the Customer, Partner or Employee one still records the choice
 * (`setLastWorkspace`), which "My Account" keeps honouring. Switching never
 * touches the session: the same identity stays signed in, and every
 * workspace's own guard and the API still authorize each page and request.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Stack, Divider } from '@desavii/ui/components/layout';
import {
  resolveAvailableWorkspaces,
  resolveCurrentWorkspace,
} from '../../utils/authDestinations.js';
import { setLastWorkspace } from '../../utils/workspacePreference.js';
import styles from './UserMenu.module.scss';

const WORKSPACE_LABEL_KEYS = Object.freeze({
  customer: 'nav.customerAccount',
  partner: 'nav.partnerDashboard',
  employee: 'nav.employeeDashboard',
  manager: 'nav.managerDashboard',
  moderator: 'nav.moderatorDashboard',
  admin: 'nav.adminDashboard',
  marketing: 'nav.marketingDashboard',
});

export default function WorkspaceMenuSection({
  roles,
  partnerships,
  locale,
  onNavigate,
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const workspaces = resolveAvailableWorkspaces({
    roles,
    partnerships,
    locale,
  });

  if (workspaces.length < 2) {
    return null;
  }

  const currentWorkspace = resolveCurrentWorkspace(pathname);

  function handleSelect(workspaceId) {
    setLastWorkspace(workspaceId);
    onNavigate();
  }

  return (
    <>
      <p className={styles.sectionLabel}>{t('nav.workspace')}</p>
      <Stack gap="0" role="none">
        {workspaces.map(({ id, path }) => (
          <Link
            key={id}
            role="menuitem"
            to={path}
            aria-current={id === currentWorkspace || undefined}
            className={styles.menuItem}
            onClick={() => handleSelect(id)}
          >
            {t(WORKSPACE_LABEL_KEYS[id])}
          </Link>
        ))}
      </Stack>
      <Divider />
    </>
  );
}

WorkspaceMenuSection.propTypes = {
  roles: PropTypes.arrayOf(PropTypes.string).isRequired,
  partnerships: PropTypes.arrayOf(
    PropTypes.shape({ partner_id: PropTypes.number }),
  ).isRequired,
  locale: PropTypes.string.isRequired,
  onNavigate: PropTypes.func.isRequired,
};
