/** Contact details as people type them, checked before they are sent. */

const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEB_PROTOCOL = /^https?:\/\//i;

export const isEmailAddress = (value) => EMAIL_ADDRESS.test(value.trim());

/** A complete web address, with its `https://`. */
export const isWebAddress = (value) =>
  WEB_PROTOCOL.test(value.trim()) && URL.canParse(value.trim());
