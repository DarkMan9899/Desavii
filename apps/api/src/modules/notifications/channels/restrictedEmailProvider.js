/**
 * RestrictedEmailProvider — keeps a real provider away from everybody who
 * has not agreed to receive test messages.
 *
 * Development and staging databases hold demo accounts whose addresses may
 * belong to somebody. Outside production real email therefore goes only to
 * the addresses in `EMAIL_ALLOWED_RECIPIENTS`; every other message is kept
 * by `heldBy` on this machine, so the flows around it work as usual.
 */

import { getModuleLogger } from '../../../logging/logger.js';
import { EmailChannelAdapter } from './emailChannelAdapter.js';

const log = getModuleLogger('notifications:restricted-email');

export class RestrictedEmailProvider extends EmailChannelAdapter {
  #provider;

  #heldBy;

  #allowedRecipients;

  /**
   * @param {object} deps
   * @param {EmailChannelAdapter} deps.provider - sends for real
   * @param {EmailChannelAdapter} deps.heldBy - takes every other message
   * @param {string[]} deps.allowedRecipients - lowercase addresses
   */
  constructor({ provider, heldBy, allowedRecipients }) {
    super();
    this.#provider = provider;
    this.#heldBy = heldBy;
    this.#allowedRecipients = new Set(allowedRecipients);
  }

  get canDeliver() {
    return this.#provider.canDeliver;
  }

  async send(email, recipientEmail, options) {
    if (this.#allowedRecipients.has(recipientEmail.trim().toLowerCase())) {
      return this.#provider.send(email, recipientEmail, options);
    }
    log.info(
      'An email was kept on this machine: its recipient is not in EMAIL_ALLOWED_RECIPIENTS.',
    );
    return this.#heldBy.send(email, recipientEmail, options);
  }
}

export default RestrictedEmailProvider;
