/**
 * ExpiredDataCleanupService — removes registrations nobody confirmed (they
 * hold a name, an address and a phone number) and tokens, codes and sign-in
 * steps that expired unused (TD-090). None of them could be used any more.
 *
 * A row stays for one more day, so that a link opened late is still answered
 * with "expired, ask for a new one" rather than "not valid".
 */

const KEPT_AFTER_EXPIRY_MS = 24 * 60 * 60 * 1000;

export class ExpiredDataCleanupService {
  #repository;

  constructor({ repository }) {
    this.#repository = repository;
  }

  /** @returns {Promise<number>} how many rows were removed */
  async run() {
    const expiredBefore = new Date(Date.now() - KEPT_AFTER_EXPIRY_MS);
    let removed = 0;
    let found;
    do {
      // eslint-disable-next-line no-await-in-loop -- small batches, one after another
      found = await this.#repository.deleteExpiredBefore(expiredBefore);
      removed += found;
    } while (found > 0);
    return removed;
  }
}

export default ExpiredDataCleanupService;
