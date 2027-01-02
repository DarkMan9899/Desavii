import { describe, test, expect } from 'vitest';
import i18n from 'i18next';
import {
  ADMIN_STATUS_KINDS,
  statusLabelKey,
  statusOptions,
} from './adminStatus.js';

const ALL = Object.entries(ADMIN_STATUS_KINDS).flatMap(([kind, { variants }]) =>
  Object.keys(variants).map((status) => [kind, status]),
);

describe('adminStatus', () => {
  test.each(['hy', 'en', 'ru'])(
    'every status is named in words (%s)',
    (lng) => {
      const missing = ALL.filter(
        ([kind, status]) =>
          !i18n.exists(statusLabelKey(kind, status), { lng, fallbackLng: [] }),
      );
      expect(missing).toEqual([]);
    },
  );

  test('a booking cancelled by its customer is not “cancelled by you” to an administrator', () => {
    const t = i18n.getFixedT('en');
    const [option] = statusOptions(t, 'booking', ['CANCELLED_BY_CUSTOMER']);
    expect(option.value).toBe('CANCELLED_BY_CUSTOMER');
    expect(option.label).not.toMatch(/you/i);
  });
});
