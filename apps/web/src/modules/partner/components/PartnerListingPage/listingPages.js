/**
 * The pages of one listing: what every listing has, and what only its
 * category uses. A restaurant keeps its offerings in a menu, every other
 * category in a catalog; opening hours are for places guests visit at a
 * time of day.
 */

import {
  LISTING_SECTIONS,
  PRESENTATION_GROUPS,
  resolvePresentationGroup,
} from '../../../listings/index.js';

export const LISTING_PAGES = Object.freeze({
  OVERVIEW: 'overview',
  EDIT: 'edit',
  CALENDAR: 'calendar',
  ANALYTICS: 'analytics',
  ...LISTING_SECTIONS,
});

const PATHS = {
  [LISTING_PAGES.OVERVIEW]: '',
  [LISTING_PAGES.EDIT]: '/edit',
  [LISTING_PAGES.UNITS]: '/rooms',
  [LISTING_PAGES.MENU]: '/menu',
  [LISTING_PAGES.CATALOG]: '/catalog',
  [LISTING_PAGES.OPENING_HOURS]: '/opening-hours',
};
const WITH_OPENING_HOURS = [
  PRESENTATION_GROUPS.DINING,
  PRESENTATION_GROUPS.EXPERIENCE,
];

/** The address of a page inside the Partner Workspace. */
export function listingPagePath(listingId, page) {
  if (page === LISTING_PAGES.CALENDAR) return `calendar?listingId=${listingId}`;
  if (page === LISTING_PAGES.ANALYTICS) {
    return `analytics/listings/${listingId}`;
  }
  return `listings/${listingId}${PATHS[page]}`;
}

/** Where the listing's dishes or services are kept. */
export function offeringsPage(listingType) {
  return resolvePresentationGroup(listingType) === PRESENTATION_GROUPS.DINING
    ? LISTING_PAGES.MENU
    : LISTING_PAGES.CATALOG;
}

/** The pages a listing of this type has, in the order they are shown. */
export function listingPages(listingType) {
  return [
    LISTING_PAGES.OVERVIEW,
    LISTING_PAGES.EDIT,
    LISTING_PAGES.UNITS,
    offeringsPage(listingType),
    WITH_OPENING_HOURS.includes(resolvePresentationGroup(listingType)) &&
      LISTING_PAGES.OPENING_HOURS,
    LISTING_PAGES.CALENDAR,
    LISTING_PAGES.ANALYTICS,
  ].filter(Boolean);
}
