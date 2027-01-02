/** The first bookings of today's schedule, and the way to all of them. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerHref } from '../../../partner/index.js';
import ScheduleRows, {
  scheduledBookingsShape,
} from '../shared/ScheduleRows.jsx';

const PREFIX = 'employee.dashboard.today';
const SHOWN = 8;

export default function TodayPanel({ query }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { total = 0, bookings = [] } = query.data ?? {};

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      actions={
        <TextLink href={partnerHref('schedule')}>
          {total > SHOWN
            ? t('partner.dashboard.showAll', { value: formatNumber(total) })
            : t(`${PREFIX}.open`)}
        </TextLink>
      }
      isError={query.isError && !query.data}
      onRetry={query.refetch}
      emptyText={total === 0 ? t(`${PREFIX}.empty`) : undefined}
      isFlush={total > 0}
    >
      <ScheduleRows bookings={bookings.slice(0, SHOWN)} />
    </Panel>
  );
}

TodayPanel.propTypes = {
  query: PropTypes.shape({
    data: PropTypes.shape({
      total: PropTypes.number.isRequired,
      bookings: scheduledBookingsShape.isRequired,
    }),
    isError: PropTypes.bool.isRequired,
    refetch: PropTypes.func.isRequired,
  }).isRequired,
};
