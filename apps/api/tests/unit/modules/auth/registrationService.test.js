/**
 * Phase 1.8 closure: a registration does the same work for a free and a
 * taken address, keeps nothing a client may not choose, and never claims an
 * email that was not sent. HTTP and MySQL proof:
 * `tests/integration/auth/emailVerification.test.js`.
 */

import { describe, test, expect, jest } from '@jest/globals';
import { RegistrationService } from '../../../../src/modules/auth/services/registrationService.js';
import {
  hashPassword,
  verifyPassword,
} from '../../../../src/core/domain/passwordHasher.js';
import { hashSecretToken } from '../../../../src/core/domain/secretToken.js';

const PASSWORD = 'Synthetic!Pass2026';
const INPUT = {
  email: 'Ani@Example.test',
  password: PASSWORD,
  firstName: 'Ани',
  lastName: 'Սարգսյան',
  locale: 'hy',
};
const CONNECTION = { name: 'transaction-connection' };
const MS_PER_MINUTE = 60_000;
const ARMENIAN_LANGUAGE_ID = 2;

function buildService({ account = null, isAllowed = true, ...sender } = {}) {
  const deps = {
    userService: {
      findByNormalizedEmail: jest.fn().mockResolvedValue(account),
      createVerifiedUser: jest.fn(async (fields) => ({ id: 501, ...fields })),
    },
    pendingRegistrationRepository: {
      create: jest.fn(),
      delete: jest.fn(),
      recordAttempt: jest.fn(),
      replaceToken: jest.fn(),
      findByResendTokenHash: jest.fn().mockResolvedValue(null),
      lockByTokenHash: jest.fn().mockResolvedValue(null),
    },
    accountEmailSender: {
      assertAvailable: jest.fn(),
      send: jest.fn(),
      ...sender,
    },
    emailSendLimiter: { allow: jest.fn().mockResolvedValue(isAllowed) },
    runInTransaction: jest.fn((work) => work(CONNECTION)),
    resolveLanguageId: jest.fn().mockResolvedValue(ARMENIAN_LANGUAGE_ID),
  };
  return { service: new RegistrationService(deps), ...deps };
}

async function pendingRegistration(overrides = {}) {
  return {
    id: 9,
    email: INPUT.email,
    normalizedEmail: 'ani@example.test',
    passwordHash: await hashPassword(PASSWORD),
    firstName: 'Ани',
    lastName: 'Սարգսյան',
    phone: null,
    attempts: 0,
    expiresAt: new Date(Date.now() + MS_PER_MINUTE),
    ...overrides,
  };
}

describe('RegistrationService#request', () => {
  test('stores only the named fields, with the password and both tokens hashed', async () => {
    const { service, pendingRegistrationRepository, accountEmailSender } =
      buildService();

    const { resendToken } = await service.request({
      ...INPUT,
      roles: ['ADMIN'],
      roleCode: 'SUPER_ADMIN',
      partnerId: 1,
      isEmailVerified: true,
    });

    const [stored] = pendingRegistrationRepository.create.mock.calls[0];
    expect(Object.keys(stored).sort()).toEqual([
      'createdAt',
      'email',
      'expiresAt',
      'firstName',
      'lastName',
      'normalizedEmail',
      'passwordHash',
      'phone',
      'resendTokenHash',
      'tokenHash',
    ]);
    expect(await verifyPassword(stored.passwordHash, PASSWORD)).toBe(true);
    expect(stored.resendTokenHash).toBe(hashSecretToken(resendToken));
    const [email] = accountEmailSender.send.mock.calls[0];
    expect(email).toMatchObject({
      template: 'auth.registration_confirm',
      locale: 'hy',
      recipient: INPUT.email,
    });
    const linkToken = email.paths.confirmUrl.split('/').at(-1);
    expect(stored.tokenHash).toBe(hashSecretToken(linkToken));
    expect(linkToken).not.toBe(resendToken);
  });

  test('for a taken address does the same work; the email carries no link to confirm', async () => {
    const { service, pendingRegistrationRepository, accountEmailSender } =
      buildService({ account: { id: 7, email: 'ani@example.test' } });

    const result = await service.request(INPUT);

    expect(Object.keys(result).sort()).toEqual(['expiresAt', 'resendToken']);
    expect(pendingRegistrationRepository.create).toHaveBeenCalledTimes(1);
    expect(accountEmailSender.send).toHaveBeenCalledTimes(1);
    const [email] = accountEmailSender.send.mock.calls[0];
    expect(email.template).toBe('auth.registration_account_exists');
    expect(JSON.stringify(email.paths)).not.toContain('verify-email');
  });

  test('writes nothing when no email can be delivered', async () => {
    const outage = new Error('EMAIL_DELIVERY_UNAVAILABLE');
    const { service, userService, pendingRegistrationRepository } =
      buildService({
        assertAvailable: jest.fn(() => {
          throw outage;
        }),
      });

    await expect(service.request(INPUT)).rejects.toBe(outage);
    expect(userService.findByNormalizedEmail).not.toHaveBeenCalled();
    expect(pendingRegistrationRepository.create).not.toHaveBeenCalled();
  });

  test('a refused email is an error, never a success', async () => {
    const refusal = new Error('EMAIL_DELIVERY_FAILED');
    const { service } = buildService({
      send: jest.fn().mockRejectedValue(refusal),
    });
    await expect(service.request(INPUT)).rejects.toBe(refusal);
  });

  test('stops at the limit of emails before looking the address up', async () => {
    const { service, userService, accountEmailSender } = buildService({
      isAllowed: false,
    });
    await expect(service.request(INPUT)).rejects.toMatchObject({
      code: 'EMAIL_LIMIT_REACHED',
      httpStatus: 429,
    });
    expect(userService.findByNormalizedEmail).not.toHaveBeenCalled();
    expect(accountEmailSender.send).not.toHaveBeenCalled();
  });
});

describe('RegistrationService#confirm', () => {
  test('creates a CUSTOMER from the stored registration and uses it up in one transaction', async () => {
    const {
      service,
      userService,
      pendingRegistrationRepository,
      resolveLanguageId,
    } = buildService();
    const registration = await pendingRegistration();
    pendingRegistrationRepository.lockByTokenHash.mockResolvedValue(
      registration,
    );

    await service.confirm({
      token: 'link-token',
      password: PASSWORD,
      locale: 'hy',
    });

    expect(resolveLanguageId).toHaveBeenCalledWith('hy', CONNECTION);
    expect(pendingRegistrationRepository.lockByTokenHash).toHaveBeenCalledWith(
      hashSecretToken('link-token'),
      CONNECTION,
    );
    expect(userService.createVerifiedUser).toHaveBeenCalledWith(
      {
        email: registration.email,
        passwordHash: registration.passwordHash,
        firstName: 'Ани',
        lastName: 'Սարգսյան',
        phone: null,
        preferredLanguageId: ARMENIAN_LANGUAGE_ID,
        roleCode: 'CUSTOMER',
      },
      CONNECTION,
    );
    expect(pendingRegistrationRepository.delete).toHaveBeenCalledWith(
      registration.id,
      CONNECTION,
    );
  });

  test('stores no language when the request names none', async () => {
    const {
      service,
      userService,
      pendingRegistrationRepository,
      resolveLanguageId,
    } = buildService();
    pendingRegistrationRepository.lockByTokenHash.mockResolvedValue(
      await pendingRegistration(),
    );

    await service.confirm({ token: 'link-token', password: PASSWORD });

    expect(resolveLanguageId).not.toHaveBeenCalled();
    expect(userService.createVerifiedUser).toHaveBeenCalledWith(
      expect.objectContaining({ preferredLanguageId: null }),
      CONNECTION,
    );
  });

  test('a wrong password counts and creates nothing', async () => {
    const { service, userService, pendingRegistrationRepository } =
      buildService();
    pendingRegistrationRepository.lockByTokenHash.mockResolvedValue(
      await pendingRegistration(),
    );

    await expect(
      service.confirm({ token: 'link-token', password: 'not it' }),
    ).rejects.toMatchObject({ code: 'REGISTRATION_PASSWORD_INCORRECT' });
    expect(pendingRegistrationRepository.recordAttempt).toHaveBeenCalledTimes(
      1,
    );
    expect(userService.createVerifiedUser).not.toHaveBeenCalled();
  });

  test.each([
    ['unknown', null],
    ['expired', { expiresAt: new Date(Date.now() - 1) }],
    ['spent by wrong passwords', { attempts: 10 }],
  ])(
    'refuses a link that is %s, even with the password',
    async (_case, row) => {
      const { service, userService, pendingRegistrationRepository } =
        buildService();
      pendingRegistrationRepository.lockByTokenHash.mockResolvedValue(
        row && (await pendingRegistration(row)),
      );

      await expect(
        service.confirm({ token: 'link-token', password: PASSWORD }),
      ).rejects.toMatchObject({ code: 'VERIFICATION_LINK_INVALID' });
      expect(userService.createVerifiedUser).not.toHaveBeenCalled();
    },
  );
});
