/**
 * Every assigned company at once: the totals, how each company stands, and
 * the requests that have waited the longest wherever they were made. Counted
 * by the API over the manager's current assignments only.
 */

import { useTranslation } from 'react-i18next';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import MetricGrid from '../../../../components/workspace/MetricGrid.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import PanelPair from '../../../../components/workspace/PanelPair.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useMyManagerDashboardQuery } from '../../../managers/index.js';
import { useUnreadConversationCountQuery } from '../../../messaging/index.js';
import { UnreadNotificationsPanel } from '../../../notifications/index.js';
import {
  AnswerDeadline,
  BookingRows,
  usePartnerHref,
} from '../../../partner/index.js';
import CompaniesTable from './CompaniesTable.jsx';

const PREFIX = 'manager.dashboard.portfolio';

export default function PortfolioSection() {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const managerHref = usePartnerHref();
  const query = useMyManagerDashboardQuery();
  const { data: unreadMessages } = useUnreadConversationCountQuery();
  const { data } = query;

  if (!data) {
    return (
      <DetailState query={query} errorTitle={t('manager.companies.error')} />
    );
  }

  const { counts, companies, pending } = data;
  const figures = [
    { id: 'pending', value: counts.pending_requests },
    { id: 'today', value: counts.bookings_today },
    { id: 'upcoming', value: counts.upcoming_bookings },
    { id: 'attention', value: counts.listings_need_attention },
    {
      id: 'unavailable',
      value: counts.units_unavailable_today,
      detail: t('partner.dashboard.figures.outOf', {
        value: formatNumber(counts.units),
      }),
    },
    { id: 'messages', value: unreadMessages, href: managerHref('messages') },
  ];

  return (
    <DashboardSection
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`, {
        value: formatNumber(counts.companies),
      })}
    >
      <MetricGrid
        metrics={figures.map(({ id, value, href, detail }) => ({
          id,
          href,
          label: t(`${PREFIX}.figures.${id}`),
          value: formatNumber(value),
          detail: detail ?? t(`${PREFIX}.figures.${id}Note`),
        }))}
      />
      <CompaniesTable companies={companies} />
      <PanelPair>
        <Panel
          title={t(`${PREFIX}.requests.heading`)}
          description={
            pending.total > pending.items.length
              ? t(`${PREFIX}.requests.some`, {
                  shown: formatNumber(pending.items.length),
                  value: formatNumber(pending.total),
                })
              : t('partner.dashboard.requests.description')
          }
          emptyText={
            pending.total === 0
              ? t('partner.dashboard.requests.empty')
              : undefined
          }
          isFlush={pending.total > 0}
        >
          <BookingRows
            bookings={pending.items}
            renderAside={({ answer_by: answerBy }) => (
              <AnswerDeadline answerBy={answerBy} />
            )}
          />
        </Panel>
        <UnreadNotificationsPanel
          audience="manager"
          allHref={managerHref('notifications')}
        />
      </PanelPair>
    </DashboardSection>
  );
}
