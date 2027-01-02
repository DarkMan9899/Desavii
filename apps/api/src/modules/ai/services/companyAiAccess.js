/**
 * Who may use AI on behalf of a company (Phase 03.3). Every such request
 * costs money at an outside provider, so only an active company — approved
 * and not suspended, `companyStanding.js` — has it. The company is read at
 * the moment of the request, never taken from a token or from the page, so
 * a decision made a second ago already counts.
 *
 * It limits people acting for the company only. Platform staff working on a
 * company's record and customers asking for themselves are not affected.
 */

import { AuthorizationError, NotFoundError } from '../../../errors/AppError.js';
import { resolveCompanyRole } from '../../partners/authorization/partnerAuthorization.js';

export class CompanyAiAccess {
  #listingService;

  constructor({ listingService }) {
    this.#listingService = listingService;
  }

  async #assertActive(companyId) {
    if (await this.#listingService.isCompanyActive(companyId)) return;
    throw new AuthorizationError(
      'AI tools are available once the company is approved and active.',
      'COMPANY_AI_NOT_AVAILABLE',
    );
  }

  /** For a record of a company: refuses its own people while it is not active. */
  async assertAvailable(principal, companyId) {
    const role = await resolveCompanyRole(principal, companyId);
    if (role !== null) await this.#assertActive(companyId);
  }

  /**
   * For a request made in a company's workspace: the person must belong to
   * the company. Anyone else is answered as if it did not exist.
   */
  async assertAvailableInWorkspace(principal, companyId) {
    const role = await resolveCompanyRole(principal, companyId);
    if (role === null) throw new NotFoundError('Company not found.');
    await this.#assertActive(companyId);
  }
}

export default CompanyAiAccess;
