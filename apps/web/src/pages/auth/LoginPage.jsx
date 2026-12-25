/**
 * LoginPage — thin route-entry composing `AuthLayout` (route level) with
 * the `auth` module's `SignInFlow` (FRONTEND_ARCHITECTURE.md §3.1's
 * `pages/` contract: no `useQuery`/`useMutation` of its own). The card is
 * the page's `main` landmark, as on the registration pages (TD-005).
 */

import { SignInFlow } from '../../modules/auth/index.js';
import styles from './AuthPages.module.scss';

export default function LoginPage() {
  return (
    <main className={styles.card}>
      <SignInFlow headingClassName={styles.title} />
    </main>
  );
}
