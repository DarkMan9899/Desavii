/**
 * The chosen dates: what they cost, what is left and what takes the rest,
 * and everything this person may change about them. Over several days a
 * number that differs is shown as its lowest and highest.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import formatStay from '../../utils/formatStay.js';
import { getPeriodSources } from './calendarSourceIndex.js';
import { hasDatePrices } from './calendarTexts.js';
import InventoryEvents from './InventoryEvents.jsx';
import useDateActions from './useDateActions.js';
import useSelectedDays from './useSelectedDays.js';
import styles from './SelectedDatesPanel.module.scss';

const PREFIX = 'partner.calendar';
const TAKEN_BY = ['confirmed', 'held', 'external', 'manual'];
const SKELETON_LINES = 4;

function lowestToHighest(values, format) {
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  return lowest === highest
    ? format(lowest)
    : `${format(lowest)} – ${format(highest)}`;
}

function useFacts(unit, days) {
  const { t } = useTranslation();
  const { formatAmount, formatNumber } = useWorkspaceFormat();
  const inventories = days.map((day) => day.inventory).filter(Boolean);
  const valuesOf = (key) => inventories.map((day) => Math.max(day[key], 0));
  const [{ priceCurrency }] = days;
  const prices = days
    .filter((day) => day.priceAmount && day.priceCurrency === priceCurrency)
    .map((day) => Number(day.priceAmount));

  return [
    hasDatePrices(unit) && {
      label: t(`${PREFIX}.facts.price`),
      value:
        // Every day needs a price in one currency for the period to have one.
        prices.length === days.length
          ? lowestToHighest(prices, (value) =>
              formatAmount(value, priceCurrency),
            )
          : t(`${PREFIX}.facts.noPrice`),
    },
    inventories.length > 0 && {
      label: t(`${PREFIX}.facts.available`),
      value: days.every((day) => day.isClosed)
        ? t(`${PREFIX}.facts.closed`)
        : t(`${PREFIX}.facts.ofTotal`, {
            available: lowestToHighest(valuesOf('available'), formatNumber),
            total: lowestToHighest(valuesOf('total'), formatNumber),
          }),
    },
    ...TAKEN_BY.map(
      (key) =>
        valuesOf(key).some(Boolean) && {
          label: t(`${PREFIX}.facts.${key}`),
          value: lowestToHighest(valuesOf(key), formatNumber),
        },
    ),
  ].filter(Boolean);
}

function Facts({ unit, days }) {
  return <DetailList items={useFacts(unit, days)} />;
}

export default function SelectedDatesPanel({
  listingId,
  unit,
  unitCount,
  usualPrice,
  dates,
  inventory,
  areEventsShown,
  onOpenDialog,
}) {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const days = useSelectedDays({
    listingId,
    unitId: unit.id,
    dates,
    days: inventory.days,
  });
  const { actions, closure } = useDateActions({
    listingId,
    unit,
    unitCount,
    usualPrice,
    dates,
    days,
    closures: inventory.closures,
    onChanged: inventory.refetchDays,
    onOpenDialog,
  });

  return (
    <Panel
      title={formatStay(
        { date_from: dates.from, date_to: dates.to },
        formatDay,
      )}
    >
      <div className={styles.content}>
        {days.length > 0 ? (
          <Facts unit={unit} days={days} />
        ) : (
          <Skeleton variant="text" count={SKELETON_LINES} />
        )}
        {closure && (
          <p className={styles.note}>
            {t(`${PREFIX}.closures.note`, {
              dates: formatStay(closure, formatDay),
            })}
          </p>
        )}
        {actions.length > 0 && (
          <div>
            <h3 className={styles.heading}>{t(`${PREFIX}.actionsLabel`)}</h3>
            <ActionButtons actions={actions} align="start" />
          </div>
        )}
        {areEventsShown && (
          <div>
            <h3 className={styles.heading}>{t(`${PREFIX}.day.events`)}</h3>
            <InventoryEvents
              events={getPeriodSources(
                inventory.eventsByDate,
                dates.from,
                dates.to,
              )}
              connections={inventory.connections}
            />
          </div>
        )}
      </div>
    </Panel>
  );
}

const unitShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  bookable_unit_type: PropTypes.string.isRequired,
});

Facts.propTypes = {
  unit: unitShape.isRequired,
  days: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
};

SelectedDatesPanel.propTypes = {
  listingId: PropTypes.number.isRequired,
  unit: unitShape.isRequired,
  unitCount: PropTypes.number.isRequired,
  // What a day costs without a price of its own; empty when not set.
  usualPrice: PropTypes.shape({
    amount: PropTypes.string,
    currency: PropTypes.string,
  }).isRequired,
  dates: PropTypes.shape({
    from: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  }).isRequired,
  inventory: PropTypes.shape({
    days: PropTypes.objectOf(PropTypes.shape({})).isRequired,
    eventsByDate: PropTypes.instanceOf(Map).isRequired,
    connections: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    closures: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    refetchDays: PropTypes.func.isRequired,
  }).isRequired,
  // Not where the calendar already lists them, or has not loaded them.
  areEventsShown: PropTypes.bool.isRequired,
  onOpenDialog: PropTypes.func.isRequired,
};
