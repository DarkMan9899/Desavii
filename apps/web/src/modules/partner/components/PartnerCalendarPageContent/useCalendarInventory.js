/**
 * Everything the calendar knows about one unit in the dates on screen: its
 * days, what happens on each of them (bookings, holds, blocks, outside
 * reservations) and the records behind them. One failed request makes the
 * calendar say so: a day without its bookings would look free.
 */

import { useMemo } from 'react';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  useBlackoutsQuery,
  useExternalReservationsQuery,
  useInventoryBlocksQuery,
  useInventoryConnectionsQuery,
  useUnitHoldsQuery,
} from '../../../availability/index.js';
import { useUnitBookingsQuery } from '../../../bookings/index.js';
import { buildDaySourceIndex } from './calendarSourceIndex.js';
import useCalendarDays from './useCalendarDays.js';

const NONE = [];

export default function useCalendarInventory({ listingId, unit, range }) {
  const { activePartnerId } = usePartnerContext();
  const { from, to } = range;
  const days = useCalendarDays({ listingId, unitId: unit.id, from, to });
  const bookings = useUnitBookingsQuery(activePartnerId, unit.id, from, to);
  const holds = useUnitHoldsQuery(unit.id, from, to);
  const blocks = useInventoryBlocksQuery(listingId);
  const externals = useExternalReservationsQuery(listingId);
  const closures = useBlackoutsQuery(listingId);
  const connections = useInventoryConnectionsQuery(activePartnerId);
  const requests = [days, bookings, holds, blocks, externals, closures];

  const eventsByDate = useMemo(
    () =>
      buildDaySourceIndex(
        {
          bookings: bookings.data,
          holds: holds.data,
          blocks: blocks.data,
          externalReservations: externals.data,
        },
        unit,
        { from, to },
      ),
    [bookings.data, holds.data, blocks.data, externals.data, unit, from, to],
  );

  return {
    days: days.days,
    eventsByDate,
    blocks: (blocks.data ?? NONE).filter(
      (block) => block.bookable_unit_id === unit.id && !block.released_at,
    ),
    externals: (externals.data ?? NONE).filter(
      (reservation) =>
        reservation.bookable_unit_id === unit.id && !reservation.cancelled_at,
    ),
    closures: closures.data ?? NONE,
    // Only names an outside reservation's source, so it holds nothing up.
    connections: connections.data ?? NONE,
    isPending: requests.some((request) => request.isPending),
    isError: requests.some((request) => request.isError),
    retry: () =>
      requests
        .filter((request) => request.isError)
        .forEach((request) => request.refetch()),
    refetchDays: days.refetch,
  };
}
