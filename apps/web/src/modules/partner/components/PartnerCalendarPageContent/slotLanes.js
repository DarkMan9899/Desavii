/**
 * Departures that run at the same time stand side by side on the hour axis
 * instead of covering each other: each gets a lane, and the width of a lane
 * depends on how many run together.
 */

/**
 * @param {Array<{id: number, time_slot_start: string, time_slot_end: string}>} units
 * @returns {Array<{unit: object, lane: number, laneCount: number}>} by start time
 */
export default function assignLanes(units) {
  const byStart = [...units].sort((a, b) =>
    a.time_slot_start.localeCompare(b.time_slot_start),
  );
  const placed = [];
  let together = [];
  let laneEnds = [];

  const closeGroup = () => {
    placed.push(
      ...together.map((slot) => ({ ...slot, laneCount: laneEnds.length })),
    );
    together = [];
    laneEnds = [];
  };

  byStart.forEach((unit) => {
    const start = unit.time_slot_start;
    if (laneEnds.every((end) => end <= start)) closeGroup();
    const free = laneEnds.findIndex((end) => end <= start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = unit.time_slot_end;
    together.push({ unit, lane });
  });
  closeGroup();
  return placed;
}
