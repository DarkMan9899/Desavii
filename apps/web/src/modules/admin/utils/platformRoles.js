/** Every platform role an account can hold, from the widest audience on. */
export const PLATFORM_ROLES = Object.freeze([
  'CUSTOMER',
  'MANAGER',
  'MARKETING',
  'SUPPORT',
  'MODERATOR',
  'ADMIN',
  'SUPER_ADMIN',
]);

/** @returns {string} what the role is called in the interface */
export const roleName = (t, code) =>
  t(`admin.notifications.announcement.roles.${code}`, { defaultValue: code });
