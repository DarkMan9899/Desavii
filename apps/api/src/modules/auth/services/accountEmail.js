/** The text of an email about an account, with its links into the web app. */

import config from '../../../config/index.js';
import { renderEmail } from '../../notifications/channels/emailTemplates.js';

/**
 * @param {object} email
 * @param {string} email.template - a key of `emailTemplates.js`
 * @param {Record<string, string>} email.paths - template field -> path in the web app
 * @param {object} [email.values] - other template fields
 * @param {string} email.locale
 * @returns {{ subject: string, body: string }}
 */
export function renderAccountEmail({ template, paths, values = {}, locale }) {
  const links = Object.fromEntries(
    Object.entries(paths).map(([field, path]) => [
      field,
      `${config.webAppUrl}/${locale}${path}`,
    ]),
  );
  return renderEmail(template, { ...values, ...links }, locale);
}

export default renderAccountEmail;
