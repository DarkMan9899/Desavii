/**
 * The bar at the bottom of a phone or tablet: the sections a traveller
 * opens most, and the menu with all of them. On a page outside the bar the
 * menu button is the one marked.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { accountSectionShape } from './AccountMenu.jsx';
import styles from './AccountTabBar.module.scss';

export default function AccountTabBar({
  sections,
  currentId = undefined,
  isMenuOpen,
  onOpenMenu,
}) {
  const { t } = useTranslation();
  const tabs = sections.filter((section) => section.tabLabelKey);
  const isElsewhere =
    currentId !== undefined && !tabs.some(({ id }) => id === currentId);

  return (
    <nav className={styles.bar} aria-label={t('account.nav.quickAccess')}>
      <ul className={styles.tabs}>
        {tabs.map(({ id, href, Icon, count, tabLabelKey }) => {
          const label = t(tabLabelKey);
          return (
            <li key={id} className={styles.item}>
              <Link
                to={href}
                className={styles.tab}
                aria-current={id === currentId ? 'page' : undefined}
                aria-label={count ? `${label}, ${count.label}` : undefined}
              >
                <span className={styles.iconBox}>
                  <Icon aria-hidden="true" focusable="false" />
                  {count && <span className={styles.mark} aria-hidden="true" />}
                </span>
                <span className={styles.label}>{label}</span>
              </Link>
            </li>
          );
        })}
        <li className={styles.item}>
          <button
            type="button"
            className={[styles.tab, isElsewhere && styles.tabActive]
              .filter(Boolean)
              .join(' ')}
            aria-haspopup="dialog"
            aria-expanded={isMenuOpen}
            onClick={onOpenMenu}
          >
            <span className={styles.iconBox}>
              <Menu aria-hidden="true" focusable="false" />
            </span>
            <span className={styles.label}>{t('account.tabs.more')}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

AccountTabBar.propTypes = {
  sections: PropTypes.arrayOf(accountSectionShape).isRequired,
  currentId: PropTypes.string,
  isMenuOpen: PropTypes.bool.isRequired,
  onOpenMenu: PropTypes.func.isRequired,
};
