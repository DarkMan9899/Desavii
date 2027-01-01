/**
 * The content pages the public site reads, by slug, and where a visitor
 * finds each. Any other page can be written, but nothing shows it.
 */

const PUBLIC_PATHS = Object.freeze({
  about: 'about',
  contact: 'contact',
  faq: 'faq',
  help: 'help',
  'become-a-partner': 'become-a-partner',
});

/** @returns {string|null} the page's public address, `null` when it has none */
export function cmsPublicHref(locale, slug) {
  const path = PUBLIC_PATHS[slug];
  return path ? `/${locale}/${path}` : null;
}

/** @returns {string} the page's name; its slug when the site has no such page */
export const cmsPageName = (t, slug) =>
  PUBLIC_PATHS[slug] ? t(`admin.cms.pageNames.${slug}`) : slug;
