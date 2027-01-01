/** The part of the current address that names the workspace: `/en/<it>/…`. */

import { useLocation } from 'react-router-dom';

// The empty start and the locale come before it.
const WORKSPACE_SEGMENT = 2;

export default function useWorkspaceSegment() {
  const { pathname } = useLocation();
  return pathname.split('/')[WORKSPACE_SEGMENT];
}
