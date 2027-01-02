/**
 * WorkspaceShell — the frame of a workspace: a header and a menu that stay
 * in place, and the page beside them. The Admin, Moderator,
 * Partner and Manager workspaces share how it works; each gives it its own
 * sections, name and colors.
 *
 * The menu takes three shapes:
 *  - laptop and wider: a column, or icons only — the person's choice,
 *    remembered; icons only to begin with where wide tables need the room;
 *  - tablet: icons only, with the full menu in a drawer;
 *  - phone: the drawer alone, which also holds the header controls that
 *    do not fit there.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Drawer } from '@desavii/ui/components/feedback-overlays';
import AppLayout from './AppLayout.jsx';
import WorkspaceHeader from './workspace/WorkspaceHeader.jsx';
import WorkspaceNavigation from './workspace/WorkspaceNavigation.jsx';
import WorkspaceThemeToggle from './workspace/WorkspaceThemeToggle.jsx';
import useSidebarState from './workspace/useSidebarState.js';
import useWorkspaceTheme from './workspace/useWorkspaceTheme.js';
import LanguageSwitcher from '../components/LanguageSwitcher/LanguageSwitcher.jsx';
import UserMenu from '../components/UserMenu/UserMenu.jsx';
import { AiAssistantTrigger } from '../modules/ai/index.js';
import { MessagingBell } from '../modules/messaging/index.js';
import { NotificationBell } from '../modules/notifications/index.js';
import useMediaQuery from '../hooks/useMediaQuery.js';
import useNoIndex from '../seo/useNoIndex.js';
import './workspace/workspaceTheme.scss';
import styles from './WorkspaceShell.module.scss';

// One pixel under the design system's `tablet` and `laptop` breakpoints.
const PHONE_MEDIA_QUERY = '(max-width: 767px)';
const BELOW_LAPTOP_MEDIA_QUERY = '(max-width: 1023px)';
// Here the full sidebar takes the room the wide tables need.
const COMPACT_MEDIA_QUERY = '(max-width: 1279px)';

const join = (...names) => names.filter(Boolean).join(' ');

export default function WorkspaceShell({
  workspace,
  menuLabel,
  navigation,
  context = undefined,
  contextAction = undefined,
  notice = undefined,
  menuClassName = undefined,
  hasMessages = true,
  children,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { allowed, groups, current } = navigation;
  const isCompact = useMediaQuery(COMPACT_MEDIA_QUERY);
  const { isCollapsed, toggleCollapsed, closedGroups, toggleGroup } =
    useSidebarState(workspace, current?.groupId, { isCompact });
  const { isDark, toggleTheme } = useWorkspaceTheme(workspace);
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY);
  const isBelowLaptop = useMediaQuery(BELOW_LAPTOP_MEDIA_QUERY);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = () => setIsMenuOpen(false);
  const isRail = isBelowLaptop || isCollapsed;
  useNoIndex();

  // Too wide for a phone's header; there they are at the end of the menu.
  const secondaryControls = (
    <>
      <LanguageSwitcher />
      <WorkspaceThemeToggle isDark={isDark} onToggle={toggleTheme} />
      <AiAssistantTrigger />
    </>
  );

  return (
    <div className={styles.shell}>
      <AppLayout
        header={
          <WorkspaceHeader
            homeHref={`/${locale}`}
            name={t(`workspace.shell.names.${workspace}`)}
            context={context}
            contextAction={isPhone ? undefined : contextAction}
            sections={allowed}
            searchPlaceholder={t(`workspace.search.placeholders.${workspace}`)}
            menuMode={isBelowLaptop ? 'drawer' : 'column'}
            isMenuExpanded={!isRail}
            onToggleMenu={
              isBelowLaptop ? () => setIsMenuOpen(true) : toggleCollapsed
            }
            controls={
              <>
                {!isPhone && secondaryControls}
                {hasMessages && <MessagingBell workspace={workspace} />}
                <NotificationBell audience={workspace} />
                <UserMenu />
              </>
            }
          />
        }
        sidebar={
          isPhone ? null : (
            <aside
              className={join(
                styles.sidebar,
                isRail && styles.sidebarRail,
                menuClassName,
              )}
            >
              <WorkspaceNavigation
                label={menuLabel}
                groups={groups}
                currentId={current?.id}
                closedGroups={closedGroups}
                onToggleGroup={toggleGroup}
                isRail={isRail}
              />
            </aside>
          )
        }
      >
        <div className={styles.content}>
          {notice}
          {children}
        </div>
      </AppLayout>

      <Drawer
        isOpen={isBelowLaptop && isMenuOpen}
        onClose={closeMenu}
        title={menuLabel}
        closeLabel={t('a11y.closeMenu')}
        anchor="left"
      >
        <WorkspaceNavigation
          label={menuLabel}
          groups={groups}
          currentId={current?.id}
          closedGroups={closedGroups}
          onToggleGroup={toggleGroup}
          onNavigate={closeMenu}
          isTouch
        />
        {isPhone && (
          <div className={styles.drawerControls}>
            {contextAction}
            {secondaryControls}
          </div>
        )}
      </Drawer>
    </div>
  );
}

WorkspaceShell.propTypes = {
  workspace: PropTypes.oneOf([
    'admin',
    'partner',
    'employee',
    'manager',
    'moderator',
  ]).isRequired,
  menuLabel: PropTypes.string.isRequired,
  // The sections this person may open, and the one on screen.
  navigation: PropTypes.shape({
    // eslint-disable-next-line react/forbid-prop-types -- validated by WorkspaceSearch
    allowed: PropTypes.array.isRequired,
    // eslint-disable-next-line react/forbid-prop-types -- validated by WorkspaceNavigation
    groups: PropTypes.array.isRequired,
    current: PropTypes.shape({
      id: PropTypes.string.isRequired,
      groupId: PropTypes.string,
    }),
  }).isRequired,
  // What the workspace acts for; stays in the header on every screen.
  context: PropTypes.node,
  // What can be done about it; beside it, and on a phone in the menu.
  contextAction: PropTypes.node,
  // What to know about it before working; above every page.
  notice: PropTypes.node,
  // A workspace's own look of the menu column.
  menuClassName: PropTypes.string,
  // `false` where conversations have no page.
  hasMessages: PropTypes.bool,
  children: PropTypes.node.isRequired,
};
