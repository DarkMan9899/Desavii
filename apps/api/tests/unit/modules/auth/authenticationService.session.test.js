/**
 * Phase 1.3 (logout and session lifecycle): `AuthenticationService#logout`
 * ends the whole device session (the presented token's family), so a
 * logout that races a rotation cannot leave the rotated successor alive;
 * a rotation that loses a race to a logout (or to a second rotation of the
 * same token) is refused and its new token revoked; other sessions of the
 * same account are never touched. HTTP-level proof:
 * `tests/integration/auth/sessionLifecycle.test.js`.
 */

import { createHash, randomUUID } from 'node:crypto';
import { describe, test, expect, jest } from '@jest/globals';
import { AuthenticationService } from '../../../../src/modules/auth/services/authenticationService.js';
import { signRefreshToken } from '../../../../src/core/domain/tokenService.js';

const USER = { id: 77, email: 'session@example.test', statusCode: 'ACTIVE' };
const SESSION_LIFETIME_MS = 60_000;

/** In-memory stand-in for the MySQL repository, same semantics. */
function createTokenStore() {
  const rows = [];
  let nextId = 1;
  function revokeWhere(predicate) {
    let count = 0;
    rows.forEach((row, index) => {
      if (predicate(row) && !row.revokedAt) {
        rows[index] = { ...row, revokedAt: new Date() };
        count += 1;
      }
    });
    return count;
  }
  return {
    rows,
    async create(entry) {
      const row = {
        id: nextId,
        revokedAt: null,
        replacedByTokenId: null,
        ...entry,
      };
      nextId += 1;
      rows.push(row);
      return row;
    },
    async findByTokenHash(tokenHash) {
      const row = rows.find((candidate) => candidate.tokenHash === tokenHash);
      return row ? { ...row } : null;
    },
    async rotate(id, replacedByTokenId) {
      const index = rows.findIndex((row) => row.id === id && !row.revokedAt);
      if (index === -1) return false;
      rows[index] = {
        ...rows[index],
        revokedAt: new Date(),
        replacedByTokenId,
      };
      return true;
    },
    async revokeFamily(familyId) {
      return revokeWhere((row) => row.familyId === familyId);
    },
  };
}

/** A session is live while its family still has a live token. */
function createSessionService(tokenStore) {
  const createdAt = new Date();
  function isLive(id) {
    return tokenStore.rows.some((r) => r.familyId === id && !r.revokedAt);
  }
  return {
    async findLive(id) {
      return isLive(id)
        ? { id, userId: USER.id, createdAt, twoFactorVerifiedAt: null }
        : null;
    },
    async end(id) {
      return (await tokenStore.revokeFamily(id)) > 0;
    },
    recordUse: jest.fn(),
  };
}

function buildService(tokenStore = createTokenStore()) {
  const auditLogger = { record: jest.fn() };
  const service = new AuthenticationService({
    userService: {
      findById: jest.fn().mockResolvedValue(USER),
      getRoleCodes: jest.fn().mockResolvedValue(['CUSTOMER']),
      findByEmailWithPassword: jest.fn(),
    },
    refreshTokenRepository: tokenStore,
    loginHistoryRepository: { record: jest.fn() },
    loginAttemptTracker: {},
    permissionResolver: {},
    auditLogger,
    sessionService: createSessionService(tokenStore),
    twoFactorLoginService: { isEnabled: jest.fn().mockResolvedValue(false) },
  });
  return { service, tokenStore, auditLogger };
}

/**
 * Starts a session (one token family, as a login does) and returns its
 * real signed refresh token, stored the way the service stores tokens.
 */
async function startSession(tokenStore, familyId) {
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  const token = signRefreshToken(
    { sub: USER.id, familyId, jti: randomUUID() },
    expiresAt,
  );
  await tokenStore.create({
    userId: USER.id,
    familyId,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    deviceLabel: null,
    expiresAt,
  });
  return token;
}

async function liveTokens(tokenStore, familyId) {
  return tokenStore.rows.filter((r) => r.familyId === familyId && !r.revokedAt);
}

describe('AuthenticationService#logout (Phase 1.3)', () => {
  test('revokes every live token of the presented token’s session, including a rotated successor', async () => {
    const { service, tokenStore, auditLogger } = buildService();
    // The session has already rotated once: the first token is retired
    // and its successor is the one the browser now holds.
    const { refreshToken: successor } = await service.refresh(
      await startSession(tokenStore, 'family-a'),
    );
    const stale = tokenStore.rows.find(
      (r) => r.familyId === 'family-a' && r.revokedAt,
    );

    await service.logout(successor);

    expect(await liveTokens(tokenStore, 'family-a')).toHaveLength(0);
    expect(stale).toBeDefined();
    expect(auditLogger.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'user.logged_out', actorId: USER.id }),
    );
  });

  test('a logout carrying the token a concurrent rotation just replaced still ends the rotated session', async () => {
    const { service, tokenStore } = buildService();
    const presented = await startSession(tokenStore, 'family-b');
    const { refreshToken: rotated } = await service.refresh(presented);

    await service.logout(presented);

    await expect(service.refresh(rotated)).rejects.toMatchObject({
      code: expect.stringMatching(
        /INVALID_REFRESH_TOKEN|AUTH_TOKEN_REUSE_DETECTED/,
      ),
    });
    expect(await liveTokens(tokenStore, 'family-b')).toHaveLength(0);
  });

  test('never touches the account’s other sessions', async () => {
    const { service, tokenStore } = buildService();
    const mine = await startSession(tokenStore, 'family-c');
    await startSession(tokenStore, 'family-d');

    await service.logout(mine);

    expect(await liveTokens(tokenStore, 'family-c')).toHaveLength(0);
    expect(await liveTokens(tokenStore, 'family-d')).toHaveLength(1);
  });

  test('is idempotent and records the logout only once', async () => {
    const { service, tokenStore, auditLogger } = buildService();
    const token = await startSession(tokenStore, 'family-e');

    await expect(service.logout(token)).resolves.toEqual({ revoked: true });
    await expect(service.logout(token)).resolves.toEqual({ revoked: true });
    await expect(service.logout(null)).resolves.toEqual({ revoked: true });

    const loggedOut = auditLogger.record.mock.calls.filter(
      ([entry]) => entry.action === 'user.logged_out',
    );
    expect(loggedOut).toHaveLength(1);
  });
});

describe('AuthenticationService#refresh rotation race (Phase 1.3)', () => {
  test('a rotation whose token was revoked while it ran is refused and its new token revoked', async () => {
    const { service, tokenStore } = buildService();
    const presented = await startSession(tokenStore, 'family-f');
    const realRotate = tokenStore.rotate;
    // A logout of this session lands between the rotation's check and its
    // final retirement of the presented token.
    tokenStore.rotate = async (id, replacedBy) => {
      await tokenStore.revokeFamily('family-f');
      return realRotate(id, replacedBy);
    };

    await expect(service.refresh(presented)).rejects.toMatchObject({
      code: 'INVALID_REFRESH_TOKEN',
    });
    expect(await liveTokens(tokenStore, 'family-f')).toHaveLength(0);
  });

  test('an uncontested rotation still issues a working successor', async () => {
    const { service, tokenStore } = buildService();
    const presented = await startSession(tokenStore, 'family-g');

    const { refreshToken } = await service.refresh(presented);
    const next = await service.refresh(refreshToken);

    expect(next.refreshToken).toEqual(expect.any(String));
    expect(await liveTokens(tokenStore, 'family-g')).toHaveLength(1);
  });
});
