/**
 * Where a login currently is. The API decides which steps an account needs;
 * this only remembers the answer. The challenge token lives in memory for
 * as long as the step does — reloading the page starts again from the
 * password.
 */

import { useCallback, useState } from 'react';
import { SIGN_IN_STEP } from '../constants/signInStep.js';

const START = {
  step: SIGN_IN_STEP.PASSWORD,
  challengeToken: null,
  enrollment: null,
  restartError: null,
};

export default function useSignInFlow() {
  const [state, setState] = useState(START);

  const handleChallenge = useCallback(({ step, token }) => {
    setState({ ...START, step, challengeToken: token });
  }, []);

  const handleEnrolled = useCallback((enrollment) => {
    setState({ ...START, step: SIGN_IN_STEP.RECOVERY_CODES, enrollment });
  }, []);

  const restart = useCallback((restartError = null) => {
    setState({ ...START, restartError });
  }, []);

  return { ...state, handleChallenge, handleEnrolled, restart };
}
