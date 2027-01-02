import { describe, expect, test, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AlignListingCompany from './AlignListingCompany.jsx';
import RequirePartnerCapability from './RequirePartnerCapability.jsx';
import PartnerProvider from '../providers/PartnerProvider.jsx';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useListingQuery } from '../modules/listings/index.js';
import { PARTNER_CAPABILITIES } from '../modules/availability/utils/partnerCapabilities.js';
import { setActiveCompanyPreference } from '../utils/activeCompanyPreference.js';

// Hoisted with the mocks below (vi.mock factories run before imports).
const { FORBIDDEN_TEXT, LOADING_TEXT } = vi.hoisted(() => ({
  FORBIDDEN_TEXT: 'forbidden',
  LOADING_TEXT: 'loading',
}));

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../modules/listings/index.js', () => ({ useListingQuery: vi.fn() }));
vi.mock('../pages/ForbiddenPage.jsx', () => ({
  default: () => <p>{FORBIDDEN_TEXT}</p>,
}));
vi.mock('../components/PageLoader/PageLoader.jsx', () => ({
  default: () => <p>{LOADING_TEXT}</p>,
}));

const USER_ID = 7;
const COMPANY_A = 1;
const COMPANY_B = 2;
const FOREIGN_COMPANY = 3;

function ActiveCompany() {
  const { activePartnerId } = usePartnerContext();
  const text = `listing page, active company ${activePartnerId}`;
  return <p>{text}</p>;
}

const ROOMS_ROUTE = {
  url: '/en/partner/listings/114/rooms',
  path: '/:locale/partner/listings/:id/rooms',
  idParam: 'id',
  capability: PARTNER_CAPABILITIES.MANAGE_LISTINGS,
};

const ANALYTICS_LISTING_ROUTE = {
  url: '/en/partner/analytics/listings/205',
  path: '/:locale/partner/analytics/listings/:listingId',
  idParam: 'listingId',
  capability: PARTNER_CAPABILITIES.VIEW_ANALYTICS,
};

function renderListing({
  partnerships,
  activeCompanyId,
  listing,
  isLoading = false,
  route = ROOMS_ROUTE,
}) {
  useAuth.mockReturnValue({ user: { id: USER_ID }, partnerships });
  useListingQuery.mockReturnValue({ data: listing, isLoading });
  setActiveCompanyPreference('partner', USER_ID, activeCompanyId);
  return render(
    <MemoryRouter initialEntries={[route.url]}>
      <PartnerProvider>
        <Routes>
          <Route
            path={route.path}
            element={
              <AlignListingCompany idParam={route.idParam}>
                <RequirePartnerCapability capability={route.capability}>
                  <ActiveCompany />
                </RequirePartnerCapability>
              </AlignListingCompany>
            }
          />
        </Routes>
      </PartnerProvider>
    </MemoryRouter>,
  );
}

// Two companies in one workspace. What the person is an Employee of is in
// the Employee Workspace since Phase 2.5 (`companyMemberships.js`).
const MANAGER_OF_BOTH = [
  { partner_id: COMPANY_A, role: 'MANAGER' },
  { partner_id: COMPANY_B, role: 'MANAGER' },
];

describe('AlignListingCompany (Phase 1.6, TD-071)', () => {
  beforeEach(() => window.localStorage.clear());

  test('opens a listing of another company the user manages in that company', async () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_B,
      listing: { id: 114, partner_id: COMPANY_A },
    });

    expect(
      await screen.findByText(`listing page, active company ${COMPANY_A}`),
    ).toBeInTheDocument();
    expect(useListingQuery).toHaveBeenCalledWith(114);
  });

  test('the analytics listing drill-down (:listingId) aligns to the listing company too', async () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_B,
      listing: { id: 205, partner_id: COMPANY_A },
      route: ANALYTICS_LISTING_ROUTE,
    });

    expect(
      await screen.findByText(`listing page, active company ${COMPANY_A}`),
    ).toBeInTheDocument();
    expect(useListingQuery).toHaveBeenCalledWith(205);
  });

  test('a listing of the active company opens without any switch', () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_A,
      listing: { id: 114, partner_id: COMPANY_A },
    });

    expect(
      screen.getByText(`listing page, active company ${COMPANY_A}`),
    ).toBeInTheDocument();
  });

  test('shows a loader, never Access Restricted, while the listing is loading', () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_B,
      listing: undefined,
      isLoading: true,
    });

    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(screen.queryByText('forbidden')).not.toBeInTheDocument();
  });

  test('a public-shape listing (no partner_id — the API did not confirm management) switches nothing', () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_B,
      listing: { id: 1, company: { slug: 'ararat' } },
    });

    expect(screen.getByText('forbidden')).toBeInTheDocument();
  });

  test('a listing of a company the user does not belong to never becomes the active company', () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_B,
      listing: { id: 81, partner_id: FOREIGN_COMPANY },
    });

    expect(screen.getByText('forbidden')).toBeInTheDocument();
    expect(
      window.localStorage.getItem(
        `desavii:activeCompany:v1:partner:${USER_ID}`,
      ),
    ).toBe(String(COMPANY_B));
  });

  test('aligning never raises the role: an Employee of the listing company is still refused', async () => {
    renderListing({
      partnerships: [
        { partner_id: COMPANY_A, role: 'OWNER' },
        { partner_id: COMPANY_B, role: 'BOOKING_MANAGER' },
      ],
      activeCompanyId: COMPANY_A,
      listing: { id: 1, partner_id: COMPANY_B },
    });

    expect(await screen.findByText('forbidden')).toBeInTheDocument();
  });

  test.each([
    [
      'the public shape (the API did not confirm management)',
      { id: 81, company: { slug: 'other' } },
    ],
    [
      'a company the user does not belong to',
      { id: 81, partner_id: FOREIGN_COMPANY },
    ],
  ])(
    'refuses a listing outside the user companies even when the active role would allow listings: %s',
    (_case, listing) => {
      renderListing({
        partnerships: MANAGER_OF_BOTH,
        activeCompanyId: COMPANY_A,
        listing,
      });

      expect(screen.getByText('forbidden')).toBeInTheDocument();
      expect(screen.queryByText(/listing page/)).not.toBeInTheDocument();
    },
  );

  test('a request that failed (e.g. 404) falls through to the existing checks', () => {
    renderListing({
      partnerships: MANAGER_OF_BOTH,
      activeCompanyId: COMPANY_A,
      listing: undefined,
    });

    expect(
      screen.getByText(`listing page, active company ${COMPANY_A}`),
    ).toBeInTheDocument();
  });
});
