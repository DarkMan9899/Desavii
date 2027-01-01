import { describe, expect, test } from 'vitest';
import {
  membershipsIn,
  workspaceOfCompany,
  workspaceOfRole,
} from './companyMemberships.js';

const ids = (memberships) => memberships.map(({ partner_id: id }) => id);
const MEMBERSHIPS = [
  { partner_id: 1, role: 'OWNER' },
  { partner_id: 2, role: 'BOOKING_MANAGER' },
  { partner_id: 3, role: 'MANAGER' },
  { partner_id: 4, role: 'ANALYTICS_VIEWER' },
];

describe('companyMemberships', () => {
  test.each([
    ['OWNER', 'partner'],
    ['MANAGER', 'partner'],
    ['BOOKING_MANAGER', 'employee'],
    ['EDITOR', 'employee'],
    ['ANALYTICS_VIEWER', 'employee'],
    // One this version does not know never opens the wider workspace.
    ['A_ROLE_OF_TOMORROW', 'employee'],
    [undefined, 'employee'],
  ])('%s works in the %s workspace', (role, workspace) => {
    expect(workspaceOfRole(role)).toBe(workspace);
  });

  test('every membership is in exactly one of the two workspaces', () => {
    expect(ids(membershipsIn('partner', MEMBERSHIPS))).toEqual([1, 3]);
    expect(ids(membershipsIn('employee', MEMBERSHIPS))).toEqual([2, 4]);
  });

  test('tells the workspace of a company, and of a foreign one none', () => {
    expect(workspaceOfCompany(3, MEMBERSHIPS)).toBe('partner');
    expect(workspaceOfCompany(4, MEMBERSHIPS)).toBe('employee');
    expect(workspaceOfCompany(9, MEMBERSHIPS)).toBeNull();
  });
});
