/** Switches a workspace between its light and dark theme. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Moon, Sun } from 'lucide-react';
import styles from './WorkspaceHeader.module.scss';

export default function WorkspaceThemeToggle({ isDark, onToggle }) {
  const { t } = useTranslation();
  const Icon = isDark ? Sun : Moon;
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={t('workspace.shell.darkTheme')}
      aria-pressed={isDark}
      onClick={onToggle}
    >
      <Icon aria-hidden="true" focusable="false" />
    </button>
  );
}

WorkspaceThemeToggle.propTypes = {
  isDark: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
};
