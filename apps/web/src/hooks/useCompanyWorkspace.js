/**
 * Which of the workspaces that act for a company the current page is in.
 * The Partner Workspace is for the company's Owner and Managers, the
 * Employee Workspace for its Employees, the Manager Workspace for the
 * platform's managers assigned to it. They share the company pages
 * (bookings, calendar, …) at the same path below their own start, so the
 * address alone tells them apart.
 */

import useWorkspaceSegment from './useWorkspaceSegment.js';

export const COMPANY_WORKSPACES = Object.freeze({
  PARTNER: 'partner',
  MANAGER: 'manager',
  EMPLOYEE: 'employee',
});

export default function useCompanyWorkspace() {
  const segment = useWorkspaceSegment();
  return Object.values(COMPANY_WORKSPACES).includes(segment)
    ? segment
    : COMPANY_WORKSPACES.PARTNER;
}
