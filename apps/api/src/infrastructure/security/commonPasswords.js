/**
 * Common and leaked passwords (NIST SP 800-63B-4 §3.1.1.2 blocklist).
 *
 * The list is local on purpose: a candidate password is never sent to an
 * outside service. It holds only entries of 15 characters or more — shorter
 * ones are already refused by the minimum length — so it stays small enough
 * to keep in memory. Source and licence are in the data file's header.
 */

import { readFileSync } from 'node:fs';

const LIST_URL = new URL('./data/commonPasswords.txt', import.meta.url);
const COMMENT_PREFIX = '# ';

const commonPasswords = new Set(
  readFileSync(LIST_URL, 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith(COMMENT_PREFIX)),
);

/** @param {string} normalizedPassword - NFC, lower case. */
export function isCommonPassword(normalizedPassword) {
  return commonPasswords.has(normalizedPassword);
}

export default isCommonPassword;
