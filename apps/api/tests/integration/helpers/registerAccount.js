/**
 * Creates an account through the real API the way a person does (Phase 1.8
 * closure): register, open the emailed link, enter the password again.
 * Nothing in the API is relaxed for tests — the email is read from the local
 * outbox (`EMAIL_PROVIDER=outbox`, set by the `test:integration` script).
 *
 * The API's configuration is loaded when first needed, not at import: some
 * test files set environment variables before they load it.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';

const AUTH = '/api/v1/auth';
const HTTP_ACCEPTED = 202;
const LINK_TOKEN = /\/verify-email\/([\w-]+)/;

/** Every message sent to `email`, oldest first. */
export async function readEmails(email) {
  const { default: config } = await import('../../../src/config/index.js');
  const { outboxFolder } =
    await import('../../../src/modules/notifications/channels/outboxEmailProvider.js');
  const folder = outboxFolder(config.email.outbox.directory, email.trim());
  const names = await readdir(folder).catch((err) => {
    if (err.code === 'ENOENT') return [];
    throw err;
  });
  return Promise.all(
    names
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map(async (name) =>
        JSON.parse(await readFile(path.join(folder, name), 'utf8')),
      ),
  );
}

/** The token of the newest verification link sent to `email`, or `null`. */
export async function readLinkToken(email) {
  const message = (await readEmails(email)).at(-1);
  return message?.body.match(LINK_TOKEN)?.[1] ?? null;
}

/**
 * @returns {Promise<import('supertest').Response>} the response that carries
 *   the new account's session — or the refused registration itself, for a
 *   test to inspect
 */
export async function registerAccount(app, fields, { client } = {}) {
  const registered = await request(app).post(`${AUTH}/register`).send(fields);
  if (registered.status !== HTTP_ACCEPTED) return registered;
  const confirm = request(app).post(`${AUTH}/register/confirm`);
  if (client) confirm.set('X-Client', client);
  return confirm.send({
    token: await readLinkToken(fields.email),
    password: fields.password,
  });
}
