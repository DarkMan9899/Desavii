/** Confirmed bookings: those of today, or the next ones. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import BookingRows from './BookingRows.jsx';

export default function SchedulePanel({ kind, bookings, filters }) {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const prefix = `partner.dashboard.${kind}`;

  return (
    <Panel
      title={t(`${prefix}.heading`)}
      actions={
        bookings.total > 0 && (
          <TextLink href={partnerHref('bookings', filters)}>
            {t('partner.dashboard.openInBookings')}
          </TextLink>
        )
      }
      emptyText={bookings.total === 0 ? t(`${prefix}.empty`) : undefined}
      isFlush={bookings.total > 0}
    >
      <BookingRows bookings={bookings.items} />
    </Panel>
  );
}

SchedulePanel.propTypes = {
  kind: PropTypes.oneOf(['today', 'upcoming']).isRequired,
  bookings: PropTypes.shape({
    total: PropTypes.number.isRequired,
    items: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number }))
      .isRequired,
  }).isRequired,
  // What the Bookings page narrows its list by to show these.
  filters: PropTypes.objectOf(PropTypes.string).isRequired,
};
