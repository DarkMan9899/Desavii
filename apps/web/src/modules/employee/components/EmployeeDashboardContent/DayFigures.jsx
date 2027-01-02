/** The day in numbers. Each opens the page with exactly what it counts. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useUnreadConversationCountQuery } from '../../../messaging/index.js';
import { usePartnerHref } from '../../../partner/index.js';

const PREFIX = 'employee.dashboard.figures';

export default function DayFigures({ day, schedule = undefined }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { data: unreadMessages } = useUnreadConversationCountQuery();
  const { bookings, availability } = day;

  const figures = [
    {
      id: 'pending',
      value: bookings.pending.total,
      href: partnerHref('bookings', { status: 'PENDING_VENDOR' }),
    },
    { id: 'today', value: schedule?.total, href: partnerHref('schedule') },
    { id: 'messages', value: unreadMessages, href: partnerHref('messages') },
    availability && {
      id: 'unavailable',
      value: availability.unavailable_today,
      href: partnerHref('calendar'),
      detail: t('partner.dashboard.figures.outOf', {
        value: formatNumber(availability.units),
      }),
    },
  ].filter(Boolean);

  return (
    <MetricGrid
      metrics={figures.map(({ id, href, value, detail }) => ({
        id,
        href,
        label: t(`${PREFIX}.${id}`),
        value: formatNumber(value),
        detail: detail ?? t(`${PREFIX}.${id}Note`),
      }))}
    />
  );
}

DayFigures.propTypes = {
  // `GET /partners/:id/dashboard`.
  day: PropTypes.shape({
    bookings: PropTypes.shape({
      pending: PropTypes.shape({ total: PropTypes.number.isRequired })
        .isRequired,
    }).isRequired,
    availability: PropTypes.shape({
      units: PropTypes.number.isRequired,
      unavailable_today: PropTypes.number.isRequired,
    }),
  }).isRequired,
  // Today's; missing when it could not be loaded.
  schedule: PropTypes.shape({ total: PropTypes.number.isRequired }),
};
