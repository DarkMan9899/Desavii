/**
 * How long a session may last (TD-102, owner decision): 24 hours for an
 * account with a privileged role, 30 days for any other, counted from the
 * sign-in. The limit is absolute: using the session, or refreshing its
 * tokens, never moves it.
 *
 * It follows the roles the account holds NOW, so a role that shortens it
 * applies to a session that is already open. Losing such a role never gives
 * time back: the end stored with the session is an upper bound.
 */

import { hasPrivilegedRole } from './privilegedRoles.js';

const MS_PER_HOUR = 3_600_000;

const HOURS_PER_DAY = 24;

export const SESSION_LIFETIME_MS = Object.freeze({
  PRIVILEGED: 24 * MS_PER_HOUR,
  STANDARD: 30 * HOURS_PER_DAY * MS_PER_HOUR,
});

/**
 * @param {object} session
 * @param {Date} session.createdAt - the sign-in
 * @param {Date} [session.expiresAt] - the end stored so far; absent for a new session
 * @param {string[]} session.roleCodes - the account's current global roles
 * @returns {Date}
 */
export function sessionDeadline({ createdAt, expiresAt, roleCodes }) {
  const lifetime = hasPrivilegedRole(roleCodes)
    ? SESSION_LIFETIME_MS.PRIVILEGED
    : SESSION_LIFETIME_MS.STANDARD;
  const deadline = createdAt.getTime() + lifetime;
  return new Date(
    expiresAt ? Math.min(deadline, expiresAt.getTime()) : deadline,
  );
}

/** Takes the same `session` as {@link sessionDeadline}. */
export function isSessionOver(session) {
  return sessionDeadline(session).getTime() <= Date.now();
}
