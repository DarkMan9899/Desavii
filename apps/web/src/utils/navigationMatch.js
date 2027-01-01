/**
 * Which sidebar item is the current page's section — shared by the Admin,
 * Partner and Customer Account layouts.
 *
 * The longest `href` that is the pathname itself or a path prefix of it
 * (`/en/admin/users` owns `/en/admin/users/42`) wins, so a detail page
 * highlights its parent section, and `/en/admin/ai/usage` never lights up
 * a hypothetical `/en/admin/ai` item. An item marked `exact` — a workspace
 * root such as the Admin Dashboard — matches only its own path: otherwise
 * it would claim every page whose section has no visible item (a section
 * a role cannot open), highlighting an unrelated entry. `recordsHref` is a
 * second address of an item, for a section whose records are kept under
 * another one (promotions: `/partner/analytics/promotions/7`). A trailing slash
 * on the pathname is ignored; query strings are never part of it.
 */

function normalize(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export default function findActiveNavItemId(items, pathname) {
  const path = normalize(pathname);
  let best = null;
  items.forEach(({ id, href: ownHref, recordsHref, exact }) => {
    [ownHref, recordsHref].filter(Boolean).forEach((href) => {
      const matches = path === href || (!exact && path.startsWith(`${href}/`));
      if (matches && (!best || href.length > best.href.length)) {
        best = { id, href };
      }
    });
  });
  return best?.id;
}
