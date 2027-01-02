/** What a unit is called: its own name, its hour, or what kind it is. */

import { BOOKABLE_UNIT_TYPES } from '../../availability/index.js';

const HOURS_AND_MINUTES = 5;

export const toTime = (value) => value.slice(0, HOURS_AND_MINUTES);

export const unitKind = (unit, t) =>
  BOOKABLE_UNIT_TYPES.includes(unit.bookable_unit_type)
    ? t(`partner.listingWizard.bookableUnitTypes.${unit.bookable_unit_type}`)
    : unit.bookable_unit_type;

export default function unitName(unit, t) {
  if (unit.unit_label) return unit.unit_label;
  if (unit.time_slot_start) return toTime(unit.time_slot_start);
  return unitKind(unit, t);
}
