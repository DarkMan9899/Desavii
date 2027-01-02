/**
 * For which company AI is asked on this page, and whether that company may
 * use it: only an approved one that is not suspended (the server's
 * `companyAiAccess.js`, which decides). Outside the workspaces of companies
 * there is none, and AI is the person's own.
 *
 * @returns {{companyId: number|undefined, isBlocked: boolean}}
 */

import { useContext } from 'react';
import PartnerContext from '../../../contexts/PartnerContext.jsx';
import { isCompanyInactive } from '../../../utils/companyStanding.js';

export default function useCompanyAi() {
  const company = useContext(PartnerContext)?.activePartner;
  return {
    companyId: company?.partner_id,
    isBlocked: isCompanyInactive(company),
  };
}
