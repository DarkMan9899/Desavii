/**
 * WorkspaceHeader — the bar that stays on top of every page of a workspace:
 * the menu button, whose workspace this is, the page search, and the
 * person's controls. The wordmark leads out to the public site; the
 * Dashboard is the first entry of the menu.
 *
 * `context` is what the whole workspace currently acts for (a company).
 * It stays in sight on every screen, so on a phone it takes the place of
 * the wordmark.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import WorkspaceSearch from './WorkspaceSearch.jsx';
import styles from './WorkspaceHeader.module.scss';

function menuButton(mode, isExpanded) {
  if (mode === 'drawer') return { Icon: Menu, labelKey: 'a11y.openMenu' };
  return isExpanded
    ? { Icon: PanelLeftClose, labelKey: 'workspace.shell.collapseMenu' }
    : { Icon: PanelLeftOpen, labelKey: 'workspace.shell.expandMenu' };
}

export default function WorkspaceHeader({
  homeHref,
  name,
  context = undefined,
  contextAction = undefined,
  sections,
  searchPlaceholder,
  menuMode,
  isMenuExpanded,
  onToggleMenu,
  controls,
}) {
  const { t } = useTranslation();
  const { Icon, labelKey } = menuButton(menuMode, isMenuExpanded);

  return (
    <header className={styles.header}>
      <button
        type="button"
        className={styles.iconButton}
        aria-label={t(labelKey)}
        aria-haspopup={menuMode === 'drawer' ? 'dialog' : undefined}
        onClick={onToggleMenu}
      >
        <Icon aria-hidden="true" focusable="false" />
      </button>
      <div
        className={[styles.identity, context && styles.identityWithContext]
          .filter(Boolean)
          .join(' ')}
      >
        <Link to={homeHref} className={styles.wordmark}>
          {t('app.name')}
        </Link>
        <span className={styles.workspace}>{name}</span>
      </div>
      {context && (
        <div className={styles.context}>
          {context}
          {contextAction}
        </div>
      )}
      <div className={styles.search}>
        <WorkspaceSearch sections={sections} placeholder={searchPlaceholder} />
      </div>
      <div className={styles.controls}>{controls}</div>
    </header>
  );
}

WorkspaceHeader.propTypes = {
  homeHref: PropTypes.string.isRequired,
  // The workspace's own name.
  name: PropTypes.string.isRequired,
  context: PropTypes.node,
  contextAction: PropTypes.node,
  // The sections this person may open, for the page search.
  sections: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      href: PropTypes.string.isRequired,
    }),
  ).isRequired,
  searchPlaceholder: PropTypes.string.isRequired,
  // Whether the menu button opens a drawer or folds the menu column.
  menuMode: PropTypes.oneOf(['drawer', 'column']).isRequired,
  isMenuExpanded: PropTypes.bool.isRequired,
  onToggleMenu: PropTypes.func.isRequired,
  // The person's own controls: language, theme, messages, account.
  controls: PropTypes.node.isRequired,
};
