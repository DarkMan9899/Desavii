/**
 * RegisterPage — thin route-entry composing `AuthLayout` (route level)
 * with the `auth` module's `RegistrationFlow`. The form card is the
 * page's `main` landmark (Phase 1.2, TD-005's registration part):
 * `AuthLayout` itself has none yet.
 */

import { useTranslation } from 'react-i18next';
import { RegistrationFlow } from '../../modules/auth/index.js';
import styles from './AuthPages.module.scss';

export default function RegisterPage() {
  const { t } = useTranslation();

  return (
    <main className={styles.card}>
      <RegistrationFlow headingClassName={styles.title}>
        <h1 className={styles.title}>{t('auth.register.title')}</h1>
      </RegistrationFlow>
    </main>
  );
}
