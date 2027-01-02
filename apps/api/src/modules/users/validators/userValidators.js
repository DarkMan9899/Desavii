/**
 * Users module Zod validators (Layer 2, BACKEND_ARCHITECTURE.md §10) —
 * structural/format validation only, from the request payload alone.
 * The avatar endpoint (`POST /users/:id/avatar`) uses a raw binary body
 * (`express.raw()`, scoped in `module.routes.js`), so it has no Zod
 * schema here — its MIME-type/size checks live in `mediaConstraints.js`
 * (Sprint 5) and are enforced in `UserService.setAvatar`.
 */

import { z } from 'zod';
import { PASSWORD_INPUT_MAX_LENGTH } from '../../../core/domain/passwordPolicy.js';
import { SORT_ORDERS } from '../../../infrastructure/database/pagination.js';
import { newPasswordSchema } from '../../../validation/newPassword.js';

const userIdParams = z.object({ id: z.coerce.number().int().positive() });
const passthroughQuery = z.object({}).passthrough();

// Phase 11 Admin Platform: PENDING_DELETION is deliberately excluded —
// that is a self-service account-deletion state (Sprint 6), never an
// admin-initiated one.
export const ADMIN_SETTABLE_USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'BANNED'];

// An admin cannot set it, but must be able to find the accounts in it.
const LISTED_USER_STATUSES = [
  ...ADMIN_SETTABLE_USER_STATUSES,
  'PENDING_DELETION',
];

// Seed `004_roles_and_permissions.js`.
const LISTED_ROLES = [
  'CUSTOMER',
  'MANAGER',
  'MARKETING',
  'SUPPORT',
  'MODERATOR',
  'ADMIN',
  'SUPER_ADMIN',
];

export const listUsersQuerySchema = z.object({
  params: z.object({}).passthrough(),
  query: z.object({
    keyword: z.string().trim().min(1).max(255).optional(),
    status: z.enum(LISTED_USER_STATUSES).optional(),
    role: z.enum(LISTED_ROLES).optional(),
    sort: z.enum(SORT_ORDERS).optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
  body: z.any(),
});

export const userIdParamsSchema = z.object({
  params: userIdParams,
  query: passthroughQuery,
  body: z.any(),
});

export const updateUserStatusSchema = z.object({
  params: userIdParams,
  query: passthroughQuery,
  body: z.object({
    status: z.enum(ADMIN_SETTABLE_USER_STATUSES),
  }),
});

export const updateProfileSchema = z.object({
  params: userIdParams,
  query: passthroughQuery,
  body: z
    .object({
      firstName: z.string().trim().min(1).max(100).optional(),
      lastName: z.string().trim().min(1).max(100).optional(),
      // `null` takes the number away again.
      phone: z.string().trim().min(3).max(30).nullable().optional(),
      preferredLanguageId: z.coerce.number().int().positive().optional(),
      preferredCurrencyId: z.coerce.number().int().positive().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided.',
    }),
});

export const changePasswordSchema = z.object({
  params: userIdParams,
  query: passthroughQuery,
  body: z.object({
    currentPassword: z.string().min(1).max(PASSWORD_INPUT_MAX_LENGTH),
    newPassword: newPasswordSchema,
  }),
});

export const avatarParamsSchema = z.object({
  params: userIdParams,
  query: passthroughQuery,
  body: z.any(),
});
