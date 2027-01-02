/**
 * siteRelativeAssets — makes a snapshot independent of the temporary server
 * it was taken from.
 *
 * Vite adds the styles and scripts of a lazy page with their full address
 * (`http://localhost:5175/assets/…` during the crawl). Saved unchanged, a
 * visitor's browser would ask the visitor's own computer for them.
 */

// `base` and `build.assetsDir` of the Vite build; both are its defaults.
const ASSETS_PATH = '/assets/';

/**
 * Only the built assets change. Canonical, hreflang and Open Graph addresses
 * must be absolute and are left alone, whatever their origin.
 *
 * @param {string} html - the rendered page.
 * @param {string} serverOrigin - e.g. `http://localhost:5175`, without a slash.
 * @returns {string}
 */
export function toSiteRelativeAssets(html, serverOrigin) {
  return html.replaceAll(`="${serverOrigin}${ASSETS_PATH}`, `="${ASSETS_PATH}`);
}

export default toSiteRelativeAssets;
