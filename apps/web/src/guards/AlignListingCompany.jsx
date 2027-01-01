/**
 * AlignListingCompany (Phase 1.6, TD-071) — wraps the Partner Workspace's
 * listing-scoped routes (`partner/listings/:id/*` and
 * `partner/analytics/listings/:listingId`; `idParam` names the route
 * parameter that holds the listing id), outside their
 * `RequirePartnerCapability`, so a direct link, bookmark or refresh opens a
 * listing of another of the user's companies in THAT company's context
 * instead of checking the capability against whichever company happened to
 * be active (which showed Access Restricted for a listing the user may
 * manage).
 *
 * The company is never taken from the URL or any other client value: it is
 * the listing's `partner_id`, which `GET /listings/:id` only returns in its
 * management shape — i.e. after the API itself has confirmed this
 * principal may manage that listing (`ListingService#canManageListing`).
 * Even then the active company only changes when that company is one of
 * the user's own memberships (`partnerships`, and `selectCompany` refuses
 * anything else).
 *
 * A listing that loads but belongs to none of the user's companies — the API
 * answered with the public shape (no `partner_id`: it did not confirm
 * management) or names a company the user does not belong to — is refused
 * here with the forbidden page, so the Partner Workspace never presents
 * another company's listing under the active company. A lower role in the
 * listing's own company is still refused by the capability guard (and the
 * API); the company role is never raised — only the context is aligned. A
 * request that failed falls through to the page's own error state, and the
 * page stays: it reads the listing again as it appears, and taking it away
 * while that runs would only make it appear, and read, once more.
 *
 * On the listing pages `useListingQuery` shares its cache entry with the
 * page content, so this adds no request; the analytics drill-down adds one
 * listing read.
 */

import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import PageLoader from '../components/PageLoader/PageLoader.jsx';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import useAlignActiveCompany from '../hooks/useAlignActiveCompany.js';
import { useListingQuery } from '../modules/listings/index.js';

export default function AlignListingCompany({ children, idParam = 'id' }) {
  const params = useParams();
  const {
    data: listing,
    isLoading,
    isFetched,
  } = useListingQuery(Number(params[idParam]));
  const { partnerships, activePartnerId, setActivePartnerId } =
    usePartnerContext();

  const listingCompanyId = listing?.partner_id ?? null;
  const targetCompanyId = partnerships.some(
    (partnership) => partnership.partner_id === listingCompanyId,
  )
    ? listingCompanyId
    : null;

  useAlignActiveCompany(targetCompanyId, activePartnerId, setActivePartnerId);

  if (
    (isLoading && !isFetched) ||
    (targetCompanyId !== null && targetCompanyId !== activePartnerId)
  ) {
    return <PageLoader />;
  }

  if (listing && targetCompanyId === null) {
    return <ForbiddenPage />;
  }

  return children;
}

AlignListingCompany.propTypes = {
  children: PropTypes.node.isRequired,
  idParam: PropTypes.string,
};
