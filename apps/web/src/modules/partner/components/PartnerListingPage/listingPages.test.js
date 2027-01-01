import { describe, expect, test } from 'vitest';
import { listingPagePath, listingPages } from './listingPages.js';

const COMMON = ['overview', 'edit', 'units'];
const LAST = ['calendar', 'analytics'];

describe('listingPages', () => {
  test.each([
    ['HOTEL', ['catalog']],
    ['PROPERTY', ['catalog']],
    ['CAR_RENTAL', ['catalog']],
    ['RESTAURANT', ['menu', 'openingHours']],
    ['TOUR', ['catalog', 'openingHours']],
    ['ATTRACTION', ['catalog', 'openingHours']],
  ])('%s has the pages its category uses', (type, own) => {
    expect(listingPages(type)).toEqual([...COMMON, ...own, ...LAST]);
  });
});

describe('listingPagePath', () => {
  test.each([
    ['overview', 'listings/7'],
    ['edit', 'listings/7/edit'],
    ['units', 'listings/7/rooms'],
    ['openingHours', 'listings/7/opening-hours'],
    ['calendar', 'calendar?listingId=7'],
    ['analytics', 'analytics/listings/7'],
  ])('%s', (page, path) => {
    expect(listingPagePath(7, page)).toBe(path);
  });
});
