/**
 * `npm run auth:issue-setup-code -- --email <address> [--confirm]`
 *
 * Lets an Admin, Super Admin or Moderator set up their first authenticator
 * (Phase 1.8 closure). At sign-in such an account needs its password and
 * the code this prints; the password alone is not enough, so a stolen one
 * cannot claim the account's mandatory second factor.
 *
 * Verify the person's identity first. The code is shown once, is valid for
 * 24 hours and works for one enrollment; running the command again cancels
 * the earlier code. The audit log records `auth.two_factor_setup_code_issued`.
 *
 * It refuses an account that already has an authenticator. Someone who is
 * promoted to one of these roles may have added it earlier as an ordinary
 * user: if you cannot confirm that it is theirs, use
 * `auth:reset-two-factor`, which removes it and prints a setup code.
 */

import { runOperatorCommand } from './twoFactorOperator.js';

await runOperatorCommand(
  'auth:issue-setup-code',
  async ({ setupCodeService }, target) => ({
    setupCode: await setupCodeService.issueByOperator(target),
  }),
);
