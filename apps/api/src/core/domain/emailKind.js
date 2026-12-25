/** What an email in `email_outbox` is about, and how its row can end. */

export const EMAIL_KIND = Object.freeze({
  NOTIFICATION: 'NOTIFICATION',
  SECURITY_NOTICE: 'SECURITY_NOTICE',
  PASSWORD_RESET: 'PASSWORD_RESET',
});

export const EMAIL_STATUS = Object.freeze({
  PENDING: 'PENDING',
  /** The provider accepted it. Whether it arrived is in the provider's log. */
  SENT: 'SENT',
  /** The provider refused it in a way that trying again cannot change. */
  FAILED: 'FAILED',
  /** Not accepted in the time it was worth sending. */
  EXPIRED: 'EXPIRED',
  /** There is nothing to say any more, or a newer request replaced it. */
  OBSOLETE: 'OBSOLETE',
});
