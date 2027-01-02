/**
 * Asks before what was typed on this page is lost: inside the site with the
 * site's own question, and when the tab is closed or reloaded with the
 * browser's.
 *
 * @param {boolean} hasUnsaved
 * @param {(url: URL) => boolean} keepsUnsaved - whether an address other than
 *   this page's own still shows what was typed. Must be stable.
 */

import { useContext, useEffect } from 'react';
import LeaveGuardContext from '../contexts/LeaveGuardContext.jsx';
import useLeaveWarning from './useLeaveWarning.js';

export default function useLeaveGuard(hasUnsaved, keepsUnsaved) {
  const { protect } = useContext(LeaveGuardContext);
  useLeaveWarning(hasUnsaved);
  useEffect(
    () => (hasUnsaved ? protect(keepsUnsaved) : undefined),
    [hasUnsaved, keepsUnsaved, protect],
  );
}
