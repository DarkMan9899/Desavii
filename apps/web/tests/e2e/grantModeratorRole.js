/**
 * Command: makes one account of the test database a moderator.
 *
 *   node tests/e2e/grantModeratorRole.js <user id>      (in apps/api's folder)
 *
 * The platform has no page or endpoint that grants this role, so the specs
 * of the Moderator Workspace (`moderatorAccount.js`) do it here. Refuses
 * every environment but `test`.
 */

/* eslint-disable import/no-relative-packages -- the API's own repository and configuration; a test-only import */
import config from '../../../api/src/config/index.js';
import {
  closeMysqlPool,
  getMysqlPool,
} from '../../../api/src/infrastructure/database/mysqlPool.js';
import { MySqlUserRepository } from '../../../api/src/modules/users/repositories/mysqlUserRepository.js';
/* eslint-enable import/no-relative-packages */

if (!config.isTest) {
  throw new Error('grantModeratorRole: only for the test database.');
}
const userId = Number(process.argv[2]);
if (!Number.isInteger(userId)) {
  throw new Error('grantModeratorRole: name the account by its id.');
}

await new MySqlUserRepository(getMysqlPool()).assignRole(userId, 'MODERATOR');
await closeMysqlPool();
