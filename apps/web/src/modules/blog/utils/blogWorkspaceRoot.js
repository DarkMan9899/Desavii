/**
 * Where the path to a blog page starts: the Admin dashboard for the pages
 * the Admin workspace shows, the site's home for the Marketing ones.
 *
 * @param {Function} t
 * @param {string} locale
 * @param {string} basePath - `/admin/blog` or `/marketing/posts`
 * @returns {{label: string, href: string}} the first breadcrumb
 */
export default function blogWorkspaceRoot(t, locale, basePath) {
  return basePath.startsWith('/admin/')
    ? { label: t('admin.nav.dashboard'), href: `/${locale}/admin` }
    : { label: t('nav.home'), href: `/${locale}` };
}
