/**
 * The site language a request was made in. The web app names it in
 * `Accept-Language` with every request (API_SPECIFICATION.md §15).
 */

import { SUPPORTED_LOCALES } from '../core/domain/supportedLocales.js';

/** @returns {string|null} `null` when the client named none we support */
export default function readRequestLocale(req) {
  if (!req.headers['accept-language']) return null;
  return req.acceptsLanguages(SUPPORTED_LOCALES) || null;
}
