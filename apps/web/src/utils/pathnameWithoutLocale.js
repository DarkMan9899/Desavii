/** A page's address without its language: the same for `/hy/x` and `/en/x`. */

import { SUPPORTED_LOCALES } from '../translations/supportedLocales.js';

const LOCALE_PREFIX_PATTERN = new RegExp(
  `^/(?:${SUPPORTED_LOCALES.join('|')})(?=/|$)`,
);

export default function pathnameWithoutLocale(pathname) {
  return pathname.replace(LOCALE_PREFIX_PATTERN, '');
}
