/**
 * VerifyAccountEmailPage — `/:locale/account/verify-email/:token`, the link
 * a signed-in account asked for to confirm its address.
 */

import { ConfirmEmailPageContent } from '../../modules/auth/index.js';

export default function VerifyAccountEmailPage() {
  return <ConfirmEmailPageContent />;
}
