/** How an audit-log entry is worded in the interface's language. */

const PREFIX = 'admin.auditLogs';

/** `some_module.new_thing_done` → `some module: new thing done`. */
function humanizeAction(action) {
  const [scope, ...rest] = action.replace(/_/g, ' ').split('.');
  return `${scope}: ${rest.join('.')}`;
}

/** @returns {string} what was done; readable even before it has a translation */
export const auditActionLabel = (t, action) =>
  t(`${PREFIX}.action.${action}`, { defaultValue: humanizeAction(action) });

/** @returns {string} what it was done to: `Listing #131` */
export const auditTargetLabel = (t, entry) =>
  t(`${PREFIX}.detail.targetValue`, {
    type: t(`${PREFIX}.targetType.${entry.target_type}`, {
      defaultValue: entry.target_type.replace(/_/g, ' '),
    }),
    id: entry.target_id,
  });
