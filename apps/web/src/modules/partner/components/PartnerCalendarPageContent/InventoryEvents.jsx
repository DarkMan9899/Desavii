/**
 * What takes the unit on the chosen dates, one row each: a Desavii booking
 * (which opens), a hold that has not become a booking yet, a block made by
 * hand, or a reservation made elsewhere, which Desavii only mirrors.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import formatStay from '../../utils/formatStay.js';
import { SOURCE_TYPES } from './calendarSourceIndex.js';
import styles from './InventoryEvents.module.scss';

const PREFIX = 'partner.calendar';

/** Each kind's title, badge and further facts. */
function useEventTexts(connections) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const badge = (variant, label) => (
    <Badge size="sm" variant={variant} label={label} />
  );
  const quantity = (count) => t(`${PREFIX}.day.quantity`, { count });

  return {
    [SOURCE_TYPES.BOOKING]: (event) => ({
      title: (
        <TextLink href={partnerHref(`bookings/${event.id}`)}>
          {event.customerDisplayName ?? event.bookingReference}
        </TextLink>
      ),
      badge: <StatusBadge kind="booking" status={event.status} />,
      facts: [event.customerDisplayName && event.bookingReference],
    }),
    [SOURCE_TYPES.HOLD]: (event) => ({
      title: t(`${PREFIX}.sources.hold`),
      badge: badge('warning', t(`${PREFIX}.day.activeHoldBadge`)),
      facts: [
        event.expiresAt &&
          t(`${PREFIX}.day.holdExpires`, {
            time: formatDateTime(event.expiresAt),
          }),
      ],
    }),
    [SOURCE_TYPES.BLOCK]: (event) => ({
      title: t(`${PREFIX}.sources.block`),
      badge: badge(
        'neutral',
        t(`${PREFIX}.blocks.reasonCodes.${event.reasonCode}`),
      ),
      facts: [quantity(event.quantity), event.notes],
    }),
    [SOURCE_TYPES.EXTERNAL]: (event) => {
      const connection = connections.find(
        ({ id }) => id === event.connectionId,
      );
      const source = t(`${PREFIX}.external.sourceCodes.${event.sourceCode}`);
      return {
        title: event.guestName ?? source,
        badge: badge('info', source),
        facts: [
          quantity(event.quantity),
          event.externalReference,
          connection &&
            t(`${PREFIX}.day.viaConnection`, { name: connection.name }),
        ],
      };
    },
  };
}

export default function InventoryEvents({ events, connections }) {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const describe = useEventTexts(connections);
  if (events.length === 0) {
    return <p className={styles.none}>{t(`${PREFIX}.day.noEvents`)}</p>;
  }

  return (
    <ul className={styles.events}>
      {events.map((event) => {
        const { title, badge, facts } = describe[event.sourceType](event);
        const dates = formatStay(
          { date_from: event.dateFrom, date_to: event.dateTo },
          formatDay,
        );
        return (
          <li
            key={`${event.sourceType}-${event.id}`}
            className={`${styles.event} ${styles[`event--${event.sourceType.toLowerCase()}`]}`}
          >
            <span className={styles.heading}>
              <span className={styles.title}>{title}</span>
              {badge}
            </span>
            <span className={styles.facts}>
              {[dates, ...facts].filter(Boolean).join(' · ')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

InventoryEvents.propTypes = {
  events: PropTypes.arrayOf(
    PropTypes.shape({
      sourceType: PropTypes.oneOf(Object.values(SOURCE_TYPES)).isRequired,
      id: PropTypes.number.isRequired,
      dateFrom: PropTypes.string.isRequired,
      dateTo: PropTypes.string.isRequired,
    }),
  ).isRequired,
  connections: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number, name: PropTypes.string }),
  ).isRequired,
};
