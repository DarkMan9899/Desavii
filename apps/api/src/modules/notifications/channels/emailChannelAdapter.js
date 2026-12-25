/**
 * EmailChannelAdapter port (Phase 13).
 *
 * The whole point of this interface: `NotificationDeliveryService` (and
 * therefore every business module publishing an event) never knows or
 * cares which concrete provider is behind it. Swapping the default
 * `ConsoleEmailProvider` for a real SendGrid/Resend/SES/SMTP
 * implementation later means writing one new class implementing this
 * exact `send()` shape and changing one line in `module.container.js` —
 * zero changes anywhere else.
 */

/* eslint-disable class-methods-use-this, no-unused-vars */
export class EmailChannelAdapter {
  /**
   * Whether a message can reach its recipient, a developer's log or test
   * folder included. A caller that would tell someone "we sent you an email"
   * checks it first (Phase 1.8 closure).
   * @returns {boolean}
   */
  get canDeliver() {
    throw new Error(
      'EmailChannelAdapter.canDeliver must be implemented by a concrete adapter.',
    );
  }

  /**
   * @param {{subject: string, body: string}} email
   * @param {string} recipientEmail
   * @param {{ idempotencyKey?: string }} [options] - the same for every try of one email
   * @returns {Promise<{delivered: boolean, provider: string, messageId?: string, error?: string, reason?: string|number, isPermanent?: boolean}>}
   *   `isPermanent`: the provider will never accept this message
   */
  async send(email, recipientEmail, options) {
    throw new Error(
      'EmailChannelAdapter.send must be implemented by a concrete adapter.',
    );
  }
}
/* eslint-enable class-methods-use-this, no-unused-vars */

export default EmailChannelAdapter;
