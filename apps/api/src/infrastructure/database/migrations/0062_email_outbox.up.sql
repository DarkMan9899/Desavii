-- Emails the API owes somebody (Phase 01 closure, TD-096). A row is written
-- when the event happens and stays PENDING until the provider accepts the
-- email or it is no longer worth sending, so neither an outage of the
-- provider or of Redis nor a restart loses it. Adds a table only.
--
-- The table never holds a link, a token or a finished text: they are made at
-- the moment of sending. Dates are written and compared by the application.
CREATE TABLE IF NOT EXISTS email_outbox (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  idempotency_key CHAR(36) NOT NULL COMMENT 'Sent with every try, so the provider can recognise a repeat',
  kind VARCHAR(30) NOT NULL COMMENT 'NOTIFICATION | SECURITY_NOTICE | PASSWORD_RESET',
  user_id BIGINT UNSIGNED NOT NULL,
  notification_id BIGINT UNSIGNED NULL COMMENT 'Set for NOTIFICATION; one email per notification',
  recipient_email VARCHAR(255) NOT NULL,
  locale CHAR(2) NOT NULL,
  payload JSON NULL COMMENT 'What the text needs besides the notification; never a secret',
  status VARCHAR(10) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING | SENT | FAILED | EXPIRED | OBSOLETE',
  attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL COMMENT 'Not sent after this moment',
  last_error VARCHAR(100) NULL COMMENT 'Reason code of the latest failed try',
  provider_message_id VARCHAR(100) NULL,
  finished_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uq_email_outbox_notification_id UNIQUE (notification_id),
  CONSTRAINT fk_email_outbox_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_email_outbox_notification_id FOREIGN KEY (notification_id) REFERENCES notifications (id) ON DELETE CASCADE,
  KEY idx_email_outbox_status_next_attempt_at (status, next_attempt_at),
  KEY idx_email_outbox_finished_at (finished_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
