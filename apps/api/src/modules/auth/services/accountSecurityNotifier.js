/**
 * AccountSecurityNotifier — tells the account's owner by email that its
 * password or second factor changed (TD-086), so that a takeover does not
 * stay unnoticed until the next sign-in.
 *
 * The change has already happened, so nothing here can fail it: `notify`
 * never rejects. A caller that answers a person does not wait for it. The
 * notice goes through the email outbox, so an outage only delays it. It is
 * not counted by `EmailSendLimiter` — otherwise an attacker could use up the
 * limit first and then change the account in silence — and it has no off
 * switch in the notification preferences. It carries no token and no code.
 */

import { EMAIL_KIND } from '../../../core/domain/emailKind.js';
import { findLanguageCodeById } from '../../../infrastructure/database/repositories/languageRepository.js';
import { getModuleLogger } from '../../../logging/logger.js';
import { renderAccountEmail } from './accountEmail.js';

const log = getModuleLogger('auth');

async function compose({ payload, locale }) {
  return renderAccountEmail({
    template: 'auth.security_changed',
    values: {
      change: payload.change,
      changedAt: new Date(payload.changedAt),
    },
    paths: { resetUrl: '/auth/forgot-password', contactUrl: '/contact' },
    locale,
  });
}

export class AccountSecurityNotifier {
  #emailOutboxService;

  #resolveLanguageCode;

  constructor({
    emailOutboxService,
    resolveLanguageCode = findLanguageCodeById,
  }) {
    this.#emailOutboxService = emailOutboxService;
    this.#resolveLanguageCode = resolveLanguageCode;
    emailOutboxService.registerComposer(EMAIL_KIND.SECURITY_NOTICE, compose);
  }

  /** The language saved in the profile, else the one the site was used in. */
  async #localeFor(user, requestLocale) {
    if (!user.preferredLanguageId && requestLocale) return requestLocale;
    return this.#resolveLanguageCode(user.preferredLanguageId);
  }

  /**
   * @param {object} notice
   * @param {{ id: number, email: string, preferredLanguageId: number|null }} notice.user
   * @param {string} notice.change - an `ACCOUNT_SECURITY_CHANGE`
   * @param {string|null} [notice.locale] - the language of the request
   */
  async notify({ user, change, locale = null }) {
    const changedAt = new Date();
    try {
      const emailId = await this.#emailOutboxService.enqueue({
        kind: EMAIL_KIND.SECURITY_NOTICE,
        userId: user.id,
        recipientEmail: user.email,
        locale: await this.#localeFor(user, locale),
        payload: { change, changedAt },
      });
      await this.#emailOutboxService.deliver(emailId);
    } catch (err) {
      log.error({ err, userId: user.id, change }, 'security notice not sent');
    }
  }
}

export default AccountSecurityNotifier;
