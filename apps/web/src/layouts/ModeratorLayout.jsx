/**
 * ModeratorLayout — the Moderator Workspace: the shared `WorkspaceShell`
 * with the moderation sections, how much waits in each, and a menu of its
 * own look.
 *
 * Composed behind `RequireAuth` + `RequireRole` (`routes/index.jsx`). A
 * section this person's permissions do not open, reached by a typed address,
 * is refused in place of the page. That is for clarity: every request is
 * authorized by the API.
 *
 * Conversations with companies belong to no moderation task, so there is no
 * messages button; a moderator's own are in their account.
 */

import { useCallback, useMemo } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import WorkspaceShell from './WorkspaceShell.jsx';
import useWorkspaceSections from './workspace/useWorkspaceSections.js';
import {
  MODERATOR_NAV_GROUP_ORDER,
  MODERATOR_NAV_ITEMS,
  canOpenModeratorSection,
  moderatorSectionHref,
} from './moderatorNavigation.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import useWorkspaceFormat from '../hooks/useWorkspaceFormat.js';
import { useModerationQueuesQuery } from '../modules/moderator/index.js';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';
import styles from './ModeratorLayout.module.scss';

const MODERATOR_MAP = {
  items: MODERATOR_NAV_ITEMS,
  groupOrder: MODERATOR_NAV_GROUP_ORDER,
  groupLabelPrefix: 'moderator.nav.groups',
  hrefOf: moderatorSectionHref,
};

export default function ModeratorLayout() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const { formatNumber } = useWorkspaceFormat();
  const { data: queues } = useModerationQueuesQuery();
  const canOpen = useCallback(
    (item) => canOpenModeratorSection(item, permissions),
    [permissions],
  );
  const sections = useWorkspaceSections(MODERATOR_MAP, canOpen);

  const groups = useMemo(() => {
    const addCount = (section) => {
      const waiting = queues?.[section.countKey];
      if (!waiting) return section;
      const text = formatNumber(waiting);
      return {
        ...section,
        count: { text, label: t('moderator.nav.waiting', { value: text }) },
      };
    };
    return sections.groups.map((group) => ({
      ...group,
      items: group.items.map(addCount),
    }));
  }, [sections.groups, queues, formatNumber, t]);

  return (
    <WorkspaceShell
      workspace="moderator"
      menuLabel={t('nav.moderator')}
      navigation={{ ...sections, groups }}
      menuClassName={styles.menu}
      hasMessages={false}
    >
      {sections.canOpenCurrent ? <Outlet /> : <ForbiddenPage />}
    </WorkspaceShell>
  );
}
