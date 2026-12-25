/**
 * Auth module Zod validators (Layer 2, BACKEND_ARCHITECTURE.md §10).
 *
 * Field naming deviates from `API_SPECIFICATION.md` §27's literal
 * `full_name` request field: the already-migrated `users` table
 * (Sprint 5) stores separate `first_name`/`last_name` columns, and
 * splitting a single "full name" string into first/last is lossy and
 * ambiguous for many real names — `firstName`/`lastName` map 1:1 onto
 * the accepted schema instead. See docs/SPRINT_6_AUTH_FOUNDATION.md.
 */

import { z } from 'zod';
import { PASSWORD_INPUT_MAX_LENGTH } from '../../../core/domain/passwordPolicy.js';
import { SUPPORTED_LOCALES } from '../../../core/domain/supportedLocales.js';
import { newPasswordSchema } from '../../../validation/newPassword.js';

const passthroughQuery = z.object({}).passthrough();
const passthroughParams = z.object({}).passthrough();

// `users.email`/`normalized_email` are VARCHAR(255) (migration 0002).
const EMAIL_MAX_LENGTH = 255;
const LINK_TOKEN_MAX_LENGTH = 128;

// The language of an account email — there is no signed-in session to read
// a preference from. A client that omits it still gets a working email.
const locale = z.enum(SUPPORTED_LOCALES).default('en');
const linkToken = z.string().trim().min(1).max(LINK_TOKEN_MAX_LENGTH);

export const registerSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(EMAIL_MAX_LENGTH),
    password: newPasswordSchema,
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(3).max(30).optional(),
    locale,
  }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const resendRegistrationSchema = z.object({
  body: z.object({ resend_token: linkToken, locale }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const confirmRegistrationSchema = z.object({
  body: z.object({
    token: linkToken,
    password: z.string().min(1).max(PASSWORD_INPUT_MAX_LENGTH),
  }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const requestEmailVerificationSchema = z.object({
  body: z.object({ locale }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const confirmEmailVerificationSchema = z.object({
  body: z.object({ token: linkToken }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    password: z.string().min(1).max(PASSWORD_INPUT_MAX_LENGTH),
  }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const refreshSchema = z.object({
  // `refresh_token` may instead arrive via the httpOnly cookie web
  // clients rely on (FRONTEND_ARCHITECTURE.md §34.1) — optional here,
  // the controller falls back to req.cookies.
  body: z.object({
    refresh_token: z.string().min(1).optional(),
  }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const requestPasswordResetSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    locale,
  }),
  query: passthroughQuery,
  params: passthroughParams,
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().trim().min(1),
    newPassword: newPasswordSchema,
  }),
  query: passthroughQuery,
  params: passthroughParams,
});
