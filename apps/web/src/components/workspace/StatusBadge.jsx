/** The status of a marketplace record, see `recordStatus.js`. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import {
  RECORD_STATUS_KINDS,
  statusLabelKey,
} from '../../utils/recordStatus.js';

export default function StatusBadge({ kind, status }) {
  const { t } = useTranslation();
  return (
    <Badge
      size="sm"
      variant={RECORD_STATUS_KINDS[kind].variants[status] ?? 'neutral'}
      label={t(statusLabelKey(kind, status), { defaultValue: status })}
    />
  );
}

StatusBadge.propTypes = {
  kind: PropTypes.oneOf(Object.keys(RECORD_STATUS_KINDS)).isRequired,
  status: PropTypes.string.isRequired,
};
