/**
 * OutboxEmailProvider — local delivery for automated tests and development
 * (Phase 1.8 closure): each message becomes one JSON file, so a test can
 * open a verification link the way a person opens it from their mailbox.
 * Nothing leaves the machine. The messages hold live links, so the API
 * refuses to start in production with this provider (`config/index.js`).
 *
 * The folder of a recipient is named by a hash: an address may contain
 * characters that a file name may not. A message appears under its final
 * name only once it is complete, so a reader never sees half of one.
 */

import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { EmailChannelAdapter } from './emailChannelAdapter.js';

/** Where the messages to `recipientEmail` are, oldest first by file name. */
export function outboxFolder(directory, recipientEmail) {
  const name = createHash('sha256')
    .update(recipientEmail.toLowerCase())
    .digest('hex');
  return path.join(directory, name);
}

export class OutboxEmailProvider extends EmailChannelAdapter {
  #directory;

  constructor({ directory }) {
    super();
    this.#directory = directory;
  }

  // eslint-disable-next-line class-methods-use-this -- part of the adapter's interface
  get canDeliver() {
    return true;
  }

  async send({ subject, body }, recipientEmail) {
    const folder = outboxFolder(this.#directory, recipientEmail);
    const sentAt = new Date().toISOString();
    await mkdir(folder, { recursive: true });
    const file = path.join(
      folder,
      `${sentAt.replace(/:/g, '-')}-${randomUUID()}`,
    );
    await writeFile(
      `${file}.partial`,
      JSON.stringify({ to: recipientEmail, subject, body, sentAt }),
    );
    await rename(`${file}.partial`, `${file}.json`);
    return { delivered: true, provider: 'outbox' };
  }
}

export default OutboxEmailProvider;
