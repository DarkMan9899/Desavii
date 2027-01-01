/**
 * As whom somebody is told about a booking, when one event can reach people
 * in different roles: the workspace its link opens, and whose words it uses.
 */
export const NOTIFICATION_AUDIENCE = Object.freeze({
  CUSTOMER: 'account',
  OWNER: 'partner',
  MANAGER: 'manager',
});

export default NOTIFICATION_AUDIENCE;
