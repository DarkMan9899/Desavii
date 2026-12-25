/**
 * `npm run auth:reset-two-factor -- --email <address> [--confirm]`
 *
 * The approved way back in for someone who lost both their authenticator
 * and their recovery codes (owner decision, Phase 1.8). It can only be run
 * by a person with access to the server and its configuration; the website
 * has no equivalent.
 *
 * Verify the person's identity through a channel you already trust before
 * running it. It removes the account's second factor, ends all its
 * sessions, writes `auth.two_factor_reset_by_operator` to the audit log and
 * tells the account's owner by email.
 * The password is not changed. For an Admin, Super Admin or Moderator it
 * also prints a new setup code, without which nobody — whoever knows the
 * password included — can add the account's next authenticator.
 *
 * Without `--confirm` it only shows which account and database it would act
 * on.
 */

import { runOperatorCommand } from './twoFactorOperator.js';

await runOperatorCommand(
  'auth:reset-two-factor',
  ({ twoFactorSettingsService }, { userId }) =>
    twoFactorSettingsService.resetByOperator(userId),
);
