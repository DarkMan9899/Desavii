/**
 * Builds a minimal, valid iCalendar feed from the days nothing is left to
 * book (Phase 17 §20 — export). Deliberately exposes nothing
 * customer-identifying: `SUMMARY` is a generic "Reserved" label, never a
 * guest name/email/phone, even though `external_reservations`/`bookings`
 * may carry that data internally — an external calendar consumer only
 * ever needs to know a date range is occupied.
 */

function toIcsDate(isoDate) {
  return isoDate.replace(/-/g, '');
}

function addDaysIso(isoDate, delta) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** RFC 5545 §3.3.11 — a partner's text stays inside its own line. */
function escapeText(text) {
  return text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
}

/** RFC 5545 §3.8.7.2 — `YYYYMMDDTHHMMSSZ`. */
function toIcsInstant(instant) {
  return `${instant.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/**
 * @param {object} input
 * @param {string} input.calendarName
 * @param {string} input.calendarId - keeps event ids apart between calendars
 * @param {Array<{dateFrom:string, dateTo:string}>} input.occupiedRanges - first and last occupied day
 * @param {Date} input.generatedAt
 * @returns {string} raw .ics text
 */
export function buildIcsExport({
  calendarName,
  calendarId,
  occupiedRanges,
  generatedAt,
}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//desavii//Inventory Export//EN',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
    'CALSCALE:GREGORIAN',
  ];

  occupiedRanges.forEach((range) => {
    // iCal DTEND is exclusive: the day after the last occupied one.
    const dtEnd = addDaysIso(range.dateTo, 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:desavii-${calendarId}-${range.dateFrom}@desavii.local`,
      `DTSTAMP:${toIcsInstant(generatedAt)}`,
      `DTSTART;VALUE=DATE:${toIcsDate(range.dateFrom)}`,
      `DTEND;VALUE=DATE:${toIcsDate(dtEnd)}`,
      'SUMMARY:Reserved',
      'STATUS:CONFIRMED',
      'END:VEVENT',
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export default buildIcsExport;
