/**
 * Auth module response DTOs (BACKEND_ARCHITECTURE.md Ch.9).
 *
 * `password_hash` is a `UserRecord` field that must never cross this
 * boundary — `toUserDto` is the one place that shapes a domain User into
 * what the wire format is allowed to contain.
 *
 * Phase 8 (Auth / User Dashboard): `avatar_url`, `preferred_language_id`,
 * and `preferred_currency_id` were added additively so `GET /auth/me`'s
 * embedded user is consistent with `userController.js`'s own
 * `toUserResponse` (which already returned the latter two) — the frontend
 * Profile page prefills entirely from `AuthContext`, no second fetch.
 */

export function toUserDto(user) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    phone: user.phone,
    avatar_media_id: user.avatarMediaId,
    avatar_url: user.avatarUrl,
    preferred_language_id: user.preferredLanguageId,
    preferred_currency_id: user.preferredCurrencyId,
    is_email_verified: user.isEmailVerified,
    is_phone_verified: user.isPhoneVerified,
    created_at: user.createdAt,
    updated_at: user.updatedAt,
  };
}

export function toAuthResponseDto({ user, accessToken, refreshToken }) {
  return {
    user: toUserDto(user),
    access_token: accessToken,
    refresh_token: refreshToken,
  };
}

/** A registration that waits for its email address to be confirmed. */
export function toRegistrationDto({ resendToken, expiresAt }) {
  return {
    next_step: 'EMAIL_VERIFICATION',
    resend_token: resendToken,
    expires_at: expiresAt,
  };
}

/** A login that needs a second factor: what comes next, and its token. */
export function toChallengeDto({ nextStep, token, expiresAt }) {
  return {
    next_step: nextStep,
    challenge_token: token,
    expires_at: expiresAt,
  };
}

/** What an authenticator app needs: the QR address and the key to type. */
export function toEnrollmentDto({ secret, uri }) {
  return { secret, otpauth_uri: uri };
}

export function toTwoFactorStatusDto(status) {
  return {
    is_enabled: status.isEnabled,
    is_mandatory: status.isMandatory,
    enabled_at: status.enabledAt,
    recovery_codes_remaining: status.recoveryCodesRemaining,
  };
}

export function toSessionDto(session) {
  return {
    id: session.id,
    is_current: session.isCurrent,
    user_agent: session.userAgent ?? session.deviceLabel,
    created_at: session.createdAt,
    last_used_at: session.lastUsedAt,
  };
}

export function toPrincipalDto({ user, roles, permissions }) {
  return {
    user: toUserDto(user),
    roles,
    permissions,
  };
}
