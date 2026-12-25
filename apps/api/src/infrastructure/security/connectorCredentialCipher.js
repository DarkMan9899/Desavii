/**
 * ConnectorCredentialCipher — P0.6 (Master Roadmap): encrypts
 * `inventory_connections.config` at rest. A real inventory connector
 * config (a future CSV/GENERIC_API/GENERIC_WEBHOOK connector's API key,
 * or even an iCal `feedUrl` with an embedded token) was previously
 * stored as plain JSON in the database — this is the fix.
 *
 * AES-256-GCM (`encryptedEnvelope.js`), key derived via SHA-256 from
 * `config.security.connectorConfigEncryptionKey` (any string works as
 * input; envalid guarantees that config always has *some* value, dev or
 * production — see config/index.js's own comment there). The stored
 * value is itself a JSON envelope (`{v, iv, tag, data}`), so it still
 * fits the column's existing `JSON` type with zero schema change.
 *
 * `decrypt()` treats anything that ISN'T a recognized envelope (no `v`
 * field, or a `v` this module doesn't know) as a legacy plaintext row —
 * pre-P0.6 rows (and this codebase's own fixture/demo seed data, which
 * writes `config` via raw SQL, not through this repository) keep
 * reading correctly with no forced migration; `scripts/
 * reencryptInventoryConnectorConfigs.js` re-encrypts them opportunistically.
 */

import config from '../../config/index.js';
import { sealEnvelope, openEnvelope, isEnvelope } from './encryptedEnvelope.js';

/** @param {object|null} plainConfig @returns {string|null} JSON-serialized encrypted envelope */
export function encryptConnectorConfig(plainConfig) {
  if (plainConfig === null || plainConfig === undefined) return null;
  return sealEnvelope(
    JSON.stringify(plainConfig),
    config.security.connectorConfigEncryptionKey,
  );
}

/** @param {string|object|null} stored — the raw `config` column value @returns {object|null} */
export function decryptConnectorConfig(stored) {
  if (stored === null || stored === undefined) return null;
  const parsed = typeof stored === 'string' ? JSON.parse(stored) : stored;
  if (!isEnvelope(parsed)) {
    // Legacy/seed plaintext row — not this module's problem to fix on
    // read; `reencryptInventoryConnectorConfigs.js` handles migration.
    return parsed;
  }
  return JSON.parse(
    openEnvelope(parsed, config.security.connectorConfigEncryptionKey),
  );
}

export default { encryptConnectorConfig, decryptConnectorConfig };
