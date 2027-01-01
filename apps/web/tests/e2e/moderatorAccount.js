/**
 * A moderator of a spec's own: a new sign-up that receives the role and
 * enrolls its second factor the way a person does. Its recovery codes are
 * its alone, so specs running at the same moment do not wait for each other.
 */

import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { loginPageReturningTo } from './loginReturn.js';
import {
  API_FOLDER,
  enrollSecondFactor,
  enterRecoveryCode,
  verifyByApi,
} from './secondFactor.js';

const GRANT_COMMAND = fileURLToPath(
  new URL('./grantModeratorRole.js', import.meta.url),
);

/** @returns {Promise<{email: string, password: string, userId: number, recoveryCodes: string[]}>} */
export async function createModerator(request, prefix) {
  const { email, password, userId } = await registerByApi(request, prefix, {
    firstName: 'Mane',
    lastName: 'Moderator',
  });
  await promisify(execFile)(process.execPath, [GRANT_COMMAND, `${userId}`], {
    cwd: API_FOLDER,
    env: { ...process.env, NODE_ENV: 'test' },
  });
  const recoveryCodes = await enrollSecondFactor({ email, password });
  return { email, password, userId, recoveryCodes };
}

/** An access token of the moderator's; spends one recovery code. */
export async function moderatorToken({ email, password, recoveryCodes }) {
  const session = await verifyByApi({ email, password }, recoveryCodes.pop());
  return session.access_token;
}

/** Signs in on the login page, second factor included, and ends on `target`. */
export async function signInModerator(page, moderator, target) {
  await page.goto(loginPageReturningTo(target));
  await page.getByLabel('Email').fill(moderator.email);
  await page.getByLabel(/^Password/).fill(moderator.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await enterRecoveryCode(page, moderator.recoveryCodes.pop());
  await expect(page).toHaveURL(new RegExp(`${target}$`));
}
