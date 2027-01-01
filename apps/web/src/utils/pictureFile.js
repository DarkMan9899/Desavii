/**
 * What the server accepts as a picture, checked before anything is sent so
 * a refusal does not cost an upload.
 */

export const PICTURE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

export const PICTURE_ISSUES = Object.freeze({ TYPE: 'type', SIZE: 'size' });

/** @returns {string|null} one of `PICTURE_ISSUES`, or null for a good file */
export function findPictureIssue(file) {
  if (!PICTURE_MIME_TYPES.includes(file.type)) return PICTURE_ISSUES.TYPE;
  if (file.size > MAX_PICTURE_BYTES) return PICTURE_ISSUES.SIZE;
  return null;
}
