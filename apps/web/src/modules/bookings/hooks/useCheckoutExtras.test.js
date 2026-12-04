import { describe, test, expect } from 'vitest';
import {
  readChangedExtras,
  readRefusedExtraIds,
  EXTRAS_PRICE_CHANGED_ERROR_CODE,
} from './useCheckoutExtras.js';

describe('useCheckoutExtras readers (Phase B5)', () => {
  test('reads the current lines from an EXTRAS_PRICE_CHANGED refusal', () => {
    expect(
      readChangedExtras({
        code: EXTRAS_PRICE_CHANGED_ERROR_CODE,
        details: {
          lines: [
            {
              catalog_item_id: 7,
              title: 'Breakfast',
              pricing_basis: 'PER_NIGHT',
              quantity: 1,
              multiplier: 3,
              unit_price_amount: '5000.00',
              line_total_amount: '15000.00',
              currency: 'AMD',
            },
          ],
          subtotal_amount: '15000.00',
          currency: 'AMD',
        },
      }),
    ).toEqual({
      lines: [
        {
          catalogItemId: 7,
          title: 'Breakfast',
          pricingBasis: 'PER_NIGHT',
          quantity: 1,
          multiplier: 3,
          unitPriceAmount: '5000.00',
          lineTotalAmount: '15000.00',
        },
      ],
      subtotalAmount: '15000.00',
      currency: 'AMD',
    });
  });

  test('ignores any other error', () => {
    expect(readChangedExtras({ code: 'MENU_PRICE_CHANGED' })).toBeNull();
    expect(readChangedExtras(null)).toBeNull();
  });

  test('names every refused item (unavailable, over the limit, not applicable)', () => {
    expect(
      readRefusedExtraIds({
        details: [
          { issue: 'EXTRA_UNAVAILABLE', catalogItemId: 1 },
          { issue: 'EXTRA_QUANTITY_INVALID', catalogItemId: 2 },
          { issue: 'EXTRA_NOT_APPLICABLE', catalogItemId: 3 },
          { issue: 'EXTRA_GUEST_COUNT_REQUIRED', catalogItemId: 4 },
          { issue: 'MENU_ITEM_UNAVAILABLE', menuItemId: 9 },
        ],
      }),
    ).toEqual([1, 2, 3, 4]);
  });
});
