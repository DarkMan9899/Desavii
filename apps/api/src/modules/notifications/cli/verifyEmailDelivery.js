/**
 * `npm run email:verify-delivery -- --to <address> [--locale en|hy|ru] [--confirm]`
 *
 * Sends one test message through Resend, to an address the operator owns.
 * Without `--confirm` it only shows the settings it would use. It works
 * before `EMAIL_PROVIDER=resend` is switched on, so that the domain and the
 * key can be proved first, and it needs neither MySQL nor Redis.
 *
 * That Resend accepted the message is not proof that it arrived: the person
 * must see it in the mailbox. The key and the address are never logged.
 */

import { parseArgs } from 'node:util';
import { SUPPORTED_LOCALES } from '../../../core/domain/supportedLocales.js';
import config from '../../../config/index.js';
import { renderEmail } from '../channels/emailTemplates.js';
import { ResendEmailProvider } from '../channels/resendEmailProvider.js';

const DEFAULT_LOCALE = 'en';

function readArguments() {
  const { values } = parseArgs({
    options: {
      to: { type: 'string' },
      locale: { type: 'string', default: DEFAULT_LOCALE },
      confirm: { type: 'boolean', default: false },
    },
  });
  if (!values.to) throw new Error('Name your own mailbox: --to <address>');
  if (!SUPPORTED_LOCALES.includes(values.locale)) {
    throw new Error(`--locale is one of: ${SUPPORTED_LOCALES.join(', ')}`);
  }
  return values;
}

function print(lines) {
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function run() {
  const { to, locale, confirm: isConfirmed } = readArguments();
  const { apiKey, fromAddress } = config.email.resend;
  print([
    `RESEND_API_KEY:      ${apiKey ? 'set' : 'MISSING'}`,
    `RESEND_FROM_ADDRESS: ${fromAddress || 'MISSING'}`,
    `WEB_APP_URL:         ${config.webAppUrl}`,
    `EMAIL_PROVIDER:      ${config.email.provider} (the API itself sends real email only with "resend")`,
  ]);
  const provider = new ResendEmailProvider(config.email.resend);
  if (!provider.isConfigured) {
    throw new Error('Set the missing values first. Nothing was sent.');
  }
  if (!isConfirmed) {
    print(['Nothing was sent. Add --confirm to send one test message.']);
    return;
  }
  const { delivered, messageId, error } = await provider.send(
    renderEmail('system.delivery_test', {}, locale),
    to,
  );
  if (!delivered) throw new Error(`Resend refused it: ${error}`);
  print([
    `Accepted by Resend, message id ${messageId}.`,
    'This is NOT yet proof of delivery. Now check in the mailbox:',
    '  1. the message arrived, and not in the spam folder;',
    `  2. the sender is ${fromAddress};`,
    '  3. its headers ("Show original") say spf=pass, dkim=pass and dmarc=pass.',
  ]);
}

try {
  await run();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
}
