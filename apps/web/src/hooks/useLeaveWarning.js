/** The browser asks before the site is left while something is unsaved. */

import { useEffect } from 'react';

function askBeforeLeaving(event) {
  event.preventDefault();
}

export default function useLeaveWarning(hasUnsaved) {
  useEffect(() => {
    if (!hasUnsaved) return undefined;
    window.addEventListener('beforeunload', askBeforeLeaving);
    return () => window.removeEventListener('beforeunload', askBeforeLeaving);
  }, [hasUnsaved]);
}
