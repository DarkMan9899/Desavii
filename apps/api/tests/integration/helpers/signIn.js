/**
 * Signs a fixture account in through the real API, including the second
 * factor when the account needs one (Phase 1.8). Admin, Super Admin and
 * Moderator fixtures are enrolled for real: nothing in the API is relaxed
 * for tests.
 *
 * What a test may do that a client cannot is read the test database: the
 * authenticator secret of an account another test file enrolled is
 * decrypted from it, and the "code already used" marker is cleared so that
 * two sign-ins within the same 30 seconds do not have to wait. Tests about
 * replayed codes use `twoFactorCode` and the endpoints directly instead.
 *
 * The API modules are loaded when first needed, not at import: some test
 * files set environment variables before they load the app's configuration.
 */

import request from 'supertest';
import { TOTP } from 'otpauth';

const AUTH = '/api/v1/auth';
const HTTP_OK = 200;

async function queryDatabase(sql, params) {
  const { getMysqlPool } =
    await import('../../../src/infrastructure/database/mysqlPool.js');
  const [rows] = await getMysqlPool().query(sql, params);
  return rows;
}

/** The current authenticator code for `secret`, as an app would show it. */
export function twoFactorCode(secret, timestamp = Date.now()) {
  return new TOTP({ secret }).generate({ timestamp });
}

async function readStoredSecret(email) {
  const { decryptTwoFactorSecret } =
    await import('../../../src/infrastructure/security/twoFactorSecretCipher.js');
  const rows = await queryDatabase(
    `SELECT tf.user_id, tf.secret_encrypted
     FROM user_two_factor tf JOIN users u ON u.id = tf.user_id
     WHERE u.normalized_email = ?`,
    [email.toLowerCase()],
  );
  return {
    userId: rows[0].user_id,
    secret: decryptTwoFactorSecret(rows[0].secret_encrypted, rows[0].user_id),
  };
}

function post(app, path, client, body) {
  const req = request(app).post(`${AUTH}${path}`);
  if (client) req.set('X-Client', client);
  return req.send(body);
}

async function verify(app, client, email, challengeToken) {
  const { userId, secret } = await readStoredSecret(email);
  await queryDatabase(
    'UPDATE user_two_factor SET last_used_step = NULL WHERE user_id = ?',
    [userId],
  );
  return post(app, '/two-factor/verify', client, {
    challenge_token: challengeToken,
    code: twoFactorCode(secret),
  });
}

/**
 * Issues a setup code exactly as `npm run auth:issue-setup-code` does: a
 * first enrollment is impossible without one, for tests too.
 */
export async function issueSetupCode(email) {
  const [
    { AuditLogger },
    { MySqlAuditLogRepository },
    users,
    auth,
    notifications,
  ] = await Promise.all([
    import('../../../src/core/domain/auditLogger.js'),
    import('../../../src/infrastructure/database/repositories/auditLogRepository.js'),
    import('../../../src/modules/users/module.container.js'),
    import('../../../src/modules/auth/module.container.js'),
    import('../../../src/modules/notifications/module.container.js'),
  ]);
  const auditLogger = new AuditLogger(new MySqlAuditLogRepository());
  const sessionService = auth.createSessionService({ auditLogger });
  const { userService } = users.default({ auditLogger, sessionService });
  const { setupCodeService } = auth.default({
    userService,
    sessionService,
    emailOutboxService: notifications.createEmailOutboxService(),
    auditLogger,
  });
  const { id: userId } = await userService.findByNormalizedEmail(
    email.toLowerCase(),
  );
  const { code } = await setupCodeService.issueByOperator({
    userId,
    roleCodes: await userService.getRoleCodes(userId),
  });
  return code;
}

/**
 * The code cancels the sign-in steps begun before it, so it is issued first
 * and the password is given again.
 */
async function enroll(app, client, credentials) {
  const setupCode = await issueSetupCode(credentials.email);
  const login = await post(app, '/login', client, credentials);
  const { challenge_token: challengeToken } = login.body.data;
  const started = await post(app, '/two-factor/enrollment/start', client, {
    challenge_token: challengeToken,
    setup_code: setupCode,
  });
  return post(app, '/two-factor/enrollment/confirm', client, {
    challenge_token: challengeToken,
    code: twoFactorCode(started.body.data.secret),
  });
}

/**
 * @returns {Promise<import('supertest').Response>} the response that carries
 *   the session — or the refused login itself, for a test to inspect
 */
export async function signIn(app, { email, password }, { client } = {}) {
  const login = await post(app, '/login', client, { email, password });
  if (login.status !== HTTP_OK || !login.body.data.next_step) return login;
  const { next_step: nextStep, challenge_token: token } = login.body.data;
  return nextStep === 'TWO_FACTOR_ENROLLMENT'
    ? enroll(app, client, { email, password })
    : verify(app, client, email, token);
}
