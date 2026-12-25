/**
 * AuthenticationService — public Service for the Auth module.
 *
 * Implements `API_SPECIFICATION.md` §4-7, §27 and Module Catalog #2.
 * Depends on the **Users module's public `UserService`** for account
 * lookup/creation — never a `users` Repository directly
 * (`BACKEND_ARCHITECTURE.md` §4's cross-module rule) — plus its own
 * `refresh_tokens`/`login_history` Repositories, the shared
 * `core/domain/tokenService.js` (Sprint 1, reused unchanged),
 * `passwordHasher.js`, the internal `LoginAttemptTracker`, and the
 * shared `AuditLogger`/`PermissionResolver`.
 *
 * Phase 1.8: a session is opened in one place, `#openSession`, and only
 * after every factor the account needs has been checked
 * (`TwoFactorLoginService`). Session state itself belongs to
 * `SessionService`, new accounts to `RegistrationService`, password recovery
 * to `PasswordResetService`.
 */

import { randomUUID } from 'node:crypto';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../../core/domain/tokenService.js';
import {
  hashPassword,
  verifyPassword,
} from '../../../core/domain/passwordHasher.js';
import {
  AuthenticationError,
  AuthorizationError,
  LockedError,
} from '../../../errors/AppError.js';
import {
  hasSatisfiedTwoFactor,
  isAccountBlocked,
} from '../../../core/domain/twoFactorPolicy.js';
import { hashSecretToken } from '../../../core/domain/secretToken.js';
import { SESSION_END_REASON } from '../../../core/domain/sessionEndReason.js';
import { sessionDeadline } from '../../../core/domain/sessionLifetime.js';

function invalidCredentials() {
  return new AuthenticationError(
    'Invalid email or password.',
    'INVALID_CREDENTIALS',
  );
}

function invalidRefreshToken() {
  return new AuthenticationError(
    'The refresh token is invalid or has expired.',
    'INVALID_REFRESH_TOKEN',
  );
}

export class AuthenticationService {
  #userService;

  #refreshTokenRepository;

  #loginHistoryRepository;

  #loginAttemptTracker;

  #permissionResolver;

  #auditLogger;

  #sessionService;

  #twoFactorLoginService;

  #registrationService;

  // Checked in place of a real hash when no account matches the address, so
  // both answers take the same work (TD-053).
  #decoyPasswordHash;

  constructor({
    userService,
    refreshTokenRepository,
    loginHistoryRepository,
    loginAttemptTracker,
    permissionResolver,
    auditLogger,
    sessionService,
    twoFactorLoginService,
    registrationService,
  }) {
    this.#userService = userService;
    this.#refreshTokenRepository = refreshTokenRepository;
    this.#loginHistoryRepository = loginHistoryRepository;
    this.#loginAttemptTracker = loginAttemptTracker;
    this.#permissionResolver = permissionResolver;
    this.#auditLogger = auditLogger;
    this.#sessionService = sessionService;
    this.#twoFactorLoginService = twoFactorLoginService;
    this.#registrationService = registrationService;
    this.#decoyPasswordHash = hashPassword(randomUUID());
  }

  /**
   * `sid` ties the access token to its session, which every request checks.
   * The refresh token ends with the session (`expiresAt`), never later.
   */
  async #issueTokenPair({ user, familyId, deviceLabel, roles, expiresAt }) {
    const accessToken = signAccessToken({
      sub: user.id,
      sid: familyId,
      roles,
      partnerId: null,
    });
    const refreshToken = signRefreshToken(
      { sub: user.id, familyId, jti: randomUUID() },
      expiresAt,
    );

    await this.#refreshTokenRepository.create({
      userId: user.id,
      familyId,
      tokenHash: hashSecretToken(refreshToken),
      deviceLabel,
      expiresAt,
    });

    return { accessToken, refreshToken, roles };
  }

  /**
   * Opens a new session with its first token pair. Callers have already
   * checked every factor the account needs; `isTwoFactorVerified` records
   * whether a second one was among them. A session this browser was still
   * holding is ended first — its cookie is about to be replaced.
   */
  async #openSession(user, context, { isTwoFactorVerified = false } = {}) {
    if (context.previousRefreshToken) {
      const previous = await this.#refreshTokenRepository.findByTokenHash(
        hashSecretToken(context.previousRefreshToken),
      );
      if (previous) {
        await this.#sessionService.end(
          previous.familyId,
          SESSION_END_REASON.REPLACED,
        );
      }
    }
    const sessionId = randomUUID();
    const roles = await this.#userService.getRoleCodes(user.id);
    const now = new Date();
    const expiresAt = sessionDeadline({ createdAt: now, roleCodes: roles });
    const tokens = await this.#issueTokenPair({
      user,
      familyId: sessionId,
      deviceLabel: context.deviceLabel,
      roles,
      expiresAt,
    });
    await this.#sessionService.open({
      id: sessionId,
      userId: user.id,
      deviceLabel: context.deviceLabel,
      userAgent: context.userAgent,
      twoFactorVerifiedAt: isTwoFactorVerified ? now : null,
      createdAt: now,
      expiresAt,
    });
    return tokens;
  }

  async #recordFailedLogin(userId, context) {
    await this.#loginHistoryRepository.record({
      userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      success: false,
    });
  }

  /** The end of every successful sign-in, with or without a second factor. */
  async #completeLogin(user, context, options) {
    await this.#loginHistoryRepository.record({
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      success: true,
    });
    await this.#userService.recordLogin(user.id);
    const tokens = await this.#openSession(user, context, options);
    await this.#auditLogger.record({
      actorId: user.id,
      action: 'user.logged_in',
      targetType: 'user',
      targetId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
    return { user, ...tokens };
  }

  /**
   * Opens the first session of an account whose address was just proven
   * (`RegistrationService#confirm` creates it).
   */
  async confirmRegistration(input, context = {}) {
    const user = await this.#registrationService.confirm({
      ...input,
      locale: context.locale,
    });
    const tokens = await this.#openSession(user, context);
    await this.#auditLogger.record({
      actorId: user.id,
      action: 'user.registered',
      targetType: 'user',
      targetId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
    return { user, ...tokens };
  }

  /**
   * Checks the password. An account that needs no second factor is signed
   * in; any other receives `challenge` — the next step and a short-lived
   * token for that step only — and no session.
   *
   * Enumeration (TD-053): an unknown address and a wrong password do the
   * same work and give the same answer, and a suspended account is only
   * told so once the password was right.
   *
   * @param {{ email: string, password: string }} input
   * @param {object} [context] - { ipAddress, userAgent, deviceLabel, requestId, previousRefreshToken }
   */
  async login({ email, password }, context = {}) {
    const normalizedEmail = email.trim().toLowerCase();

    if (await this.#loginAttemptTracker.isLocked(normalizedEmail)) {
      throw new LockedError();
    }

    const user = await this.#userService.findByNormalizedEmail(normalizedEmail);
    const isPasswordValid = await verifyPassword(
      user ? user.passwordHash : await this.#decoyPasswordHash,
      password,
    );

    if (!user || !isPasswordValid) {
      await this.#recordFailedLogin(user?.id ?? null, context);
      await this.#loginAttemptTracker.recordFailure(normalizedEmail);
      throw invalidCredentials();
    }

    if (isAccountBlocked(user.statusCode)) {
      await this.#recordFailedLogin(user.id, context);
      throw new AuthorizationError(
        'Your account has been suspended.',
        'ACCOUNT_SUSPENDED',
      );
    }

    await this.#loginAttemptTracker.reset(normalizedEmail);

    const challenge = await this.#twoFactorLoginService.begin(
      user.id,
      await this.#userService.getRoleCodes(user.id),
    );
    if (challenge) return { challenge };

    return this.#completeLogin(user, context);
  }

  /** The account may have been suspended since its password was checked. */
  async #completeTwoFactorLogin(userId, context) {
    const user = await this.#userService.findById(userId);
    if (!user || isAccountBlocked(user.statusCode)) {
      throw new AuthorizationError(
        'Your account has been suspended.',
        'ACCOUNT_SUSPENDED',
      );
    }
    return this.#completeLogin(user, context, { isTwoFactorVerified: true });
  }

  /** Second step of a sign-in: an authenticator code or a recovery code. */
  async verifyTwoFactorLogin(input, context = {}) {
    const { userId, recoveryCodesRemaining } =
      await this.#twoFactorLoginService.verify(input, context);
    const session = await this.#completeTwoFactorLogin(userId, context);
    return { ...session, recoveryCodesRemaining };
  }

  /** Second step of a sign-in for an account that had no authenticator yet. */
  async confirmTwoFactorEnrollment(input, context = {}) {
    const { userId, recoveryCodes } =
      await this.#twoFactorLoginService.confirmEnrollment(input, context);
    const session = await this.#completeTwoFactorLogin(userId, context);
    return { ...session, recoveryCodes };
  }

  /**
   * Implements `API_SPECIFICATION.md` §7's strict single-use rotation
   * with reuse detection: presenting an already-rotated (revoked) token
   * revokes its entire family and forces full re-authentication.
   *
   * Phase 1.8: the session itself must still be live, and must have passed
   * the second factor if the account needs one now — a session opened
   * before the account was given a role that requires it ends here. The new
   * tokens keep the session's deadline (`sessionLifetime.js`).
   */
  async refresh(refreshToken, context = {}) {
    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashSecretToken(refreshToken);
    const record =
      await this.#refreshTokenRepository.findByTokenHash(tokenHash);

    if (!record) {
      throw invalidRefreshToken();
    }

    if (record.revokedAt) {
      await this.#sessionService.end(
        record.familyId,
        SESSION_END_REASON.TOKEN_REUSE,
      );
      await this.#auditLogger.record({
        actorId: record.userId,
        action: 'auth.refresh_token_reuse_detected',
        targetType: 'user',
        targetId: record.userId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        requestId: context.requestId,
      });
      throw new AuthenticationError(
        'This refresh token has already been used. All sessions have been revoked for security.',
        'AUTH_TOKEN_REUSE_DETECTED',
      );
    }

    if (record.expiresAt.getTime() < Date.now()) {
      throw invalidRefreshToken();
    }

    const user = await this.#userService.findById(record.userId ?? payload.sub);
    if (!user || isAccountBlocked(user.statusCode)) {
      throw invalidRefreshToken();
    }
    const roles = await this.#userService.getRoleCodes(user.id);
    const session = await this.#sessionService.findLive(record.familyId, roles);
    if (!session) {
      throw invalidRefreshToken();
    }
    await this.#assertTwoFactorSatisfied(session, roles);

    const expiresAt = sessionDeadline({ ...session, roleCodes: roles });
    const tokens = await this.#issueTokenPair({
      user,
      familyId: record.familyId,
      deviceLabel: record.deviceLabel,
      roles,
      expiresAt,
    });
    const newRecord = await this.#refreshTokenRepository.findByTokenHash(
      hashSecretToken(tokens.refreshToken),
    );
    // Phase 1.3: the presented token is retired only if nothing retired it
    // while this rotation ran — a logout of this session, or a second
    // rotation of the same token. If something did, the token just issued
    // must not outlive it: it is revoked and the refresh is refused.
    const rotated = await this.#refreshTokenRepository.rotate(
      record.id,
      newRecord?.id ?? null,
    );
    if (!rotated) {
      await this.#sessionService.end(
        record.familyId,
        SESSION_END_REASON.TOKEN_REUSE,
      );
      throw invalidRefreshToken();
    }
    await this.#sessionService.recordUse(record.familyId, expiresAt);

    return { user, ...tokens };
  }

  async #assertTwoFactorSatisfied(session, roleCodes) {
    const isSatisfied = hasSatisfiedTwoFactor({
      roleCodes,
      isTwoFactorEnabled: await this.#twoFactorLoginService.isEnabled(
        session.userId,
      ),
      twoFactorVerifiedAt: session.twoFactorVerifiedAt,
    });
    if (isSatisfied) return;
    await this.#sessionService.end(
      session.id,
      SESSION_END_REASON.TWO_FACTOR_REQUIRED,
    );
    throw invalidRefreshToken();
  }

  /**
   * Ends the device session the presented refresh token belongs to —
   * idempotent. Phase 1.3: the whole session (one login on one device) is
   * ended, not only the presented token: a logout that races a rotation may
   * carry the token that rotation just replaced, and its successor must not
   * survive the logout. Other devices' sessions are untouched.
   *
   * Phase 1.8: the refresh token is itself the authorization, so a browser
   * whose access token has expired — or a retry after an offline logout —
   * can still end its session. `context.sessionId` (the access token's
   * session) covers a client that sends no refresh token.
   */
  async logout(refreshToken, context = {}) {
    const record = refreshToken
      ? await this.#refreshTokenRepository.findByTokenHash(
          hashSecretToken(refreshToken),
        )
      : null;
    const sessions = new Map();
    if (context.sessionId) sessions.set(context.sessionId, context.userId);
    if (record) sessions.set(record.familyId, record.userId);

    await Promise.all(
      [...sessions].map(async ([sessionId, userId]) => {
        const wasLive = await this.#sessionService.end(
          sessionId,
          SESSION_END_REASON.SIGNED_OUT,
        );
        if (!wasLive) return;
        await this.#auditLogger.record({
          actorId: userId,
          action: 'user.logged_out',
          targetType: 'user',
          targetId: userId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          requestId: context.requestId,
        });
      }),
    );
    return { revoked: true };
  }

  /** Ends every session of the account — "log out of all devices." */
  async logoutAll(userId, context = {}) {
    const revokedCount = await this.#sessionService.endAllForUser(
      userId,
      SESSION_END_REASON.SIGNED_OUT_ALL,
    );
    await this.#auditLogger.record({
      actorId: userId,
      action: 'user.logged_out_all',
      targetType: 'user',
      targetId: userId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
    return { revokedCount };
  }

  /** GET /auth/me — the canonical "hydrate session state" endpoint. */
  async getPrincipal(userId) {
    const user = await this.#userService.findById(userId);
    if (!user) {
      throw new AuthenticationError();
    }
    const roles = await this.#userService.getRoleCodes(userId);
    const permissions =
      await this.#permissionResolver.resolvePermissions(roles);
    return { user, roles, permissions: [...permissions] };
  }
}

export default AuthenticationService;
