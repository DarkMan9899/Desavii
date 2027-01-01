/**
 * EmployeeScheduleContent — `/:locale/employee/schedule(?date=…)`. The
 * company's bookings day by day: who starts, who ends and who stays. The day
 * is kept in the address, so Back from a booking returns to it.
 */

import { useTranslation } from 'react-i18next';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import { Card } from '@desavii/ui/components/primitives';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  getBusinessToday,
  isCalendarDate,
} from '../../../../utils/businessDate.js';
import { PartnerPage } from '../../../partner/index.js';
import useScheduleQuery from '../../queries/useScheduleQuery.js';
import { PHASES } from '../../utils/scheduleRow.js';
import ScheduleRows from '../shared/ScheduleRows.jsx';
import DayPicker from './DayPicker.jsx';

const PREFIX = 'employee.schedule';
const DEFAULT_FILTERS = { date: '' };

export default function EmployeeScheduleContent() {
  const { t } = useTranslation();
  const { formatLongDay, formatNumber } = useWorkspaceFormat();
  const { activePartnerId } = usePartnerContext();
  const { filters, updateFilters } = useListFilters(DEFAULT_FILTERS);
  const today = getBusinessToday();
  const day = isCalendarDate(filters.date) ? filters.date : today;
  const query = useScheduleQuery(activePartnerId, day);
  const { data } = query;

  // Paging through days is one step back in the browser, not twenty.
  const showDay = (date) =>
    updateFilters({ date: date === today ? '' : date }, { replace: true });

  const groups = Object.values(PHASES)
    .map((phase) => ({
      phase,
      bookings: data?.bookings.filter((booking) => booking.phase === phase),
    }))
    .filter(({ bookings }) => bookings?.length > 0);
  const isCut = data && data.total > data.bookings.length;

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <DayPicker day={day} today={today} onChange={showDay} />
      {!data && <DetailState query={query} errorTitle={t(`${PREFIX}.error`)} />}
      {data?.total === 0 && (
        <Card padding="lg">
          <EmptyState
            title={t(`${PREFIX}.empty.title`)}
            description={t(`${PREFIX}.empty.description`, {
              date: formatLongDay(day),
            })}
          />
        </Card>
      )}
      {groups.map(({ phase, bookings }) => (
        <Panel
          key={phase}
          title={t(`${PREFIX}.groups.${phase}`)}
          description={t(`${PREFIX}.count`, {
            value: formatNumber(bookings.length),
          })}
          isFlush
        >
          <ScheduleRows bookings={bookings} />
        </Panel>
      ))}
      {isCut && (
        <p>
          {t(`${PREFIX}.cut`, {
            shown: formatNumber(data.bookings.length),
            total: formatNumber(data.total),
          })}
        </p>
      )}
    </PartnerPage>
  );
}
