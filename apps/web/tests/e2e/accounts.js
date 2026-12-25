/**
 * New accounts for the specs (Phase 1.8 closure). An account exists only
 * once its owner opened the emailed link and entered the password again,
 * and nothing in the API is relaxed for tests: the helpers read that email
 * from the test API's local outbox (`EMAIL_PROVIDER=outbox`, see
 * `./README.md`).
 */

import { readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
// eslint-disable-next-line import/no-relative-packages -- the outbox decides where its messages are; a test-only import
import { outboxFolder } from '../../../api/src/modules/notifications/channels/outboxEmailProvider.js';

const API_AUTH = 'http://localhost:4000/api/v1/auth';
const HTTP_ACCEPTED = 202;
const HTTP_CREATED = 201;
const VERIFICATION_LINK = /https?:\/\/[^\s/]+(\/\S+\/verify-email\/[\w-]+)/;
// The same default as the API's (`EMAIL_OUTBOX_DIR`).
const OUTBOX =
  process.env.EMAIL_OUTBOX_DIR ||
  path.join(os.tmpdir(), 'desavii-email-outbox');

export const NEW_ACCOUNT_PASSWORD = 'Synthetic!Pass2026';

export function uniqueEmail(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
}

/** The newest message sent to `email`: `{ subject, body, … }`. */
export async function readLastEmail(email) {
  const folder = outboxFolder(OUTBOX, email);
  const names = await readdir(folder).catch(() => {
    throw new Error(
      `No email to a test address in ${OUTBOX}. Start the test API with ` +
        'EMAIL_PROVIDER=outbox — see tests/e2e/README.md.',
    );
  });
  const newest = names
    .filter((name) => name.endsWith('.json'))
    .sort()
    .at(-1);
  return JSON.parse(await readFile(path.join(folder, newest), 'utf8'));
}

/** The path of the verification link in the newest message to `email`. */
export async function verificationPath(email) {
  return (await readLastEmail(email)).body.match(VERIFICATION_LINK)[1];
}

/** Opens the emailed link of a registration and confirms it on the page. */
export async function confirmRegistration(
  page,
  { email, password = NEW_ACCOUNT_PASSWORD },
) {
  await page.goto(await verificationPath(email));
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
}

/** Registers a customer on the English pages; ends on their account page. */
export async function registerNewUser(page, prefix) {
  const email = uniqueEmail(prefix);
  await page.goto('/en/auth/register');
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Last name').fill('User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(NEW_ACCOUNT_PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Check your email' }),
  ).toBeVisible();
  await confirmRegistration(page, { email });
  await expect(page).toHaveURL(/\/en\/account$/);
  return email;
}

/**
 * Registers a customer over the API alone.
 * @returns {Promise<{ email: string, password: string, userId: number, token: string }>}
 */
export async function registerByApi(
  request,
  prefix,
  { firstName = 'E2E', lastName = prefix } = {},
) {
  const credentials = {
    email: uniqueEmail(prefix),
    password: NEW_ACCOUNT_PASSWORD,
  };
  const registered = await request.post(`${API_AUTH}/register`, {
    data: { ...credentials, firstName, lastName },
  });
  expect(registered.status()).toBe(HTTP_ACCEPTED);
  const confirmed = await request.post(`${API_AUTH}/register/confirm`, {
    data: {
      token: (await verificationPath(credentials.email)).split('/').pop(),
      password: credentials.password,
    },
  });
  expect(confirmed.status()).toBe(HTTP_CREATED);
  const { data } = await confirmed.json();
  return { ...credentials, userId: data.user.id, token: data.access_token };
}
