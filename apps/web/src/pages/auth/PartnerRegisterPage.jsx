/**
 * PartnerRegisterPage — `/:locale/partner/register`, where the Partner
 * "Start" CTA sends a visitor: step 1 of becoming a partner, their own
 * sign-in. Same `RegisterForm` as customer registration (one form, one
 * validation policy) in its `partner` variant, which continues straight
 * to the partner application instead of the customer account. Kept apart
 * from `/auth/register` so the navbar's "Register" stays a plain
 * customer sign-up with no partner choice in it. Its card is the page's
 * `main` landmark (Phase 1.2, TD-005's registration part).
 */

import { useTranslation } from 'react-i18next';
import { RegistrationFlow } from '../../modules/auth/index.js';
import styles from './AuthPages.module.scss';

export default function PartnerRegisterPage() {
  const { t } = useTranslation();

  return (
    <main className={styles.card}>
      <RegistrationFlow variant="partner" headingClassName={styles.title}>
        <div className={styles.intro}>
          <h1 className={styles.title}>{t('auth.partnerRegister.title')}</h1>
          <p className={styles.lead}>{t('auth.partnerRegister.subtitle')}</p>
        </div>
      </RegistrationFlow>
    </main>
  );
}
