/**
 * ConsoleEmailProvider — the default `EmailChannelAdapter` implementation
 * (Phase 13). Per the brief: "do NOT integrate a real provider yet."
 * This is a real, observable dispatch path (a structured log line), not
 * a silent no-op — useful for verifying the whole event-to-delivery
 * chain works end to end without an external dependency/API key.
 *
 * The body is logged only outside production, where the log is how a
 * developer reads the message. It can carry a credential — a password-reset
 * or invitation link — and a production log must never hold one. For the
 * same reason nobody receives a message there: `canDeliver` is false.
 *
 * A real provider (SendGrid/Resend/SES/SMTP) later implements this same
 * `send()` shape and is swapped in at `module.container.js` — nothing
 * else in this module changes.
 */

import { EmailChannelAdapter } from './emailChannelAdapter.js';
import config from '../../../config/index.js';
import { getModuleLogger } from '../../../logging/logger.js';

const log = getModuleLogger('notifications:email');

export class ConsoleEmailProvider extends EmailChannelAdapter {
  // eslint-disable-next-line class-methods-use-this -- part of the adapter's interface
  get canDeliver() {
    return !config.isProduction;
  }

  async send({ subject, body }, recipientEmail) {
    log.info(
      { recipientEmail, subject, ...(!config.isProduction && { body }) },
      'Email delivery (ConsoleEmailProvider — no real provider configured)',
    );
    return { delivered: true, provider: 'console' };
  }
}

export default ConsoleEmailProvider;
