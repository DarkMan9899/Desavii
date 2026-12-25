/**
 * AccountEmailSender — the emails somebody is waiting for on the page
 * (Phase 1.8 closure): confirming a registration or an address.
 *
 * It never lets a caller claim more than happened. When no provider can
 * deliver — production without a configured one — `assertAvailable` refuses
 * before anything is written, with the same answer for every address, and a
 * message the provider did not accept is an error, not a success.
 *
 * A link is a credential: it is never logged and never returned.
 */

import { ServiceUnavailableError } from '../../../errors/AppError.js';
import { renderAccountEmail } from './accountEmail.js';

export class AccountEmailSender {
  #emailAdapter;

  constructor({ emailAdapter }) {
    this.#emailAdapter = emailAdapter;
  }

  assertAvailable() {
    if (this.#emailAdapter.canDeliver) return;
    throw new ServiceUnavailableError(
      'Email delivery is not available right now.',
      'EMAIL_DELIVERY_UNAVAILABLE',
    );
  }

  /**
   * @param {object} email - see `renderAccountEmail`, plus `recipient`
   * @throws ServiceUnavailableError when the provider did not accept it
   */
  async send({ recipient, ...email }) {
    const { delivered } = await this.#emailAdapter.send(
      renderAccountEmail(email),
      recipient,
    );
    if (delivered) return;
    throw new ServiceUnavailableError(
      'The email could not be sent. Try again later.',
      'EMAIL_DELIVERY_FAILED',
    );
  }
}

export default AccountEmailSender;
