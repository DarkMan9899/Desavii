/**
 * VerifyEmailPage — `/:locale/auth/verify-email/:token`, the link in the
 * registration email. Thin route-entry, same shape as LoginPage.jsx.
 */

import { useTranslation } from 'react-i18next';
import { ConfirmRegistrationForm } from '../../modules/auth/index.js';
import styles from './AuthPages.module.scss';

export default function VerifyEmailPage() {
  const { t } = useTranslation();

  return (
    <main className={styles.card}>
      <h1 className={styles.title}>{t('auth.verifyEmail.title')}</h1>
      <ConfirmRegistrationForm />
    </main>
  );
}
