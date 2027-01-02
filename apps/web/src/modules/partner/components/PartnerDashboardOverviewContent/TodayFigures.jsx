/** The day in numbers. Each opens what it counts, where a page shows it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useUnreadConversationCountQuery } from '../../../messaging/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

const PREFIX = 'partner.dashboard.figures';

export default function TodayFigures({ data, hasMessages }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { data: unreadMessages } = useUnreadConversationCountQuery({
    enabled: hasMessages,
  });
  const { today, bookings, availability } = data;

  const figures = [
    {
      id: 'pending',
      value: bookings.pending.total,
      href: partnerHref('bookings', { status: 'PENDING_VENDOR' }),
    },
    {
      id: 'today',
      value: bookings.today.total,
      href: partnerHref('bookings', {
        status: 'CONFIRMED',
        from: today,
        to: today,
      }),
    },
    { id: 'upcoming', value: bookings.upcoming.total },
    hasMessages && {
      id: 'messages',
      value: unreadMessages,
      href: partnerHref('messages'),
    },
    availability && {
      id: 'unavailable',
      value: availability.unavailable_today,
      href: partnerHref('calendar'),
      detail: t(`${PREFIX}.outOf`, { value: formatNumber(availability.units) }),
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

TodayFigures.propTypes = {
  data: PropTypes.shape({
    today: PropTypes.string.isRequired,
    bookings: PropTypes.objectOf(PropTypes.shape({ total: PropTypes.number }))
      .isRequired,
    availability: PropTypes.shape({
      units: PropTypes.number.isRequired,
      unavailable_today: PropTypes.number.isRequired,
    }),
  }).isRequired,
  // The person's own conversations, whatever the company.
  hasMessages: PropTypes.bool.isRequired,
};
