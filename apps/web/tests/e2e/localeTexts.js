/** The interface texts of every locale, for specs that run in all of them. */

import { readFileSync } from 'node:fs';

export const LOCALES = ['hy', 'ru', 'en'];

export const MESSAGES = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    JSON.parse(
      readFileSync(
        new URL(`../../public/locales/${locale}/common.json`, import.meta.url),
        'utf8',
      ),
    ),
  ]),
);
