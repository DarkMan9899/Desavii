/**
 * Disposable E2E accounts promoted to platform roles through the real admin
 * API (removed by the next `db:seed:demo`). Shared by the admin-navigation
 * and workspace-switching specs.
 */

import { expect, request as playwrightRequest } from './fixtures.js';
import { registerByApi } from './accounts.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';

export const PROMOTE_PATHS = Object.freeze({
  MANAGER: 'managers/admin/promote',
  MARKETING: 'blog/admin/marketing-role/promote',
});

/**
 * A freshly registered customer the admin promotes to each of
 * `promotePaths` (one path or several) — so it keeps its CUSTOMER role and
 * gains the platform roles on top.
 */
export async function createPromotedAccount(promotePaths) {
  const ctx = await playwrightRequest.newContext({ baseURL: API_BASE });
  const { email, password, userId } = await registerByApi(ctx, 'e2e.nav', {
    lastName: 'Workspace',
  });
  const adminToken = await apiAccessToken(ADMIN);
  await [promotePaths].flat().reduce(
    (previous, path) =>
      previous.then(async () => {
        const promoted = await ctx.post(path, {
          headers: { Authorization: `Bearer ${adminToken}` },
          data: { userId },
        });
        expect(promoted.ok()).toBe(true);
      }),
    Promise.resolve(),
  );
  await ctx.dispose();
  return { email, password };
}
