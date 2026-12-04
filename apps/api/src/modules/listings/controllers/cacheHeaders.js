/**
 * Response caching policy for listing reads (Phase A1, Phase B5 owner
 * decision D6: conservative caching only).
 */

/**
 * A per-user response (management data, readiness) that no shared cache
 * (Cloudflare, Nginx, a corporate proxy) may store or serve to anyone else:
 * `private, no-store`, varying on the credential.
 */
export function setPrivateNoStore(res) {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Authorization');
}

/**
 * A visitor-facing catalog or menu read. The same URL also serves the
 * owner's private preview of an unpublished listing, and a partner may hide
 * an offering or change a price at any moment, so no shared cache may keep
 * it and every reuse is revalidated (ETag): a hidden or re-priced offering
 * is never served stale. A short public cache stays off until its
 * invalidation is proven (owner decision D6).
 */
export function setPrivateRevalidate(res) {
  res.set('Cache-Control', 'private, no-cache');
  res.vary('Authorization');
}
