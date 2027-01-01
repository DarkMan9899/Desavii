/**
 * The selected company's working day: what waits for an answer, who comes
 * today and next, what needs attention, and only then what happened over a
 * period.
 *
 * Every figure is counted by the API over all of the company's records.
 * What the person's company role may not see is left out, never shown as
 * zero.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import PeriodPicker from '../../../../components/workspace/PeriodPicker.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import { UnreadNotificationsPanel } from '../../../notifications/index.js';
import { PartnerPayableBalanceCard } from '../../../payments/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import ActivitySection from './ActivitySection.jsx';
import AwaitingReviewsPanel from './AwaitingReviewsPanel.jsx';
import ListingsPanel from './ListingsPanel.jsx';
import RequestsPanel from './RequestsPanel.jsx';
import SchedulePanel from './SchedulePanel.jsx';
import TodayFigures from './TodayFigures.jsx';

export default function CompanyDashboard({ dashboard, hasPersonal = true }) {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const workspace = useCompanyWorkspace();
  const { activePartnerId } = usePartnerContext();
  const canViewFinances = usePartnerCapability(
    PARTNER_CAPABILITIES.VIEW_FINANCES,
  );
  const canAnswerReviews = usePartnerCapability(
    PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
  );
  const { query, period, isTooLong, choosePeriod } = dashboard;
  const { data } = query;

  if (!data) {
    return (
      <DetailState
        query={query}
        errorTitle={t('partner.dashboard.error.title')}
      />
    );
  }

  return (
    <>
      <TodayFigures data={data} hasMessages={hasPersonal} />
      <DetailColumns
        aside={
          <>
            {data.listings && <ListingsPanel listings={data.listings} />}
            {canAnswerReviews && <AwaitingReviewsPanel />}
            {hasPersonal && (
              <UnreadNotificationsPanel
                audience={workspace}
                allHref={partnerHref('notifications')}
              />
            )}
            {canViewFinances && (
              <PartnerPayableBalanceCard partnerId={activePartnerId} />
            )}
          </>
        }
      >
        <RequestsPanel requests={data.bookings.pending} />
        <SchedulePanel
          kind="today"
          bookings={data.bookings.today}
          filters={{
            status: 'CONFIRMED',
            from: data.today,
            to: data.today,
          }}
        />
        <SchedulePanel
          kind="upcoming"
          bookings={data.bookings.upcoming}
          filters={{ status: 'CONFIRMED', from: data.today }}
        />
      </DetailColumns>
      <ActivitySection
        activity={data.bookings.activity}
        range={data.range}
        isUpdating={query.isPlaceholderData}
        controls={
          <PeriodPicker
            period={period}
            isTooLong={isTooLong}
            onChange={choosePeriod}
          />
        }
      />
    </>
  );
}

CompanyDashboard.propTypes = {
  // What `useCompanyDashboard` returned.
  dashboard: PropTypes.shape({
    query: PropTypes.shape({
      // eslint-disable-next-line react/forbid-prop-types -- validated by the panels
      data: PropTypes.object,
      isPlaceholderData: PropTypes.bool,
    }).isRequired,
    period: PropTypes.shape({ range: PropTypes.string }).isRequired,
    isTooLong: PropTypes.bool.isRequired,
    choosePeriod: PropTypes.func.isRequired,
  }).isRequired,
  // Also what is the person's own, whatever the company: messages and
  // notifications.
  hasPersonal: PropTypes.bool,
};
