/**
 * LeaveGuardProvider — while a page protects what was typed in it
 * (`hooks/useLeaveGuard.js`), going to another page of the site asks first:
 * by a link, by any `navigate()`, and by the browser's Back and Forward.
 * Closing or reloading the tab is the browser's own question
 * (`hooks/useLeaveWarning.js`).
 *
 * The site uses `BrowserRouter`, and react-router's `useBlocker` needs a data
 * router, so the two ways a page changes are watched here: the router's
 * `push`, and `popstate`, which is heard before the router hears it.
 * `replace` is never held: it is how a page corrects its own address and how
 * a guard sends away a person whose session ended, not a person leaving.
 */

import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  createPath,
  UNSAFE_NavigationContext as NavigationContext,
  useLocation,
} from 'react-router-dom';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import LeaveGuardContext from '../contexts/LeaveGuardContext.jsx';
import pathnameWithoutLocale from '../utils/pathnameWithoutLocale.js';

/** The same page, perhaps in another language or at another anchor. */
function isSamePage(url, current) {
  return (
    url.search === current.search &&
    pathnameWithoutLocale(url.pathname) ===
      pathnameWithoutLocale(current.pathname)
  );
}

/** The router's number of the history entry the browser is at. */
const historyIndex = () => window.history.state?.idx;

export default function LeaveGuardProvider({ children }) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const navigation = useContext(NavigationContext);
  const location = useLocation();
  // What `protect` was given; null while there is nothing to lose.
  const keepsUnsavedRef = useRef(null);
  const pageRef = useRef({ location, index: historyIndex() });

  useEffect(() => {
    pageRef.current = { location, index: historyIndex() };
  }, [location]);

  const protect = useCallback((keepsUnsaved) => {
    keepsUnsavedRef.current = keepsUnsaved;
    return () => {
      if (keepsUnsavedRef.current === keepsUnsaved) {
        keepsUnsavedRef.current = null;
      }
    };
  }, []);

  const wouldLose = useCallback(
    (url) =>
      keepsUnsavedRef.current !== null &&
      !isSamePage(url, pageRef.current.location) &&
      !keepsUnsavedRef.current(url),
    [],
  );

  const askToLeave = useCallback(async () => {
    if (!keepsUnsavedRef.current) return true;
    const isLeaving = await confirm({
      title: t('common.leave.title'),
      description: t('common.leave.description'),
      cancelLabel: t('common.leave.stay'),
      confirmLabel: t('common.leave.leave'),
      variant: 'danger',
    });
    // Asked once: the steps of leaving do not ask again.
    if (isLeaving) keepsUnsavedRef.current = null;
    return isLeaving;
  }, [confirm, t]);

  const guardedNavigation = useMemo(() => {
    const { navigator } = navigation;
    const guarded = Object.create(navigator);
    guarded.push = async (to, ...rest) => {
      const path = typeof to === 'string' ? to : createPath(to);
      const url = new URL(path, window.location.origin);
      if (!wouldLose(url)) {
        navigator.push(to, ...rest);
      } else if (await askToLeave()) {
        navigator.push(to, ...rest);
      }
    };
    return { ...navigation, navigator: guarded };
  }, [navigation, wouldLose, askToLeave]);

  useEffect(() => {
    let isReturning = false;

    async function holdHistory(event) {
      if (isReturning) {
        isReturning = false;
        event.stopImmediatePropagation();
        return;
      }
      const steps = historyIndex() - pageRef.current.index;
      if (!steps || !wouldLose(new URL(window.location.href))) return;
      // The browser has moved already, the page has not: back to its address.
      event.stopImmediatePropagation();
      isReturning = true;
      window.history.go(-steps);
      if (await askToLeave()) window.history.go(steps);
    }

    window.addEventListener('popstate', holdHistory, true);
    return () => window.removeEventListener('popstate', holdHistory, true);
  }, [wouldLose, askToLeave]);

  const value = useMemo(() => ({ protect, askToLeave }), [protect, askToLeave]);

  return (
    <NavigationContext.Provider value={guardedNavigation}>
      <LeaveGuardContext.Provider value={value}>
        {children}
      </LeaveGuardContext.Provider>
    </NavigationContext.Provider>
  );
}

LeaveGuardProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
