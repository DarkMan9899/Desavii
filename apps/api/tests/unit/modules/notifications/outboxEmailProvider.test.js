/** Phase 1.8 closure: the outbox keeps every message readable, in order. */

import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import {
  OutboxEmailProvider,
  outboxFolder,
} from '../../../../src/modules/notifications/channels/outboxEmailProvider.js';

const RECIPIENT = 'Ani/../..@Example.test';

describe('OutboxEmailProvider', () => {
  let directory;
  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'desavii-outbox-test-'));
  });
  afterAll(async () => {
    await rm(directory, { recursive: true });
  });

  test('writes one complete file per message, inside its own directory', async () => {
    const provider = new OutboxEmailProvider({ directory });
    const result = await provider.send(
      { subject: 'Subject', body: 'Body' },
      RECIPIENT,
    );

    expect(result).toEqual({ delivered: true, provider: 'outbox' });
    expect(provider.canDeliver).toBe(true);
    const folder = outboxFolder(directory, RECIPIENT.toLowerCase());
    expect(path.dirname(folder)).toBe(directory);
    const names = await readdir(folder);
    expect(names).toEqual([expect.stringMatching(/\.json$/)]);
    expect(
      JSON.parse(await readFile(path.join(folder, names[0]), 'utf8')),
    ).toMatchObject({ to: RECIPIENT, subject: 'Subject', body: 'Body' });
  });
});
