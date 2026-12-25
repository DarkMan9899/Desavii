/**
 * The top-level storage folders whose files anyone may fetch by URL
 * (Phase 1.7, TD-077): listing and room photos, avatars, company logos and
 * blog covers.
 *
 * This is an allow-list on purpose. Each folder is served from its own root
 * (`app.js`), so a folder that is not named here — `messaging/` with its
 * private attachments, or any folder added later — cannot be reached over
 * HTTP by any spelling of the path (encoding, letter case, `..` segments or
 * a Windows short name). Private files are only ever streamed by an endpoint
 * that authorizes the reader first.
 */
export const PUBLIC_STORAGE_FOLDERS = Object.freeze([
  'avatars',
  'blog',
  'bookable-units',
  'listings',
  'partners',
]);

export default PUBLIC_STORAGE_FOLDERS;
