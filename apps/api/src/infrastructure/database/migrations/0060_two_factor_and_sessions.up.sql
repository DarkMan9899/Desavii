-- Two-factor authentication and server-side sessions (Phase 1.8, D07/D27).
--
-- user_sessions: one row per sign-in. `id` is the refresh-token family id
-- (refresh_tokens.family_id) and is carried by the access token as `sid`,
-- so every authenticated request can check that its session is still live.
-- Existing signed-in devices keep working: each family with a live refresh
-- token gets a session row below. It starts at the real sign-in, the family's
-- first token, and ends at most 30 days later (sessionLifetime.js).
--
-- Every date here is written and compared by the application (never by
-- NOW()), so the values always share one clock and one time zone.

CREATE TABLE IF NOT EXISTS user_sessions (
  id CHAR(36) NOT NULL COMMENT 'Same value as refresh_tokens.family_id',
  user_id BIGINT UNSIGNED NOT NULL,
  device_label VARCHAR(255) NULL COMMENT 'From X-Client header / User-Agent, informational only',
  user_agent VARCHAR(512) NULL,
  two_factor_verified_at DATETIME(3) NULL COMMENT 'When this session passed the second factor; NULL if it never did',
  last_used_at DATETIME(3) NOT NULL COMMENT 'Sign-in or latest token refresh',
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  revoked_reason VARCHAR(40) NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_user_sessions_user_id FOREIGN KEY (user_id) REFERENCES users (id),
  KEY idx_user_sessions_user_id_revoked_at (user_id, revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO user_sessions
  (id, user_id, device_label, last_used_at, expires_at, created_at)
SELECT family_id, MAX(user_id), MAX(device_label), MAX(created_at),
       LEAST(MAX(expires_at), MIN(created_at) + INTERVAL 30 DAY), MIN(created_at)
FROM refresh_tokens
GROUP BY family_id
HAVING SUM(revoked_at IS NULL) > 0;

-- One row per account with an active authenticator. The TOTP secret is
-- AES-256-GCM encrypted (TWO_FACTOR_ENCRYPTION_KEY) and bound to the user.
CREATE TABLE IF NOT EXISTS user_two_factor (
  user_id BIGINT UNSIGNED NOT NULL,
  secret_encrypted VARCHAR(512) NOT NULL,
  recovery_salt BINARY(16) NOT NULL COMMENT 'Argon2id salt shared by the current batch of recovery codes',
  last_used_step BIGINT UNSIGNED NULL COMMENT 'Latest accepted TOTP time step; an equal or older one is a replay',
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Consecutive wrong authenticator codes',
  locked_until DATETIME(3) NULL,
  enabled_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_two_factor_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS two_factor_recovery_codes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  code_hash CHAR(64) NOT NULL COMMENT 'Argon2id (hex) of the code; the code itself is never stored',
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uq_two_factor_recovery_codes_user_id_code_hash UNIQUE (user_id, code_hash),
  CONSTRAINT fk_two_factor_recovery_codes_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Short-lived, single-use proof that one step (the password, or a signed-in
-- re-authentication) succeeded. It authorizes only its own `purpose`.
CREATE TABLE IF NOT EXISTS two_factor_challenges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 hex of the raw challenge token',
  user_id BIGINT UNSIGNED NOT NULL,
  purpose VARCHAR(32) NOT NULL COMMENT 'LOGIN_VERIFY, LOGIN_ENROLL, SETUP or REPLACE',
  session_id CHAR(36) NULL COMMENT 'Session a SETUP/REPLACE challenge belongs to',
  secret_encrypted VARCHAR(512) NULL COMMENT 'Pending TOTP secret, not active until confirmed',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME(3) NOT NULL,
  consumed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uq_two_factor_challenges_token_hash UNIQUE (token_hash),
  CONSTRAINT fk_two_factor_challenges_user_id FOREIGN KEY (user_id) REFERENCES users (id),
  KEY idx_two_factor_challenges_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
