/** What a connection does for its company, and where its calendar is found. */

import { CONNECTION_DIRECTIONS } from '../../../availability/index.js';

const [IMPORT, EXPORT, BOTH] = CONNECTION_DIRECTIONS;
export const PURPOSES = Object.freeze({ IMPORT, EXPORT, BOTH });

export const isReading = (purpose) => purpose !== PURPOSES.EXPORT;
export const isSharing = (purpose) => purpose !== PURPOSES.IMPORT;

const CALENDAR_TYPE = 'ICAL';
const NO_CALENDAR_TYPE = 'MANUAL';

/** Only a purpose that reads needs a connector for the other calendar. */
export const connectorTypeOf = (purpose) =>
  isReading(purpose) ? CALENDAR_TYPE : NO_CALENDAR_TYPE;

/** Whether there is another site's calendar to read. */
export const readsCalendar = (connection) =>
  connection.connector_type === CALENDAR_TYPE &&
  isReading(connection.direction);

/** The full address another site reads this calendar from. */
export function sharedCalendarUrl(token) {
  const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
  return new URL(
    `${base}/inventory-connections/export/${token}`,
    window.location.origin,
  ).href;
}
