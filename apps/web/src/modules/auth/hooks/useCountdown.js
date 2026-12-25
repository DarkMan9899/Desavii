/**
 * Seconds left until an action is offered again. Follows the clock, so a
 * tab the browser slowed down in the background still shows the right time.
 */

import { useCallback, useEffect, useState } from 'react';

const MS_PER_SECOND = 1000;

export default function useCountdown(seconds) {
  const [endsAt, setEndsAt] = useState(
    () => Date.now() + seconds * MS_PER_SECOND,
  );
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((endsAt - Date.now()) / MS_PER_SECOND),
      );
      setRemaining(left);
      if (left === 0) clearInterval(timer);
    }, MS_PER_SECOND);
    return () => clearInterval(timer);
  }, [endsAt]);

  const restart = useCallback(() => {
    setEndsAt(Date.now() + seconds * MS_PER_SECOND);
    setRemaining(seconds);
  }, [seconds]);

  return { remaining, restart };
}
