/** Phase 1.8: recovery codes are random, readable and stored only hashed. */

import { describe, test, expect, beforeAll } from '@jest/globals';
import {
  RECOVERY_CODE_COUNT,
  createRecoveryCodeBatch,
  createSaltedCode,
  hashRecoveryCode,
} from '../../../../src/core/domain/recoveryCodes.js';

describe('recovery codes', () => {
  let batch;
  beforeAll(async () => {
    batch = await createRecoveryCodeBatch();
  });

  test('a batch is ten different codes without look-alike characters', () => {
    expect(new Set(batch.codes).size).toBe(RECOVERY_CODE_COUNT);
    batch.codes.forEach((code) => {
      expect(code).toMatch(
        /^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/,
      );
    });
  });

  test('no code can be read from what is stored', () => {
    const stored = batch.hashes.join(' ').toUpperCase();
    batch.codes.forEach((code) => {
      expect(stored).not.toContain(code.replaceAll('-', ''));
    });
    expect(new Set(batch.hashes).size).toBe(RECOVERY_CODE_COUNT);
  });

  test('case, spaces and dashes do not matter when a code is typed back', async () => {
    const typed = ` ${batch.codes[0].toLowerCase().replaceAll('-', ' ')} `;
    await expect(hashRecoveryCode(typed, batch.salt)).resolves.toBe(
      batch.hashes[0],
    );
  });

  test('another batch with its own salt hashes the same code differently', async () => {
    const other = await createRecoveryCodeBatch();
    await expect(
      hashRecoveryCode(batch.codes[0], other.salt),
    ).resolves.not.toBe(batch.hashes[0]);
  });

  test('a single code comes with its own salt and hash', async () => {
    const { code, salt, hash } = await createSaltedCode();
    expect(hash).not.toContain(code);
    await expect(hashRecoveryCode(code.toLowerCase(), salt)).resolves.toBe(
      hash,
    );
  });
});
