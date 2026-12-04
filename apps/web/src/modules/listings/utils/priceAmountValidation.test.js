import { describe, test, expect } from 'vitest';
import { validatePriceAmount } from './priceAmountValidation.js';

const t = (key) => key;

describe('validatePriceAmount', () => {
  test('a required price may not be blank', () => {
    expect(validatePriceAmount('  ', t)).toEqual({
      value: undefined,
      error: 'partner.listingMenu.priceAmountRequired',
    });
  });

  test('an optional blank price means "no price", never free', () => {
    expect(validatePriceAmount('', t, { required: false })).toEqual({
      value: null,
      error: undefined,
    });
  });

  test('zero is a real, explicit free price', () => {
    expect(validatePriceAmount('0', t, { required: false })).toEqual({
      value: 0,
      error: undefined,
    });
  });

  test('accepts up to two decimals', () => {
    expect(validatePriceAmount('4500.50', t).value).toBe(4500.5);
  });

  test.each([
    ['12a', 'partner.listingMenu.priceAmountInvalid'],
    ['-1', 'partner.listingMenu.priceAmountNegative'],
    ['10000000000', 'partner.listingMenu.priceAmountTooLarge'],
    ['1.234', 'partner.listingMenu.priceAmountPrecision'],
  ])('refuses %s', (raw, error) => {
    expect(validatePriceAmount(raw, t)).toEqual({ value: undefined, error });
  });
});
