/**
 * ReadinessMenuLink — Phase A1. A restaurant manages its menu on its own
 * page (not a wizard step), so a menu readiness item links there. Renders
 * nothing where the workspace has no menu page (e.g. the admin editor).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RouterLink from '../../../../components/RouterLink.jsx';
import styles from './ReadinessMenuLink.module.scss';

export default function ReadinessMenuLink({ href = null }) {
  const { t } = useTranslation();
  if (!href) return null;
  return (
    <RouterLink href={href} className={styles.link}>
      {t('partner.listingWizard.readiness.openMenu')}
    </RouterLink>
  );
}

ReadinessMenuLink.propTypes = {
  href: PropTypes.string,
};
