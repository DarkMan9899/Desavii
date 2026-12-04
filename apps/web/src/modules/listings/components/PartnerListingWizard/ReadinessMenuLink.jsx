/**
 * ReadinessMenuLink — Phase A1. A restaurant manages its menu on its own
 * page (not a wizard step), so a menu readiness item links there. Phase
 * B5: every other listing manages its catalog the same way; the link names
 * the page it opens. Renders nothing where the workspace has no such page
 * (e.g. the admin editor).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RouterLink from '../../../../components/RouterLink.jsx';
import styles from './ReadinessMenuLink.module.scss';

const CATALOG_PAGE_SUFFIX = '/catalog';

export default function ReadinessMenuLink({ href = null }) {
  const { t } = useTranslation();
  if (!href) return null;
  return (
    <RouterLink href={href} className={styles.link}>
      {href.endsWith(CATALOG_PAGE_SUFFIX)
        ? t('partner.listingWizard.readiness.openCatalog')
        : t('partner.listingWizard.readiness.openMenu')}
    </RouterLink>
  );
}

ReadinessMenuLink.propTypes = {
  href: PropTypes.string,
};
