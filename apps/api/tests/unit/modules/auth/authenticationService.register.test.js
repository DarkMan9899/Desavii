/**
 * Phase 1.8 closure: `AuthenticationService#confirmRegistration` opens a
 * session only for an account `RegistrationService` has just created. What
 * that account may contain is `registrationService.test.js`.
 */

import { describe, test, expect, jest } from '@jest/globals';
import { AuthenticationService } from '../../../../src/modules/auth/services/authenticationService.js';

const NEW_USER = { id: 501, email: 'ani@example.test' };
const INPUT = { token: 'link-token', password: 'Synthetic!Pass2026' };

function buildService(confirm) {
  const registrationService = { confirm };
  const sessionService = { open: jest.fn(), end: jest.fn() };
  const auditLogger = { record: jest.fn() };
  const service = new AuthenticationService({
    userService: { getRoleCodes: jest.fn().mockResolvedValue(['CUSTOMER']) },
    refreshTokenRepository: { create: jest.fn() },
    loginHistoryRepository: { record: jest.fn() },
    loginAttemptTracker: {},
    permissionResolver: {},
    auditLogger,
    sessionService,
    twoFactorLoginService: {},
    registrationService,
  });
  return { service, registrationService, sessionService, auditLogger };
}

describe('AuthenticationService#confirmRegistration', () => {
  test('opens the first session of the created account and records it', async () => {
    const { service, registrationService, sessionService, auditLogger } =
      buildService(jest.fn().mockResolvedValue(NEW_USER));

    const result = await service.confirmRegistration(INPUT, {
      requestId: 'req-1',
      locale: 'hy',
    });

    expect(registrationService.confirm).toHaveBeenCalledWith({
      ...INPUT,
      locale: 'hy',
    });
    expect(result).toMatchObject({ user: NEW_USER, roles: ['CUSTOMER'] });
    expect(sessionService.open).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: NEW_USER.id,
        twoFactorVerifiedAt: null,
      }),
    );
    expect(auditLogger.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'user.registered',
        targetId: NEW_USER.id,
      }),
    );
  });

  test('opens no session when the registration cannot be confirmed', async () => {
    const refusal = new Error('link is no longer valid');
    const { service, sessionService, auditLogger } = buildService(
      jest.fn().mockRejectedValue(refusal),
    );

    await expect(service.confirmRegistration(INPUT)).rejects.toBe(refusal);
    expect(sessionService.open).not.toHaveBeenCalled();
    expect(auditLogger.record).not.toHaveBeenCalled();
  });
});
