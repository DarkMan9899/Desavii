/**
 * The routes of one workspace and what each needs in the selected company,
 * read from where the app declares them: its own from the source of
 * `routes/index.jsx`, those it shares with other company workspaces from
 * `routes/companyPages.jsx`. A menu checked against it can never point at a
 * route that does not exist, or offer a page its route refuses.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  COMPANY_PAGES,
  OPERATION_PAGES,
  PERSONAL_PAGES,
} from '../src/routes/companyPages.jsx';

const ROUTES_SOURCE = fs.readFileSync(
  path.resolve(__dirname, '../src/routes/index.jsx'),
  'utf8',
);
const SHARED_PAGES = { COMPANY_PAGES, OPERATION_PAGES, PERSONAL_PAGES };

/**
 * @param {'partner'|'employee'|'manager'} workspace
 * @returns {{routePath: string, capability: string|undefined}[]}
 */
export default function workspaceRouteTable(workspace) {
  const own = [
    ...ROUTES_SOURCE.matchAll(
      new RegExp(
        `<Route\\s+path="(${workspace}(?:/[^"]*)?)"\\s+element=\\{(.*?)\\}\\s*/>`,
        'gs',
      ),
    ),
  ].map(([, routePath, element]) => ({
    routePath,
    capability: element.match(/PARTNER_CAPABILITIES\.(\w+)/)?.[1],
  }));
  const shared = [
    ...ROUTES_SOURCE.matchAll(
      new RegExp(
        `workspaceRoutes\\(\\s*COMPANY_WORKSPACES\\.${workspace.toUpperCase()},\\s*(\\w+)`,
        'g',
      ),
    ),
  ].flatMap(([, pages]) =>
    SHARED_PAGES[pages].map((page) => ({
      routePath: `${workspace}/${page.path}`,
      capability: page.capability,
    })),
  );
  return [...own, ...shared];
}
