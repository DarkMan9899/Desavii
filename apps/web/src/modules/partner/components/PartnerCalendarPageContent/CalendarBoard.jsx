/**
 * The calendar itself: a month to choose dates in, a week with what each
 * day holds, or one day in detail. Departures with a start time stand on an
 * hour axis; units booked by the date never pretend to have one.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { PartnerCalendarEditor } from '@desavii/ui/components/dashboard';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import { Button, Card } from '@desavii/ui/components/primitives';
import ScrollTabs from '../../../../components/workspace/ScrollTabs.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { addDays, todayIso, weekDates } from './calendarDateGrid.js';
import { getDaySources } from './calendarSourceIndex.js';
import {
  dayDetails,
  dayStatusLabels,
  presentSources,
  sourceLabels,
} from './calendarTexts.js';
import CalendarNav from './CalendarNav.jsx';
import HourTimeline from './HourTimeline.jsx';
import InventoryEvents from './InventoryEvents.jsx';
import { CALENDAR_VIEWS } from './useCalendarView.js';
import WeekDays from './WeekDays.jsx';
import styles from './CalendarBoard.module.scss';

const PREFIX = 'partner.calendar';
const MONDAY = 1;
const DAYS_PER_WEEK = 7;
const SKELETON_HEIGHT = 240;

const mapValues = (record, transform) =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, transform(value)]),
  );

function TodayButton({ calendar }) {
  const { t } = useTranslation();
  if (calendar.isTodayShown) return null;
  return (
    <Button variant="secondary" size="sm" onClick={calendar.showToday}>
      {t(`${PREFIX}.day.today`)}
    </Button>
  );
}

function MonthView({ calendar, unit, inventory, selection = null, onSelect }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatAmount } = useWorkspaceFormat();
  const { days, eventsByDate } = inventory;

  return (
    <PartnerCalendarEditor
      viewMonth={calendar.month}
      onViewMonthChange={calendar.showMonth}
      statusByDate={mapValues(days, ({ status }) => status)}
      statusLabels={dayStatusLabels(t)}
      sourceIndicatorsByDate={mapValues(
        Object.fromEntries(eventsByDate),
        presentSources,
      )}
      sourceLabels={sourceLabels(t)}
      detailsByDate={mapValues(days, (day) =>
        dayDetails(day, unit, { t, formatAmount }),
      )}
      selection={selection}
      onSelectionChange={onSelect}
      locale={locale}
      today={todayIso()}
      weekStartsOn={MONDAY}
      previousMonthLabel={t('partner.listingWizard.datePicker.previousMonth')}
      nextMonthLabel={t('partner.listingWizard.datePicker.nextMonth')}
      headerAction={<TodayButton calendar={calendar} />}
      isLoading={inventory.isPending}
    />
  );
}

/** One day or seven, with the same steps back and forward. */
function DatesView({
  calendar,
  listingId,
  units,
  unit,
  inventory,
  selection = null,
  onSelect,
}) {
  const { t } = useTranslation();
  const { formatLongDay, formatShortDay } = useWorkspaceFormat();
  const { range, view } = calendar;
  const isWeek = view === 'week';
  const step = isWeek ? DAYS_PER_WEEK : 1;
  const dates = isWeek ? weekDates(range.from) : [range.from];
  const selectDate = (date) => onSelect({ start: date, end: null });

  const renderDates = () => {
    if (unit.time_slot_start) {
      return (
        <HourTimeline
          listingId={listingId}
          units={units}
          dates={dates}
          selected={{ unitId: unit.id, date: selection?.start }}
          onSelect={(unitId, date) =>
            onSelect({ start: date, end: null }, unitId)
          }
        />
      );
    }
    if (inventory.isPending) {
      return <Skeleton variant="rect" height={SKELETON_HEIGHT} />;
    }
    return isWeek ? (
      <WeekDays
        dates={dates}
        days={inventory.days}
        eventsByDate={inventory.eventsByDate}
        unit={unit}
        today={todayIso()}
        selectedDate={selection?.start}
        onSelect={selectDate}
      />
    ) : (
      <InventoryEvents
        events={getDaySources(inventory.eventsByDate, range.from)}
        connections={inventory.connections}
      />
    );
  };

  return (
    <div className={styles.view}>
      <CalendarNav
        label={
          isWeek
            ? `${formatShortDay(range.from)} – ${formatShortDay(range.to)}`
            : formatLongDay(range.from)
        }
        previousLabel={t(
          `${PREFIX}.${isWeek ? 'week.previousWeek' : 'day.previousDay'}`,
        )}
        nextLabel={t(`${PREFIX}.${isWeek ? 'week.nextWeek' : 'day.nextDay'}`)}
        onPrevious={() => calendar.showDate(addDays(calendar.date, -step))}
        onNext={() => calendar.showDate(addDays(calendar.date, step))}
      >
        <TodayButton calendar={calendar} />
      </CalendarNav>
      {renderDates()}
    </div>
  );
}

export default function CalendarBoard(props) {
  const { t } = useTranslation();
  const { calendar, inventory } = props;

  const renderView = () => {
    if (inventory.isError) {
      return (
        <ErrorState
          title={t('workspace.common.loadError')}
          retryLabel={t('workspace.common.retry')}
          onRetry={inventory.retry}
        />
      );
    }
    const View = calendar.view === 'month' ? MonthView : DatesView;
    // eslint-disable-next-line react/jsx-props-no-spreading -- the same calendar, shown another way
    return <View {...props} />;
  };

  return (
    <Card as="section" padding="md" aria-label={t(`${PREFIX}.heading`)}>
      <div className={styles.board}>
        <ScrollTabs
          label={t(`${PREFIX}.views.ariaLabel`)}
          activeTab={calendar.view}
          onChange={calendar.showView}
          tabs={CALENDAR_VIEWS.map((view) => ({
            id: view,
            label: t(`${PREFIX}.views.${view}`),
            panel: view === calendar.view ? renderView() : null,
          }))}
        />
      </div>
    </Card>
  );
}

const calendarShape = PropTypes.shape({
  view: PropTypes.oneOf(CALENDAR_VIEWS).isRequired,
  date: PropTypes.string.isRequired,
  month: PropTypes.shape({
    year: PropTypes.number.isRequired,
    month: PropTypes.number.isRequired,
  }).isRequired,
  range: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  isTodayShown: PropTypes.bool.isRequired,
  showDate: PropTypes.func.isRequired,
  showMonth: PropTypes.func.isRequired,
  showToday: PropTypes.func.isRequired,
  showView: PropTypes.func.isRequired,
});

const viewProps = {
  calendar: calendarShape.isRequired,
  unit: PropTypes.shape({
    id: PropTypes.number.isRequired,
    bookable_unit_type: PropTypes.string.isRequired,
    time_slot_start: PropTypes.string,
  }).isRequired,
  inventory: PropTypes.shape({
    days: PropTypes.objectOf(PropTypes.shape({})).isRequired,
    eventsByDate: PropTypes.instanceOf(Map).isRequired,
    connections: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    isPending: PropTypes.bool.isRequired,
    isError: PropTypes.bool.isRequired,
    retry: PropTypes.func.isRequired,
  }).isRequired,
  selection: PropTypes.shape({
    start: PropTypes.string,
    end: PropTypes.string,
  }),
  // ({start, end}, unitId when another departure was chosen)
  onSelect: PropTypes.func.isRequired,
};

const datesViewProps = {
  ...viewProps,
  listingId: PropTypes.number.isRequired,
  units: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number.isRequired }))
    .isRequired,
};

TodayButton.propTypes = { calendar: calendarShape.isRequired };
MonthView.propTypes = viewProps;
DatesView.propTypes = datesViewProps;
CalendarBoard.propTypes = datesViewProps;
