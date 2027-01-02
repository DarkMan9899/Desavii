/** Why another site's calendar could not be read, in the person's language. */
export default function describeFeedError(t, code) {
  return t(`partner.connections.feedErrors.${code ?? 'UNKNOWN'}`);
}
