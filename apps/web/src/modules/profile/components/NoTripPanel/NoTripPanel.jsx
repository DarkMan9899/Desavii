/** In place of the next trip when there is none: where to find one. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import RouterLink from '../../../../components/RouterLink.jsx';
import styles from './NoTripPanel.module.scss';

export default function NoTripPanel() {
  const { t } = useTranslation();
  const { locale } = useParams();

  return (
    <section className={styles.panel}>
      <h2 className={styles.title}>{t('dashboard.start.title')}</h2>
      <p className={styles.description}>{t('dashboard.start.description')}</p>
      <div className={styles.links}>
        <RouterLink href={`/${locale}/search`} className={styles.primary}>
          {t('dashboard.start.search')}
        </RouterLink>
        <RouterLink
          href={`/${locale}/account/trip-planner`}
          className={styles.secondary}
        >
          {t('dashboard.start.plan')}
        </RouterLink>
      </div>
    </section>
  );
}
