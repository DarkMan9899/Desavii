/**
 * Which of the two workspaces that decide on records the current page is
 * in. Some parts of a listing's, a company's or a review's page are the same
 * in both; the links in them stay in the workspace they are read in.
 */

import useWorkspaceSegment from './useWorkspaceSegment.js';

export const STAFF_WORKSPACES = Object.freeze({
  ADMIN: 'admin',
  MODERATOR: 'moderator',
});

export default function useStaffWorkspace() {
  return useWorkspaceSegment() === STAFF_WORKSPACES.MODERATOR
    ? STAFF_WORKSPACES.MODERATOR
    : STAFF_WORKSPACES.ADMIN;
}
