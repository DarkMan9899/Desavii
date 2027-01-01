/**
 * Renders one page of the Customer Account as its owner sees it: the real
 * queries and mutations over a faked network, toasts and confirmations.
 * `address()` is where the page took them; an address without its own route
 * shows nothing. `fact(label)` is the value next to a label.
 */

import { screen } from '@testing-library/react';
import renderWorkspacePage, { address } from './renderWorkspacePage.jsx';

export { address };

export const CUSTOMER = {
  id: 1,
  first_name: 'Ana',
  last_name: 'Smith',
  email: 'ana@example.com',
  phone: '+37411000000',
  avatar_url: null,
  preferred_language_id: 2,
  preferred_currency_id: 1,
  is_email_verified: true,
};

export const fact = (label) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling.textContent;

/**
 * @param {JSX.Element} page
 * @param {object} options
 * @param {string} options.path the page's route below the account's start
 * @param {string} [options.url] the address opened, by default the route's
 * @param {object} [options.auth] what else `useAuth` answers
 */
export default function renderAccountPage(
  page,
  { path, url = path, auth = {} },
) {
  return renderWorkspacePage(page, {
    workspace: 'account',
    path,
    url,
    auth: { user: CUSTOMER, permissions: [], partnerships: [], ...auth },
  });
}
