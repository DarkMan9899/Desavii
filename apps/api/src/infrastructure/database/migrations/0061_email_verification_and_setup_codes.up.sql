-- Verified registration and operator-issued two-factor setup codes
-- (Phase 1.8 closure). Adds tables only; no existing row changes.
--
-- Every date is written and compared by the application (never by NOW()),
-- so the values always share one clock and one time zone.

-- A registration waiting for its email address to be confirmed. It is not
-- an account: `users` gets a row only once the link from the email and the
-- password chosen here were both presented. A row is written whether or not
-- the address already has an account, so nothing about it depends on that.
-- Finished rows are deleted at once, expired ones by an hourly job.
CREATE TABLE IF NOT EXISTS pending_registrations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL,
  normalized_email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  phone VARCHAR(30) NULL,
  token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 hex of the token in the emailed link',
  resend_token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 hex of the token that lets this browser ask for another email',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Wrong passwords presented with the right link',
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uq_pending_registrations_token_hash UNIQUE (token_hash),
  CONSTRAINT uq_pending_registrations_resend_token_hash UNIQUE (resend_token_hash),
  KEY idx_pending_registrations_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- For an account created before verification was required: the link it asked
-- for while signed in. One live link per account.
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL COMMENT 'SHA-256 hex of the token in the emailed link',
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_email_verification_tokens_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The one-time code an operator gives to a person whose role requires
-- two-factor authentication. Without it a password alone could claim the
-- account's first authenticator. One live code per account.
CREATE TABLE IF NOT EXISTS two_factor_setup_codes (
  user_id BIGINT UNSIGNED NOT NULL,
  code_salt BINARY(16) NOT NULL,
  code_hash CHAR(64) NOT NULL COMMENT 'Argon2id (hex) of the code; the code itself is never stored',
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_two_factor_setup_codes_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
