/**
 * StorageProvider factory — P0.7 (Master Roadmap).
 *
 * Before this, every module that needed a StorageProvider
 * (`modules/listings`, `modules/messaging`, `modules/users`) constructed
 * its own `new LocalStorageProvider()` independently — three separate
 * hardcoded instantiation points that would each need updating to add a
 * real provider. This is the single composition point instead, selected
 * by `config.storage.provider` — every caller changes from
 * `new LocalStorageProvider()` to `createStorageProvider()` and never
 * needs to change again when the provider does.
 */

import config from '../../config/index.js';
import { LocalStorageProvider } from './localStorageProvider.js';
import { S3StorageProvider } from './s3StorageProvider.js';
import { ExternalServiceError } from '../../errors/AppError.js';

export function createStorageProvider() {
  if (config.storage.provider === 's3') {
    return new S3StorageProvider(config.storage.s3);
  }
  return new LocalStorageProvider({ rootDir: config.storage.localDir });
}

/**
 * Storage for files that must never be reachable by a public URL — private
 * message attachments (Phase 1.7, TD-077). Callers stream these through an
 * authorized endpoint and never hand out the stored URL.
 *
 * - `local`: the same directory; its private folders are not served
 *   (`publicStorageFolders.js`).
 * - `s3`: a separate bucket that is never exposed. The public bucket is
 *   refused, because every object in it can be read by its URL. URLs keep the
 *   public bucket's form, so a stored one still resolves to the same key
 *   after its object moved to the private bucket.
 */
export function createPrivateStorageProvider({ storage } = config) {
  if (storage.provider !== 's3') {
    return new LocalStorageProvider({ rootDir: storage.localDir });
  }
  const { bucket, privateBucket, ...connection } = storage.s3;
  if (!privateBucket || privateBucket === bucket) {
    throw new ExternalServiceError(
      'STORAGE_S3_PRIVATE_BUCKET must name a separate, non-public bucket when the s3 storage provider is selected.',
    );
  }
  return new S3StorageProvider({ ...connection, bucket: privateBucket });
}

export default createStorageProvider;
