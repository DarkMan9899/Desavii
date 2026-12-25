/**
 * Phase 1.2 and 1.8 (registration): `UserService#createVerifiedUser` writes
 * the account, its verified address and its single default role in the
 * caller's transaction, and reports every duplicate address — including one
 * only the unique index catches, when two confirmations race past the
 * lookup — as `EMAIL_ALREADY_EXISTS`. The real MySQL path (transaction,
 * unique index, concurrent requests) is covered by
 * `tests/integration/auth/registration.test.js`.
 */

import { describe, test, expect, jest } from '@jest/globals';
import { ConflictError } from '../../../../src/errors/AppError.js';
import { UserService } from '../../../../src/modules/users/services/userService.js';

const TRANSACTION = { name: 'transaction-connection' };
const CREATED_USER = { id: 41, email: 'Ani@Example.test' };
const INPUT = {
  email: 'Ani@Example.test',
  passwordHash: 'argon2-hash',
  firstName: 'Անի',
  lastName: 'Сергеева',
  roleCode: 'CUSTOMER',
  preferredLanguageId: 2,
};

function buildService(overrides = {}) {
  const userRepository = {
    findByNormalizedEmail: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue(CREATED_USER),
    markEmailVerified: jest.fn().mockResolvedValue(undefined),
    assignRole: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const service = new UserService({
    userRepository,
    storageProvider: {},
    auditLogger: { record: jest.fn() },
    permissionResolver: { hasPermission: jest.fn() },
  });
  return { service, userRepository };
}

describe('UserService#createVerifiedUser', () => {
  test("creates the account, its verified address and its default role in the caller's transaction", async () => {
    const { service, userRepository } = buildService();

    const user = await service.createVerifiedUser(INPUT, TRANSACTION);

    expect(user).toEqual({ ...CREATED_USER, isEmailVerified: true });
    expect(userRepository.findByNormalizedEmail).toHaveBeenCalledWith(
      'ani@example.test',
      TRANSACTION,
    );
    expect(userRepository.create).toHaveBeenCalledWith(
      {
        email: 'Ani@Example.test',
        normalizedEmail: 'ani@example.test',
        passwordHash: 'argon2-hash',
        firstName: 'Անի',
        lastName: 'Сергеева',
        phone: null,
        preferredLanguageId: 2,
      },
      TRANSACTION,
    );
    expect(userRepository.markEmailVerified).toHaveBeenCalledWith(
      CREATED_USER.id,
      TRANSACTION,
    );
    expect(userRepository.assignRole).toHaveBeenCalledWith(
      CREATED_USER.id,
      'CUSTOMER',
      TRANSACTION,
    );
  });

  test('a failed role assignment reaches the caller, whose transaction then writes nothing', async () => {
    const roleFailure = new Error('role_user write failed');
    const { service } = buildService({
      assignRole: jest.fn().mockRejectedValue(roleFailure),
    });

    await expect(service.createVerifiedUser(INPUT, TRANSACTION)).rejects.toBe(
      roleFailure,
    );
  });

  test('an address that already has an account is rejected with EMAIL_ALREADY_EXISTS before anything is written', async () => {
    const { service, userRepository } = buildService({
      findByNormalizedEmail: jest.fn().mockResolvedValue({ id: 7 }),
    });

    await expect(
      service.createVerifiedUser(
        { ...INPUT, email: '  ANI@example.TEST ' },
        TRANSACTION,
      ),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_EXISTS', httpStatus: 409 });
    expect(userRepository.findByNormalizedEmail).toHaveBeenCalledWith(
      'ani@example.test',
      TRANSACTION,
    );
    expect(userRepository.create).not.toHaveBeenCalled();
    expect(userRepository.assignRole).not.toHaveBeenCalled();
  });

  test('a concurrent duplicate caught only by the unique index is reported as EMAIL_ALREADY_EXISTS, never the generic CONFLICT', async () => {
    const { service, userRepository } = buildService({
      create: jest
        .fn()
        .mockRejectedValue(new ConflictError('This record already exists.')),
    });

    await expect(
      service.createVerifiedUser(INPUT, TRANSACTION),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_EXISTS', httpStatus: 409 });
    expect(userRepository.assignRole).not.toHaveBeenCalled();
  });
});
