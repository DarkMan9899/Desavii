/**
 * A partner company of a spec's own, made the way a real one is: a new
 * account applies and an admin approves. Specs that change a company's
 * standing use this instead of the seeded companies, which other specs work
 * with at the same moment. And the people of a company: an employee joins
 * through an invitation, exactly as in the browser.
 */

import { expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_PARTNERS = 'http://localhost:4000/api/v1/partners';

async function dataOf(response) {
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).data;
}

/**
 * An application that waits for a decision.
 * @returns {Promise<{ partnerId: number, name: string, owner: object }>}
 *   the owner is the account of `registerByApi`
 */
export async function createCompanyApplication(request, prefix) {
  const owner = await registerByApi(request, prefix);
  const name = `E2E Company ${owner.userId}`;
  const asOwner = { headers: { Authorization: `Bearer ${owner.token}` } };
  const { id: partnerId } = await dataOf(
    await request.post(`${API_PARTNERS}/applications`, {
      ...asOwner,
      data: {
        displayName: name,
        legalName: `${name} LLC`,
        email: owner.email,
        phone: '+37400000088',
      },
    }),
  );
  await dataOf(
    await request.post(
      `${API_PARTNERS}/applications/${partnerId}/submit`,
      asOwner,
    ),
  );
  return { partnerId, name, owner };
}

/** @returns {Promise<{ partnerId: number, name: string, owner: object }>} */
export async function createApprovedCompany(request, prefix) {
  const { partnerId, name, owner } = await createCompanyApplication(
    request,
    prefix,
  );
  await dataOf(
    await request.patch(
      `${API_PARTNERS}/admin/${partnerId}/verification-status`,
      {
        headers: { Authorization: `Bearer ${await apiAccessToken(ADMIN)}` },
        data: { status: 'APPROVED' },
      },
    ),
  );
  return { partnerId, name, owner };
}

const as = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

/** The owner invites the person as an Employee, and they accept. */
export async function joinAsEmployee(request, ownerToken, partnerId, person) {
  const { invite_url: inviteUrl } = await dataOf(
    await request.post(`${API_PARTNERS}/${partnerId}/staff/invitations`, {
      ...as(ownerToken),
      data: { email: person.email, roleCode: 'BOOKING_MANAGER', locale: 'en' },
    }),
  );
  const token = inviteUrl.split('/').pop();
  await dataOf(
    await request.post(
      `${API_PARTNERS}/invitations/${token}/accept`,
      as(person.token),
    ),
  );
}

/** The owner takes the person off the company's staff. */
export async function removeFromStaff(request, ownerToken, partnerId, person) {
  const staff = `${API_PARTNERS}/${partnerId}/staff`;
  const roster = await dataOf(await request.get(staff, as(ownerToken)));
  const { id } = roster.find(({ email }) => email === person.email);
  const removed = await request.delete(`${staff}/${id}`, as(ownerToken));
  expect(removed.status()).toBe(204);
}
