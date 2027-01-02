/**
 * What a person needs in the company to open the page of one of its
 * listings from here. In the Employee Workspace the page only shows the
 * listing; in the other two it is where the listing is managed.
 */

import useCompanyWorkspace, {
  COMPANY_WORKSPACES,
} from '../../../hooks/useCompanyWorkspace.js';
import { PARTNER_CAPABILITIES } from '../../availability/index.js';

export default function useListingPageCapability() {
  return useCompanyWorkspace() === COMPANY_WORKSPACES.EMPLOYEE
    ? PARTNER_CAPABILITIES.VIEW_LISTINGS
    : PARTNER_CAPABILITIES.MANAGE_LISTINGS;
}
