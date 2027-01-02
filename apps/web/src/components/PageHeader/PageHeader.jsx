/**
 * PageHeader — the page layout system's shared title/breadcrumb/actions
 * pattern (Application Foundation phase). Lives in `components/` (used
 * by every module that owns a page — Bookings, Profile, Settings,
 * Partner — not one module's private concern, FRONTEND_ARCHITECTURE.md
 * §7). Renders the page's single `<h1>` — a page composes this once,
 * never its own separate heading.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Breadcrumbs } from '@desavii/ui/components/navigation';
import { Inline } from '@desavii/ui/components/layout';
import RouterLink from '../RouterLink.jsx';
import styles from './PageHeader.module.scss';

export default function PageHeader({
  title,
  summary = undefined,
  breadcrumbs = [],
  actions = undefined,
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.pageHeader}>
      {breadcrumbs.length > 0 && (
        <Breadcrumbs
          items={breadcrumbs}
          linkComponent={RouterLink}
          ariaLabel={t('nav.breadcrumb')}
        />
      )}
      <Inline justify="space-between" align="center" gap="4">
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {summary && <p className={styles.summary}>{summary}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </Inline>
    </div>
  );
}

PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
  // One line on what the page is for.
  summary: PropTypes.string,
  breadcrumbs: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      href: PropTypes.string.isRequired,
    }),
  ),
  actions: PropTypes.node,
};
