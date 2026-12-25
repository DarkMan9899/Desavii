/**
 * `authenticate` takes only the caller's and the session's identity from
 * the access token. Everything that can be withdrawn — the session (Phase
 * 1.8, TD-061), the account, the second factor (Phase 1.8, D07) and the
 * global roles (Phase 1.7) — is what the lookup says NOW. Plain mock
 * request objects — no Express app needed (BACKEND_ARCHITECTURE.md §55).
 */

import { describe, test, expect, jest } from '@jest/globals';
import { createAuthenticate } from '../../../src/guards/authenticate.js';
import { signAccessToken } from '../../../src/core/domain/tokenService.js';

const USER_ID = 42;
const SESSION_ID = '5f0c1f5e-3f0a-4a43-9c0f-0f2a7a1d9b10';
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

function liveAccess(overrides = {}) {
  return {
    revokedAt: null,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + MS_PER_MINUTE),
    twoFactorVerifiedAt: null,
    statusCode: 'ACTIVE',
    isTwoFactorEnabled: false,
    isEmailVerified: true,
    roleCodes: ['CUSTOMER'],
    ...overrides,
  };
}

async function authenticate({ token, access }) {
  const loadSessionAccess = jest.fn(async () => {
    if (access instanceof Error) throw access;
    return access;
  });
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  };
  const next = jest.fn();
  await createAuthenticate({ loadSessionAccess })(req, {}, next);
  return { principal: req.principal, next, loadSessionAccess };
}

function tokenWithRoles(roles) {
  return signAccessToken({ sub: USER_ID, sid: SESSION_ID, roles });
}

describe('createAuthenticate (src/guards/authenticate.js)', () => {
  test('identifies the caller and session, with the current roles instead of the token’s', async () => {
    const { principal, next, loadSessionAccess } = await authenticate({
      token: tokenWithRoles(['CUSTOMER', 'MARKETING']),
      access: liveAccess(),
    });

    expect(loadSessionAccess).toHaveBeenCalledWith(SESSION_ID, USER_ID);
    expect(principal).toEqual({
      userId: USER_ID,
      sessionId: SESSION_ID,
      roles: ['CUSTOMER'],
      isEmailVerified: true,
      partnerId: null,
    });
    expect(next).toHaveBeenCalledWith();
  });

  test('carries whether the address is verified right now', async () => {
    const { principal } = await authenticate({
      token: tokenWithRoles(['CUSTOMER']),
      access: liveAccess({ isEmailVerified: false }),
    });
    expect(principal.isEmailVerified).toBe(false);
  });

  test('a role granted after sign-in applies on the next request', async () => {
    const { principal } = await authenticate({
      token: tokenWithRoles(['CUSTOMER']),
      access: liveAccess({ roleCodes: ['CUSTOMER', 'SUPPORT'] }),
    });
    expect(principal.roles).toEqual(['CUSTOMER', 'SUPPORT']);
  });

  test.each([
    ['the session does not exist', null],
    ['the session was ended', liveAccess({ revokedAt: new Date() })],
    ['the session expired', liveAccess({ expiresAt: new Date(0) })],
    [
      'a privileged session is older than 24 hours, whatever end is stored',
      liveAccess({
        createdAt: new Date(Date.now() - MS_PER_DAY),
        roleCodes: ['CUSTOMER', 'ADMIN'],
        isTwoFactorEnabled: true,
        twoFactorVerifiedAt: new Date(),
      }),
    ],
    [
      'an ordinary session is older than 30 days, whatever end is stored',
      liveAccess({ createdAt: new Date(Date.now() - 30 * MS_PER_DAY) }),
    ],
    ['the account is suspended', liveAccess({ statusCode: 'SUSPENDED' })],
    ['the account is banned', liveAccess({ statusCode: 'BANNED' })],
    [
      'the account has a second factor this session did not pass',
      liveAccess({ isTwoFactorEnabled: true }),
    ],
    [
      'the account must use a second factor and has none',
      liveAccess({ roleCodes: ['CUSTOMER', 'ADMIN'] }),
    ],
  ])('is anonymous when %s', async (_name, access) => {
    const { principal, next } = await authenticate({
      token: tokenWithRoles(['ADMIN']),
      access,
    });
    expect(principal).toBeUndefined();
    expect(next).toHaveBeenCalledWith();
  });

  test('a privileged session that passed the second factor is accepted', async () => {
    const { principal } = await authenticate({
      token: tokenWithRoles(['ADMIN']),
      access: liveAccess({
        roleCodes: ['ADMIN'],
        isTwoFactorEnabled: true,
        twoFactorVerifiedAt: new Date(),
      }),
    });
    expect(principal.roles).toEqual(['ADMIN']);
  });

  test.each([
    ['no token', undefined],
    ['an invalid token', 'not-a-real-token'],
    [
      'a token without a session, as issued before Phase 1.8',
      signAccessToken({ sub: USER_ID, roles: ['ADMIN'] }),
    ],
  ])('is anonymous with %s and looks nothing up', async (_name, token) => {
    const { principal, next, loadSessionAccess } = await authenticate({
      token,
      access: liveAccess(),
    });
    expect(principal).toBeUndefined();
    expect(loadSessionAccess).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });

  test('forwards a lookup failure to the error handler instead of trusting the token', async () => {
    const failure = new Error('database unavailable');
    const { principal, next } = await authenticate({
      token: tokenWithRoles(['ADMIN']),
      access: failure,
    });
    expect(principal).toBeUndefined();
    expect(next).toHaveBeenCalledWith(failure);
  });
});
