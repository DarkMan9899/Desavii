/**
 * How many units a block or an outside reservation takes: a whole number
 * from 1 to the `INT UNSIGNED` max, as `availabilityValidators.js` asks. A
 * typed value that is not one is refused, never turned into another.
 */

import { INT_UNSIGNED_MAX } from '../../../availability/index.js';

const WHOLE_NUMBER_PATTERN = /^\d+$/;

export default function validateQuantity(rawValue, t) {
  const typed = rawValue.trim();
  const value = Number(typed);
  if (!WHOLE_NUMBER_PATTERN.test(typed) || value < 1) {
    return {
      value: undefined,
      error: t('partner.calendar.blocks.quantityInvalid'),
    };
  }
  return value > INT_UNSIGNED_MAX
    ? { value: undefined, error: t('partner.calendar.quantityTooLarge') }
    : { value, error: undefined };
}
