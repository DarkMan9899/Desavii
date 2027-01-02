/**
 * Until Phase 2.5 a company's employees worked inside `/partner`. Their
 * bookmarks, and the links in messages from that time, name addresses
 * there; this gives the same page in the Employee Workspace. For whom it
 * applies is decided in `authDestinations.js`.
 */

const PARTNER_ADDRESS = /^(\/[^/?#]+)\/partner(?:\/([^?#]*?))?\/?([?#].*)?$/;

// Sections below `/partner`, and where they are now. The profile and the
// staff of a company are one page for those who may only read them.
const MOVED_SECTIONS = {
  bookings: 'bookings',
  calendar: 'calendar',
  listings: 'listings',
  messages: 'messages',
  notifications: 'notifications',
  profile: 'company',
  staff: 'company',
};
const SECTION_OR_RECORD = /^([a-z]+)(\/\d+)?$/;

/**
 * @param {string} path - in-app, with its language, query and fragment
 * @returns {string|null} the address now; `null` for a page that has none,
 *   such as the analytics, which an employee never could open
 */
export function toEmployeeAddress(path) {
  const [, language, section = '', rest = ''] =
    path.match(PARTNER_ADDRESS) ?? [];
  if (!language) return null;
  if (section === '') return `${language}/employee${rest}`;
  const [, name, record = ''] = section.match(SECTION_OR_RECORD) ?? [];
  if (!Object.hasOwn(MOVED_SECTIONS, name ?? '')) return null;
  return `${language}/employee/${MOVED_SECTIONS[name]}${record}${rest}`;
}

export default toEmployeeAddress;
