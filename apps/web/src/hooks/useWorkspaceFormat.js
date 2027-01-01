/**
 * Numbers, dates and amounts in the interface language. An amount is shown
 * in the currency it was recorded in, never converted: an administrator
 * compares it with the booking, not with a shop price.
 */

import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { createDateFormatter } from '@desavii/ui/utils/dateFormat';
import { createNumberFormatter } from '@desavii/ui/utils/numberFormat';

export const EMPTY_VALUE = '—';

const format = (formatter, value) =>
  value ? formatter.format(new Date(value)) : EMPTY_VALUE;

export default function useWorkspaceFormat() {
  const { locale } = useParams();

  return useMemo(() => {
    const date = createDateFormatter(locale, { dateStyle: 'medium' });
    const dateTime = createDateFormatter(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const calendarDay = createDateFormatter(locale, {
      dateStyle: 'medium',
      timeZone: 'UTC',
    });
    const shortDay = createDateFormatter(locale, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    const longDay = createDateFormatter(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const weekday = createDateFormatter(locale, {
      weekday: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const month = createDateFormatter(locale, {
      month: 'short',
      timeZone: 'UTC',
    });
    const number = createNumberFormatter(locale);
    const change = createNumberFormatter(locale, {
      signDisplay: 'exceptZero',
    });
    const percent = createNumberFormatter(locale, {
      style: 'percent',
      maximumFractionDigits: 0,
    });

    return {
      /** The day of a moment. */
      formatDate: (value) => format(date, value),
      /** A moment, to the minute. */
      formatDateTime: (value) => format(dateTime, value),
      /** A `YYYY-MM-DD` calendar day, the same day in every time zone. */
      formatDay: (value) => format(calendarDay, value),
      /** The same in full, with its weekday: the heading of a day. */
      formatLongDay: (value) => format(longDay, value),
      /** The same without the year, for chart axes. */
      formatShortDay: (value) => format(shortDay, value),
      /** The same as a day of its week, for a calendar's columns. */
      formatWeekday: (value) => format(weekday, value),
      /** Only its month, for a day shown as a calendar leaf. */
      formatMonth: (value) => format(month, value),
      formatNumber: (value) =>
        value === null || value === undefined
          ? EMPTY_VALUE
          : number.format(Number(value)),
      /** A difference, with its sign: +12, −3, 0. */
      formatChange: (value) => change.format(value),
      formatPercent: (value) => percent.format(value),
      formatAmount: (value, currency) =>
        value === null || value === undefined || !currency
          ? EMPTY_VALUE
          : createNumberFormatter(locale, {
              style: 'currency',
              currency,
              currencyDisplay: 'narrowSymbol',
              // 48,000, but 48,000.50.
              trailingZeroDisplay: 'stripIfInteger',
            }).format(Number(value)),
    };
  }, [locale]);
}
