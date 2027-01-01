/**
 * Until Phase 2.4 moderators worked inside `/admin`. Their bookmarks, and
 * the links in messages from that time, name addresses there; this gives
 * the same page in the Moderator Workspace. For whom it applies is decided
 * in `authDestinations.js`.
 */

const ADMIN_ADDRESS = /^(\/[^/?#]+)\/admin(?:\/([^?#]*?))?\/?([?#].*)?$/;

// Sections below `/admin`, each with its records, and where they are now.
const MOVED_SECTIONS = {
  listings: 'moderator/listings',
  partners: 'moderator/companies',
  reviews: 'moderator/reviews',
  notifications: 'moderator/notifications',
  // A person's own conversations, the same in every workspace.
  messages: 'account/messages',
};
const SECTION_OR_RECORD = /^([a-z]+)(\/\d+)?$/;

/**
 * @param {string} path - in-app, with its language, query and fragment
 * @returns {string|null} the address now; `null` for a page that has none,
 *   such as the settings, which were never a moderator's to change
 */
export function toModeratorAddress(path) {
  const [, language, section = '', rest = ''] = path.match(ADMIN_ADDRESS) ?? [];
  if (!language) return null;
  if (section === '') return `${language}/moderator${rest}`;
  const [, name, record = ''] = section.match(SECTION_OR_RECORD) ?? [];
  if (!Object.hasOwn(MOVED_SECTIONS, name ?? '')) return null;
  return `${language}/${MOVED_SECTIONS[name]}${record}${rest}`;
}

export default toModeratorAddress;
