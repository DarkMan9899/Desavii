/**
 * Phase B5 — the booking email's selection summary: built from the
 * immutable snapshots only, titles/quantities/amounts only.
 */

import { describe, test, expect } from '@jest/globals';
import { summarizeOptionalSelections } from '../../../../src/modules/bookings/services/optionalSelectionsSummary.js';

describe('summarizeOptionalSelections', () => {
  test('lists pre-order dishes and extras with their line totals, nothing personal', () => {
    const summary = summarizeOptionalSelections({
      guestContactSnapshot: { fullName: 'Ada', email: 'ada@example.com' },
      items: [
        {
          menuSelections: [
            {
              title: 'Gata',
              quantity: 3,
              unitPriceAmount: '1500.00',
              currencyCode: 'AMD',
            },
          ],
          catalogSelections: [
            {
              title: 'Transfer',
              quantity: 1,
              pricingBasis: 'PER_BOOKING',
              multiplier: 1,
              lineTotalAmount: '10000.00',
              currencyCode: 'AMD',
            },
          ],
        },
      ],
    });
    expect(summary).toEqual([
      {
        kind: 'MENU_PREORDER',
        title: 'Gata',
        quantity: 3,
        lineTotalAmount: '4500.00',
        currency: 'AMD',
      },
      {
        kind: 'EXTRA',
        title: 'Transfer',
        quantity: 1,
        pricingBasis: 'PER_BOOKING',
        multiplier: 1,
        lineTotalAmount: '10000.00',
        currency: 'AMD',
      },
    ]);
    expect(JSON.stringify(summary)).not.toContain('ada@example.com');
  });

  test('a booking without selections summarizes to nothing', () => {
    expect(summarizeOptionalSelections({ items: [{}] })).toEqual([]);
    expect(summarizeOptionalSelections(null)).toEqual([]);
  });
});
