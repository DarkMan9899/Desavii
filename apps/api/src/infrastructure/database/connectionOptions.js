/**
 * How this API reaches its MySQL server: address, account and transport
 * security, the same for the pool and for every operational script.
 *
 * MySQL 8 accounts use `caching_sha2_password`. While the server does not
 * have the password cached — after every restart of it — the driver needs
 * either TLS or the server's public key. Asking the server for that key is
 * safe only where nobody can stand in between, so it is allowed for a
 * server on this machine and for no other. A server elsewhere is reached
 * over TLS, verified with the certificate in `DATABASE_TLS_CA_FILE`.
 */

import { readFileSync } from 'node:fs';
import config from '../../config/index.js';

const LOOPBACK_HOSTS = Object.freeze(['localhost', '127.0.0.1', '::1']);

/**
 * @param {object} [database] - the `database` section of the configuration
 * @returns {object} options for `mysql2`, without a database name
 */
export function connectionOptions(database = config.database) {
  const { host, port, user, password, tlsCaFile } = database;
  return {
    host,
    port,
    user,
    password,
    ...(tlsCaFile
      ? { ssl: { ca: readFileSync(tlsCaFile) } }
      : { allowPublicKeyRetrieval: LOOPBACK_HOSTS.includes(host) }),
  };
}

export default connectionOptions;
