/**
 * What a listing of each of the nine categories needs before it may be sent
 * for review, filled in over the API the way its owner does.
 */

import request from 'supertest';

export const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
export const YEREVAN_POINT = { latitude: 40.1811, longitude: 44.5136 };
export const LODGING_POLICIES = [
  'cancellation_policy',
  'check_in_time',
  'check_out_time',
];

const POLICY_VALUES = {
  cancellation_policy: 'FLEXIBLE',
  check_in_time: '14:00',
  check_out_time: '11:00',
};

// slug, unit type, required policies (live taxonomy seed).
export const CATEGORIES = [
  ['hotels', 'HOTEL_ROOM', LODGING_POLICIES],
  ['apartments', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['villas', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['guest-houses', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['restaurants', 'RESTAURANT_TABLE', []],
  ['tours', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['car-rentals', 'VEHICLE', ['cancellation_policy']],
  ['attractions', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['entertainment-venues', 'TOUR_DEPARTURE', ['cancellation_policy']],
];

// Each paid unit type's own pricing model (category metadata). A
// restaurant table is free by contract, so it needs none.
const PRICING_MODEL_BY_UNIT_TYPE = {
  HOTEL_ROOM: 'PER_NIGHT',
  PROPERTY_UNIT: 'PER_NIGHT',
  TOUR_DEPARTURE: 'PER_PERSON',
  VEHICLE: 'PER_DAY',
};

/** The response, or an error that says what was asked and answered. */
export function ensure(res, status) {
  if (res.status !== status) {
    throw new Error(
      `${res.req.method} ${res.req.path} → ${res.status}: ${JSON.stringify(res.body.error)}`,
    );
  }
  return res;
}

/**
 * Location, policies, price, a photo and a unit for a draft.
 * @param {object} app
 * @param {{token: string, listingId: number, cityId: number,
 *   unitType: string, policies: string[]}} listing
 * @returns {Promise<{mediaId: number, unitId: number}>}
 */
export async function completeListing(
  app,
  { token, listingId, cityId, unitType, policies },
) {
  const as = (req) => req.set('Authorization', `Bearer ${token}`);
  const modelCode = PRICING_MODEL_BY_UNIT_TYPE[unitType];
  ensure(
    await as(request(app).patch(`/api/v1/listings/${listingId}`)).send({
      location: { cityId, ...YEREVAN_POINT },
      policyValues: policies.map((code) => ({
        code,
        value: POLICY_VALUES[code],
      })),
      ...(modelCode
        ? { pricing: { modelCode, amount: 25000, currencyCode: 'AMD' } }
        : {}),
    }),
    200,
  );
  const media = ensure(
    await as(request(app).post(`/api/v1/listings/${listingId}/media`))
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG),
    201,
  ).body.data;
  const unit = ensure(
    await as(request(app).post('/api/v1/availability/units')).send({
      listingId,
      bookableUnitType: unitType,
      capacity: 2,
    }),
    201,
  ).body.data;
  return { mediaId: media.id, unitId: unit.id };
}
