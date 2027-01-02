/**
 * The customer account's whole menu: every section in its group, and the
 * way out at the end. A column beside the page on a wide screen, the same
 * in the drawer a phone's bar opens (`isTouch`).
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import useLogoutToHome from '../../hooks/useLogoutToHome.js';
import styles from './AccountMenu.module.scss';

export const accountSectionShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  href: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  // How much is unread there: the number, and the same in words.
  count: PropTypes.shape({
    text: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  }),
});

function MenuLink({ section, isActive, onNavigate = undefined }) {
  const { Icon, label, count } = section;
  return (
    <li>
      <Link
        to={section.href}
        className={styles.link}
        aria-current={isActive ? 'page' : undefined}
        aria-label={count ? `${label}, ${count.label}` : undefined}
        onClick={onNavigate}
      >
        <Icon className={styles.icon} aria-hidden="true" focusable="false" />
        <span className={styles.label}>{label}</span>
        {count && (
          <span className={styles.count} aria-hidden="true">
            {count.text}
          </span>
        )}
      </Link>
    </li>
  );
}

MenuLink.propTypes = {
  section: accountSectionShape.isRequired,
  isActive: PropTypes.bool.isRequired,
  onNavigate: PropTypes.func,
};

export default function AccountMenu({
  groups,
  currentId = undefined,
  isTouch = false,
  onNavigate = undefined,
}) {
  const { t } = useTranslation();
  const baseId = useId();
  const logoutToHome = useLogoutToHome();

  return (
    <nav
      aria-label={t('nav.account')}
      className={[styles.menu, isTouch && styles.menuTouch]
        .filter(Boolean)
        .join(' ')}
    >
      {groups.map((group) => {
        const labelId = `${baseId}-${group.id}`;
        return (
          <div key={group.id} className={styles.group}>
            {group.label && (
              <p id={labelId} className={styles.groupLabel}>
                {group.label}
              </p>
            )}
            <ul
              className={styles.items}
              aria-labelledby={group.label && labelId}
            >
              {group.items.map((section) => (
                <MenuLink
                  key={section.id}
                  section={section}
                  isActive={section.id === currentId}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        );
      })}
      <div className={styles.group}>
        <button type="button" className={styles.link} onClick={logoutToHome}>
          <LogOut
            className={styles.icon}
            aria-hidden="true"
            focusable="false"
          />
          <span className={styles.label}>{t('nav.logout')}</span>
        </button>
      </div>
    </nav>
  );
}

AccountMenu.propTypes = {
  groups: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string,
      items: PropTypes.arrayOf(accountSectionShape).isRequired,
    }),
  ).isRequired,
  currentId: PropTypes.string,
  isTouch: PropTypes.bool,
  onNavigate: PropTypes.func,
};
