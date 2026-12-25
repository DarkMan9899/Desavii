/**
 * Phase 1.7 (TD-077): private files never share the publicly readable bucket.
 */

import { describe, test, expect } from '@jest/globals';
import { createPrivateStorageProvider } from '../../../../src/infrastructure/storage/createStorageProvider.js';
import { PUBLIC_STORAGE_FOLDERS } from '../../../../src/infrastructure/storage/publicStorageFolders.js';
import { LocalStorageProvider } from '../../../../src/infrastructure/storage/localStorageProvider.js';
import { S3StorageProvider } from '../../../../src/infrastructure/storage/s3StorageProvider.js';
import { ExternalServiceError } from '../../../../src/errors/AppError.js';

const s3Storage = (privateBucket) => ({
  storage: {
    provider: 's3',
    localDir: 'uploads',
    s3: {
      bucket: 'desavii-media',
      privateBucket,
      region: 'auto',
      publicBaseUrl: 'https://media.desavii.com',
    },
  },
});

describe('createPrivateStorageProvider', () => {
  test('local storage keeps private files in a folder that is never served', () => {
    const provider = createPrivateStorageProvider();
    expect(provider).toBeInstanceOf(LocalStorageProvider);
    expect(PUBLIC_STORAGE_FOLDERS).not.toContain('messaging');
  });

  test('s3 refuses to start without a separate private bucket', () => {
    ['', undefined, 'desavii-media'].forEach((privateBucket) =>
      expect(() =>
        createPrivateStorageProvider(s3Storage(privateBucket)),
      ).toThrow(ExternalServiceError),
    );
  });

  test('s3 resolves a URL stored before the split to the same key', () => {
    const provider = createPrivateStorageProvider(s3Storage('desavii-private'));
    expect(provider).toBeInstanceOf(S3StorageProvider);
    expect(
      provider.getKeyFromUrl('https://media.desavii.com/messaging/1/a.png'),
    ).toBe('messaging/1/a.png');
  });
});
