/**
 * Requests waiting for the company's answer, the longest waiting first,
 * each with how long is left before it expires by itself.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import AnswerDeadline from '../shared/AnswerDeadline.jsx';
import BookingRows from './BookingRows.jsx';

const PREFIX = 'partner.dashboard.requests';

export default function RequestsPanel({ requests }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
      actions={
        requests.total > requests.items.length && (
          <TextLink
            href={partnerHref('bookings', { status: 'PENDING_VENDOR' })}
          >
            {t('partner.dashboard.showAll', {
              value: formatNumber(requests.total),
            })}
          </TextLink>
        )
      }
      emptyText={requests.total === 0 ? t(`${PREFIX}.empty`) : undefined}
      isFlush={requests.total > 0}
    >
      <BookingRows
        bookings={requests.items}
        renderAside={({ answer_by: answerBy }) => (
          <AnswerDeadline answerBy={answerBy} />
        )}
      />
    </Panel>
  );
}

RequestsPanel.propTypes = {
  requests: PropTypes.shape({
    total: PropTypes.number.isRequired,
    items: PropTypes.arrayOf(
      PropTypes.shape({ answer_by: PropTypes.string.isRequired }),
    ).isRequired,
  }).isRequired,
};
