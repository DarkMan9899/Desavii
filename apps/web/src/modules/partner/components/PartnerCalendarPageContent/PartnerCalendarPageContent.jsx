/**
 * PartnerCalendarPageContent — `/:locale/partner/calendar`. The days of one
 * unit: what is free, what is taken and by whom, what each day costs, and
 * everything the person's role lets them change about it.
 *
 * Nothing here decides availability or prices. The calendar shows what
 * `GET /availability` answers and sends what the partner asks for; the
 * server refuses whatever would oversell a unit.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  PARTNER_CAPABILITIES,
  useBookableUnitsQuery,
  usePartnerCapability,
} from '../../../availability/index.js';
import { useCompanyListingsQuery } from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import {
  LISTING_PAGES,
  listingPagePath,
} from '../PartnerListingPage/listingPages.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import CalendarToolbar from './CalendarToolbar.jsx';
import useCalendarView from './useCalendarView.js';
import UnitCalendar from './UnitCalendar.jsx';

const PREFIX = 'partner.calendar';
const SKELETON_HEIGHT = 320;
const ARCHIVED = 'ARCHIVED';

/** Waits for a request: its failure is never mistaken for an empty list. */
function Loaded({ query, children }) {
  const { t } = useTranslation();
  if (query.isPending) {
    return <Skeleton variant="rect" height={SKELETON_HEIGHT} />;
  }
  if (query.isError) {
    return (
      <ErrorState
        title={t('workspace.common.loadError')}
        retryLabel={t('workspace.common.retry')}
        onRetry={query.refetch}
      />
    );
  }
  return children(query.data);
}

Loaded.propTypes = {
  query: PropTypes.shape({
    // eslint-disable-next-line react/forbid-prop-types -- whatever the query loads
    data: PropTypes.any,
    isPending: PropTypes.bool.isRequired,
    isError: PropTypes.bool.isRequired,
    refetch: PropTypes.func,
  }).isRequired,
  children: PropTypes.func.isRequired,
};

/**
 * The one in the address; without one, the first that is still in use. A
 * link to another company's listing finds nothing: another listing in its
 * place would pass for the one that was asked for.
 */
function findListing(listings, listingId) {
  return listingId
    ? listings.find(({ id }) => id === listingId)
    : (listings.find(({ status }) => status !== ARCHIVED) ?? listings[0]);
}

function OtherListing({ listings, calendar }) {
  const { t } = useTranslation();
  const { activePartner } = usePartnerContext();
  return (
    <>
      <CalendarToolbar
        listings={listings}
        onListingChange={calendar.showListing}
        onUnitChange={calendar.showUnit}
      />
      <EmptyState
        title={t(`${PREFIX}.otherListing.title`, {
          company: activePartner?.display_name,
        })}
        description={t(`${PREFIX}.otherListing.description`)}
      />
    </>
  );
}

function ListingCalendar({ listings, listing, calendar }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const canManageListings = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  );
  const unitsQuery = useBookableUnitsQuery(listing.id);
  const units = unitsQuery.data ?? [];
  const unit = units.find(({ id }) => id === calendar.unitId) ?? units[0];

  return (
    <>
      <CalendarToolbar
        listings={listings}
        listingId={listing.id}
        onListingChange={calendar.showListing}
        units={units}
        unitId={unit?.id}
        onUnitChange={calendar.showUnit}
      />
      <Loaded query={unitsQuery}>
        {() =>
          unit ? (
            <UnitCalendar
              // Chosen dates belong to one listing and one view.
              key={`${listing.id}-${calendar.view}`}
              listingId={listing.id}
              units={units}
              unit={unit}
              calendar={calendar}
            />
          ) : (
            <EmptyState
              title={t(`${PREFIX}.noUnits.title`)}
              description={
                canManageListings
                  ? t(`${PREFIX}.noUnits.description`)
                  : undefined
              }
              actionLabel={t(`${PREFIX}.noUnits.action`)}
              onAction={
                canManageListings
                  ? () =>
                      navigate(
                        partnerHref(
                          listingPagePath(listing.id, LISTING_PAGES.UNITS),
                        ),
                      )
                  : undefined
              }
            />
          )
        }
      </Loaded>
    </>
  );
}

const listingShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  status: PropTypes.string,
});

const calendarShape = PropTypes.shape({
  view: PropTypes.string.isRequired,
  unitId: PropTypes.number,
  showListing: PropTypes.func.isRequired,
  showUnit: PropTypes.func.isRequired,
});

ListingCalendar.propTypes = {
  listings: PropTypes.arrayOf(listingShape).isRequired,
  listing: listingShape.isRequired,
  calendar: calendarShape.isRequired,
};

OtherListing.propTypes = {
  listings: PropTypes.arrayOf(listingShape).isRequired,
  calendar: calendarShape.isRequired,
};

export default function PartnerCalendarPageContent() {
  const { t } = useTranslation();
  const { activePartnerId } = usePartnerContext();
  const canSetPrices = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_PRICING,
  );
  const calendar = useCalendarView();
  const listingsQuery = useCompanyListingsQuery(activePartnerId);

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(
        canSetPrices
          ? `${PREFIX}.description`
          : `${PREFIX}.descriptionWithoutPrices`,
      )}
    >
      <Loaded query={listingsQuery}>
        {(listings) => {
          if (listings.length === 0) {
            return (
              <EmptyState
                title={t(`${PREFIX}.noListings.title`)}
                headingLevel={2}
                description={t(`${PREFIX}.noListings.description`)}
              />
            );
          }
          const listing = findListing(listings, calendar.listingId);
          return listing ? (
            <ListingCalendar
              listings={listings}
              listing={listing}
              calendar={calendar}
            />
          ) : (
            <OtherListing listings={listings} calendar={calendar} />
          );
        }}
      </Loaded>
    </PartnerPage>
  );
}
