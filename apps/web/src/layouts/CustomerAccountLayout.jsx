/**
 * CustomerAccountLayout — the frame of a traveller's own account: a quiet
 * header, and the account's sections beside the page.
 *
 *  - laptop and wider: the whole menu in a column;
 *  - tablet and phone: the most used sections in a bar at the bottom, and
 *    everything else in the menu it opens — with the controls a phone's
 *    header has no room for.
 *
 * Light and dark like the workspaces (`useWorkspaceTheme`), with its own
 * remembered choice. Composed behind `RequireAuth` (`routes/index.jsx`).
 */

import { useState } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Drawer } from '@desavii/ui/components/feedback-overlays';
import AppLayout from './AppLayout.jsx';
import AccountMenu from './account/AccountMenu.jsx';
import AccountTabBar from './account/AccountTabBar.jsx';
import useCustomerSections from './account/useCustomerSections.js';
import WorkspaceThemeToggle from './workspace/WorkspaceThemeToggle.jsx';
import useWorkspaceTheme from './workspace/useWorkspaceTheme.js';
import UserMenu from '../components/UserMenu/UserMenu.jsx';
import LanguageSwitcher from '../components/LanguageSwitcher/LanguageSwitcher.jsx';
import {
  NotificationBell,
  useUnreadCountQuery,
} from '../modules/notifications/index.js';
import {
  MessagingBell,
  useUnreadConversationCountQuery,
} from '../modules/messaging/index.js';
import { AiAssistantTrigger } from '../modules/ai/index.js';
import { AccountIdentityCard } from '../modules/profile/index.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import useMediaQuery from '../hooks/useMediaQuery.js';
import useNoIndex from '../seo/useNoIndex.js';
import './workspace/workspaceTheme.scss';
import styles from './CustomerAccountLayout.module.scss';

// One pixel under the design system's `tablet` and `laptop` breakpoints.
const PHONE_MEDIA_QUERY = '(max-width: 767px)';
const BELOW_LAPTOP_MEDIA_QUERY = '(max-width: 1023px)';

export default function CustomerAccountLayout() {
  useNoIndex();
  const { t } = useTranslation();
  const { locale } = useParams();
  const { user } = useAuth();
  // The same two counts as on the header's bells, from the same requests.
  const { data: messages = 0 } = useUnreadConversationCountQuery();
  const { data: notifications = 0 } = useUnreadCountQuery();
  const { groups, sections, currentId } = useCustomerSections({
    messages,
    notifications,
  });
  const { isDark, toggleTheme } = useWorkspaceTheme('customer');
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY);
  const isBelowLaptop = useMediaQuery(BELOW_LAPTOP_MEDIA_QUERY);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = () => setIsMenuOpen(false);

  // Too wide for a phone's header; there they are at the end of the menu.
  const secondaryControls = (
    <>
      <LanguageSwitcher />
      <WorkspaceThemeToggle isDark={isDark} onToggle={toggleTheme} />
      <AiAssistantTrigger />
    </>
  );

  return (
    <div className={styles.account}>
      <AppLayout
        header={
          <header className={styles.header}>
            <div className={styles.headerBar}>
              <Link to={`/${locale}`} className={styles.wordmark}>
                {t('app.name')}
              </Link>
              <div className={styles.controls}>
                {!isPhone && secondaryControls}
                <MessagingBell />
                <NotificationBell />
                <UserMenu />
              </div>
            </div>
          </header>
        }
        sidebar={
          isBelowLaptop ? null : (
            <aside className={styles.sidebar}>
              <AccountIdentityCard user={user} locale={locale} />
              <AccountMenu groups={groups} currentId={currentId} />
            </aside>
          )
        }
      >
        <div className={styles.content}>
          <Outlet />
        </div>
      </AppLayout>

      {isBelowLaptop && (
        <>
          <AccountTabBar
            sections={sections}
            currentId={currentId}
            isMenuOpen={isMenuOpen}
            onOpenMenu={() => setIsMenuOpen(true)}
          />
          <Drawer
            isOpen={isMenuOpen}
            onClose={closeMenu}
            title={t('nav.account')}
            closeLabel={t('a11y.closeMenu')}
            anchor={isPhone ? 'bottom' : 'right'}
          >
            <AccountMenu
              groups={groups}
              currentId={currentId}
              onNavigate={closeMenu}
              isTouch
            />
            {isPhone && (
              <div className={styles.drawerControls}>{secondaryControls}</div>
            )}
          </Drawer>
        </>
      )}
    </div>
  );
}
