/**
 * Renders one page about a company as the person who opened it sees it — a
 * member in the Partner or the Employee Workspace, or an assigned platform
 * manager in the Manager Workspace: the real queries and mutations over a faked network, the company and
 * the member's role in it, toasts and confirmations. `address()` is where
 * the page took the member; an address without its own route shows nothing.
 */

import PartnerContext from '../src/contexts/PartnerContext.jsx';
import renderWorkspacePage, { address } from './renderWorkspacePage.jsx';

export { address };
export const COMPANY_ID = 3;
export const MEMBER_ID = 70;
const USUAL_ROLES = {
  partner: 'OWNER',
  employee: 'BOOKING_MANAGER',
  manager: 'MANAGER',
};

/**
 * @param {JSX.Element} page
 * @param {object} options
 * @param {string} options.path the page's route below the workspace's start
 * @param {'partner'|'employee'|'manager'} [options.workspace]
 * @param {string} [options.url] the address opened, by default the route's
 * @param {string} [options.role] the member's role in the active company
 * @param {object[]} [options.partnerships] every company of the member
 * @param {Function} [options.setActivePartnerId] chooses another company
 */
export default function renderPartnerPage(
  page,
  {
    path,
    workspace = 'partner',
    url = path,
    role = USUAL_ROLES[workspace],
    partnerships = undefined,
    setActivePartnerId = undefined,
  },
) {
  const activePartner = {
    partner_id: COMPANY_ID,
    display_name: 'Ararat Travel',
    role,
  };
  return renderWorkspacePage(
    <PartnerContext.Provider
      value={{
        partnerships: partnerships ?? [activePartner],
        activePartnerId: COMPANY_ID,
        activePartner,
        setActivePartnerId,
      }}
    >
      {page}
    </PartnerContext.Provider>,
    { workspace, path, url, auth: { user: { id: MEMBER_ID } } },
  );
}
