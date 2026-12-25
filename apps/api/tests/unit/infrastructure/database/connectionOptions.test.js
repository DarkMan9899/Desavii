/**
 * MySQL 8 asks for TLS or the server's public key after each of its
 * restarts. The key may be fetched from this machine only; a server
 * elsewhere needs its certificate.
 */

import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connectionOptions } from '../../../../src/infrastructure/database/connectionOptions.js';

const ACCOUNT = { port: 3306, user: 'app', password: 'synthetic' };
const ANY_FILE = fileURLToPath(import.meta.url);

describe('connectionOptions', () => {
  test.each([['localhost'], ['127.0.0.1'], ['::1']])(
    'a server on this machine (%s) may hand over its public key',
    (host) => {
      expect(connectionOptions({ ...ACCOUNT, host, tlsCaFile: null })).toEqual({
        ...ACCOUNT,
        host,
        allowPublicKeyRetrieval: true,
      });
    },
  );

  test.each([['db.example.test'], ['10.0.0.5'], ['127.0.0.1.example.test']])(
    'a server elsewhere (%s) may not',
    (host) => {
      const options = connectionOptions({ ...ACCOUNT, host, tlsCaFile: null });
      expect(options.allowPublicKeyRetrieval).toBe(false);
      expect(options.ssl).toBeUndefined();
    },
  );

  test('with a certificate the connection uses TLS verified by it', () => {
    const options = connectionOptions({
      ...ACCOUNT,
      host: 'db.example.test',
      tlsCaFile: ANY_FILE,
    });
    expect(options.ssl).toEqual({ ca: readFileSync(ANY_FILE) });
    expect(options.allowPublicKeyRetrieval).toBeUndefined();
  });

  test('a missing certificate file stops the start instead of falling back', () => {
    expect(() =>
      connectionOptions({
        ...ACCOUNT,
        host: 'db.example.test',
        tlsCaFile: `${ANY_FILE}.missing`,
      }),
    ).toThrow(/ENOENT/);
  });
});
