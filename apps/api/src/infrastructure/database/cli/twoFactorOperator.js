/**
 * What the two-factor server commands share: naming one account, showing
 * what would happen without `--confirm`, and printing a setup code.
 *
 * A setup code goes to the terminal only. It is never logged, because logs
 * are kept and read by more people than the operator.
 */

import { parseArgs } from 'node:util';

const { default: config } = await import('../../../config/index.js');
const { getModuleLogger } = await import('../../../logging/logger.js');
const { closeMysqlPool } = await import('../mysqlPool.js');
const { closeRedisConnection } = await import('../../cache/redisClient.js');
const { AuditLogger } = await import('../../../core/domain/auditLogger.js');
const { MySqlAuditLogRepository } =
  await import('../repositories/auditLogRepository.js');
const { default: createUsersContainer } =
  await import('../../../modules/users/module.container.js');
const {
  default: createAuthContainer,
  createAccountSecurityNotifier,
  createSessionService,
} = await import('../../../modules/auth/module.container.js');

const { createEmailOutboxService } =
  await import('../../../modules/notifications/module.container.js');

const log = getModuleLogger('infrastructure:two-factor-operator');

function readArguments() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      confirm: { type: 'boolean', default: false },
    },
  });
  if (!values.email) {
    throw new Error('Name the account: --email <address>');
  }
  return values;
}

function printSetupCode({ code, expiresAt }) {
  process.stdout.write(
    `\nSetup code (shown only once): ${code}\n` +
      `Valid until ${expiresAt.toISOString()}. Give it to the account's owner in person or over a channel you already trust, never by email to the same account.\n\n`,
  );
}

async function run(command, act) {
  const { email, confirm: isConfirmed } = readArguments();
  const auditLogger = new AuditLogger(new MySqlAuditLogRepository());
  const sessionService = createSessionService({ auditLogger });
  const emailOutboxService = createEmailOutboxService();
  const accountSecurityNotifier = createAccountSecurityNotifier({
    emailOutboxService,
  });
  const { userService } = createUsersContainer({
    auditLogger,
    sessionService,
    accountSecurityNotifier,
  });
  const auth = createAuthContainer({
    userService,
    sessionService,
    accountSecurityNotifier,
    emailOutboxService,
    auditLogger,
  });

  const user = await userService.findByNormalizedEmail(
    email.trim().toLowerCase(),
  );
  if (!user) throw new Error('No account has this address.');
  const target = {
    database: config.database.name,
    userId: user.id,
    roleCodes: await userService.getRoleCodes(user.id),
  };
  if (!isConfirmed) {
    log.info(target, `${command}: nothing changed — add --confirm to do it`);
    return;
  }
  const { setupCode, ...details } = await act(auth, target);
  log.info({ ...target, ...details }, `${command}: done`);
  if (setupCode) printSetupCode(setupCode);
}

/**
 * @param {string} command - the npm script's name, for messages
 * @param {(auth: object, target: { userId: number, roleCodes: string[] }) => Promise<{ setupCode: object|null }>} act
 */
export async function runOperatorCommand(command, act) {
  try {
    await run(command, act);
  } catch (err) {
    log.error({ err }, `${command} failed`);
    process.exitCode = 1;
  } finally {
    await closeMysqlPool();
    await closeRedisConnection();
  }
}
