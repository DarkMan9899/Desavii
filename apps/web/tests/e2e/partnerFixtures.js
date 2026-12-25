/**
 * A partner company of a spec's own, made the way a real one is: a new
 * account applies and an admin approves. Specs that change a company's
 * standing use this instead of the seeded companies, which other specs work
 * with at the same moment.
 */

import { expect } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_PARTNERS = 'http://localhost:4000/api/v1/partners';

async function dataOf(response) {
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).data;
}

/** @returns {Promise<{ partnerId: number, name: string }>} */
export async function createApprovedCompany(request, prefix) {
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
  await dataOf(
    await request.patch(
      `${API_PARTNERS}/admin/${partnerId}/verification-status`,
      {
        headers: { Authorization: `Bearer ${await apiAccessToken(ADMIN)}` },
        data: { status: 'APPROVED' },
      },
    ),
  );
  return { partnerId, name };
}
