/**
 * `useObjectUrl` — a temporary in-page address for a file the app already
 * holds in memory. Released when the file changes or the component leaves,
 * so a private attachment does not stay reachable after it.
 */

import { useEffect, useState } from 'react';

/**
 * @param {Blob|undefined} blob
 * @returns {string|undefined}
 */
export function useObjectUrl(blob) {
  const [objectUrl, setObjectUrl] = useState(undefined);

  useEffect(() => {
    if (!blob) return undefined;
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setObjectUrl(undefined);
    };
  }, [blob]);

  return objectUrl;
}

export default useObjectUrl;
