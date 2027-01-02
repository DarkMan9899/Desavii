/** What a bookable unit is: "Hotel room", "Tour departure". */
export function unitTypeName(t, unit) {
  return t(
    `partner.listingWizard.bookableUnitTypes.${unit.bookable_unit_type}`,
    { defaultValue: unit.bookable_unit_type },
  );
}

const clockTime = (time) => time.slice(0, 5);

/** A unit's departure window, or `null` for a unit booked by the day. */
export function unitTimeWindow(unit) {
  return unit.time_slot_start && unit.time_slot_end
    ? {
        start: clockTime(unit.time_slot_start),
        end: clockTime(unit.time_slot_end),
      }
    : null;
}

/** How a unit is told apart from the listing's other units. */
export function unitName(t, unit) {
  return (
    unit.unit_label || unitTimeWindow(unit)?.start || unitTypeName(t, unit)
  );
}
