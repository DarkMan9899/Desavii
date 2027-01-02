/**
 * LeaveGuardContext — asks before a page with something unsaved is left for
 * another page of the site (`providers/LeaveGuardProvider.jsx`). A form uses
 * it through `hooks/useLeaveGuard.js`. Without the provider nothing asks.
 */

import { createContext } from 'react';

const LeaveGuardContext = createContext({
  /**
   * @param {(url: URL) => boolean} keepsUnsaved - whether what was typed is
   *   still there at that address.
   * @returns {() => void} ends the protection.
   */
  protect: () => () => {},
  /** @returns {Promise<boolean>} whether the page may be left. */
  askToLeave: async () => true,
});

export default LeaveGuardContext;
