import { describe, test, expect } from 'vitest';
import {
  findMistakes,
  NAME_LIMIT,
  toConnectionChanges,
  toFormValues,
  toNewConnection,
} from './connectionForm.js';

const FILLED = {
  purpose: 'IMPORT',
  listingId: '7',
  unitId: '12',
  feedUrl: 'https://calendar.example/a.ics',
  name: 'Room 2',
};
const SAVED = {
  direction: 'IMPORT',
  listing_id: 7,
  bookable_unit_id: 12,
  has_feed_url: true,
  name: 'Room 2',
};

describe('findMistakes', () => {
  test('accepts a complete form', () => {
    expect(findMistakes(FILLED)).toEqual({});
  });

  test('names every empty field, the unit once there is a listing', () => {
    expect(findMistakes(toFormValues())).toEqual({
      listingId: 'listingRequired',
      feedUrl: 'addressRequired',
      name: 'nameRequired',
    });
    expect(findMistakes({ ...FILLED, unitId: '' })).toEqual({
      unitId: 'unitRequired',
    });
  });

  test.each(['http://calendar.example/a.ics', 'calendar.example', 'https://'])(
    'refuses the address %s',
    (feedUrl) => {
      expect(findMistakes({ ...FILLED, feedUrl })).toEqual({
        feedUrl: 'addressInvalid',
      });
    },
  );

  test('needs neither a unit nor an address to share a calendar', () => {
    expect(
      findMistakes({ ...FILLED, purpose: 'EXPORT', unitId: '', feedUrl: '' }),
    ).toEqual({});
  });

  test('lets a saved address stay', () => {
    expect(
      findMistakes({ ...FILLED, feedUrl: '' }, { hasSavedAddress: true }),
    ).toEqual({});
  });

  test('limits the name to what the server takes', () => {
    expect(
      findMistakes({ ...FILLED, name: 'a'.repeat(NAME_LIMIT + 1) }),
    ).toEqual({ name: 'nameTooLong' });
  });
});

describe('what is sent', () => {
  test('a calendar to read goes with its address and unit', () => {
    expect(toNewConnection({ ...FILLED, name: ' Room 2 ' }, 15)).toEqual({
      partnerId: 15,
      listingId: 7,
      bookableUnitId: 12,
      connectorType: 'ICAL',
      direction: 'IMPORT',
      name: 'Room 2',
      config: { feedUrl: 'https://calendar.example/a.ics' },
    });
  });

  test('a shared calendar needs no connector, address or unit', () => {
    expect(
      toNewConnection({ ...FILLED, purpose: 'EXPORT', unitId: '' }, 15),
    ).toEqual({
      partnerId: 15,
      listingId: 7,
      bookableUnitId: undefined,
      connectorType: 'MANUAL',
      direction: 'EXPORT',
      name: 'Room 2',
      config: undefined,
    });
  });

  test('of a saved connection, only what was changed', () => {
    expect(toConnectionChanges(toFormValues(SAVED), SAVED)).toEqual({
      fields: undefined,
      unitId: undefined,
    });
    expect(
      toConnectionChanges({ ...FILLED, name: 'New', unitId: '13' }, SAVED),
    ).toEqual({
      fields: {
        name: 'New',
        config: { feedUrl: 'https://calendar.example/a.ics' },
      },
      unitId: 13,
    });
  });
});
