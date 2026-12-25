/**
 * Phase 1.1 (D07) — the login page's return target, for specs that sign in
 * to work inside one workspace.
 *
 * A direct login lands on the public homepage for every role; a login that
 * carries `?redirect=` returns to that page when the account may open it
 * (`resolvePostLoginPath`, `apps/web/src/utils/authDestinations.js`). A spec
 * that needs to start in a workspace therefore names that workspace as the
 * return target — exactly what a protected page's own `RequireAuth` redirect
 * does — rather than relying on a role-based landing that no longer exists.
 *
 * `workspace` is the path to return to (`'/en/partner'`), or the anchored
 * RegExp literal a spec already asserts the landing with (`/\/en\/partner$/`),
 * so a helper can keep taking the one value for both. Anything else throws:
 * a pattern that is not a plain path would silently drop the return target.
 */

const PLAIN_PATH = /^\/[a-z]{2}(?:\/[a-z-]+)*$/;

function workspacePath(workspace) {
  const path =
    workspace instanceof RegExp
      ? workspace.source.replace(/\\\//g, '/').replace(/\$$/, '')
      : workspace;
  if (!PLAIN_PATH.test(path)) {
    throw new Error(`loginReturn: not a plain workspace path: ${workspace}`);
  }
  return path;
}

export function loginPageReturningTo(workspace) {
  return `/en/auth/login?redirect=${encodeURIComponent(workspacePath(workspace))}`;
}
