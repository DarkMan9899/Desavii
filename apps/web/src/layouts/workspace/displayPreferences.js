/**
 * A workspace's display preferences, kept in this browser: theme and
 * sidebar shape, separately for each workspace (`desavii.admin.*`,
 * `desavii.partner.*`). They hold no account data, so they survive a
 * logout.
 *
 * Storage can be unavailable (private browsing, blocked cookies); a
 * preference is then simply not remembered.
 */

const keyOf = (workspace, name) => `desavii.${workspace}.${name}`;

export function readPreference(workspace, name, fallback) {
  try {
    const stored = window.localStorage.getItem(keyOf(workspace, name));
    return stored === null ? fallback : JSON.parse(stored);
  } catch {
    return fallback;
  }
}

export function writePreference(workspace, name, value) {
  try {
    window.localStorage.setItem(keyOf(workspace, name), JSON.stringify(value));
  } catch {
    // Not remembered; the page itself already shows the new choice.
  }
}
