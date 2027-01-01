/** How long a booking request still waits for the company's answer. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { answerTimeLeft } from '../../utils/answerTimeLeft.js';

export default function AnswerDeadline({ answerBy }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const { key, value, isUrgent } = answerTimeLeft(answerBy);

  return (
    <Badge
      size="sm"
      variant={isUrgent ? 'danger' : 'warning'}
      label={t(`partner.bookings.deadline.${key}`, {
        value: formatNumber(value),
      })}
    />
  );
}

AnswerDeadline.propTypes = {
  // The moment the request expires by itself.
  answerBy: PropTypes.string.isRequired,
};
