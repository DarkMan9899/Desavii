/**
 * Keeps one reviewer's decision from silently replacing another's.
 *
 * A reviewer decides on what the page showed them. Whoever sends the
 * decision may say which version that was (`updated_at` of the record they
 * read); if the record has moved on since — a colleague decided, the
 * company sent it again — the decision is refused and nothing is written.
 *
 * Call it on a row that is already locked, or the answer can be out of date
 * by the time the write happens.
 */

import { ConflictError } from '../../errors/AppError.js';

export const RECORD_CHANGED = 'RECORD_CHANGED';

/**
 * @param {{updatedAt: Date|string}} lockedRecord
 * @param {string} [seenUpdatedAt] - ISO moment; without it nothing is checked
 */
export function assertUnchangedSince(lockedRecord, seenUpdatedAt) {
  if (seenUpdatedAt === undefined) return;
  const current = new Date(lockedRecord.updatedAt).getTime();
  if (current !== new Date(seenUpdatedAt).getTime()) {
    throw new ConflictError(
      'This record has changed since it was opened. Review it again before deciding.',
      RECORD_CHANGED,
    );
  }
}

export default assertUnchangedSince;
