/**
 * Why the person is signed out although they did not ask to be. The login
 * page explains it (`auth.sessionNotice.*`); a sign-out they chose needs no
 * explanation.
 */
export const SESSION_NOTICE = Object.freeze({
  /** The server no longer accepts the session (expired, revoked, replaced). */
  ENDED: 'ended',
  /** The session could not be renewed because the server did not answer. */
  UNREACHABLE: 'unreachable',
  /** Another tab of this browser signed out. */
  ENDED_IN_OTHER_TAB: 'endedInOtherTab',
});
