/**
 * Where the workspace goes when another company is chosen on this page. A
 * page keeps its place, without the filters, which may name the previous
 * company's listings; the page of one record gives way to the list it
 * belongs to, because the record is not the new company's.
 */

const RECORD_SEGMENT = /^(\d+|new)$/;
// The empty start, the locale, the workspace and the section.
const SECTION_DEPTH = 4;

/** @param {string} pathname - `/:locale/{partner|manager}/...` */
export default function sectionStart(pathname) {
  const segments = pathname.split('/');
  return segments.some((segment) => RECORD_SEGMENT.test(segment))
    ? segments.slice(0, SECTION_DEPTH).join('/')
    : pathname;
}
