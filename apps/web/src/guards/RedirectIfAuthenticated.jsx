/**
 * RedirectIfAuthenticated — the anonymous-only counterpart of
 * `RequireAuth`, for the screens that create or open a session (login,
 * customer registration, partner registration). A visitor sees them; a
 * signed-in user is sent where those screens would have sent them after
 * success, instead of being offered a second account:
 *
 *  - `destination="login"` (login): the page that sent them here when it
 *    is safe and they may open it, otherwise the public homepage
 *    (`resolvePostLoginPath`, D07). This is also the ONE navigation after a
 *    successful login: `LoginForm` only signs in, and the session it
 *    hydrates re-renders this guard, so the user is moved exactly once,
 *    with the freshly loaded roles and partner memberships.
 *  - `destination="home"` (customer registration): the page that sent them
 *    here when it is safe and they may open it, else the role-aware home
 *    (`resolvePostAuthPath`).
 *  - `destination="partnerStart"` (partner registration): the Partner
 *    "Start" target for this user — their partner workspace, or the
 *    partner application with the account they already have
 *    (`resolvePartnerStartPath`).
 *
 *  - `destination="confirmed"` (the link in the registration email): where
 *    the registration started from (`utils/registrationReturn.js`), under
 *    the same rule as `home`. Like login, this is the one navigation after
 *    the account is confirmed (Phase 1.8 closure).
 *
 * Renders `PageLoader` while the session is still restoring, like
 * `RequireAuth`, so a signed-in user reloading a deep link never sees the
 * form flash first.
 */

import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import { useAuth } from '../contexts/AuthContext.jsx';
import PageLoader from '../components/PageLoader/PageLoader.jsx';
import {
  resolvePartnerStartPath,
  resolvePostAuthPath,
  resolvePostLoginPath,
} from '../utils/authDestinations.js';
import { getRegistrationReturn } from '../utils/registrationReturn.js';

const DESTINATIONS = ['home', 'login', 'partnerStart', 'confirmed'];

const RESOLVERS = {
  home: resolvePostAuthPath,
  login: resolvePostLoginPath,
  confirmed: resolvePostAuthPath,
};

export default function RedirectIfAuthenticated({
  destination = 'home',
  children,
}) {
  const { isAuthenticated, isBootstrapping, roles, partnerships } = useAuth();
  const { locale } = useParams();
  const [searchParams] = useSearchParams();

  if (isBootstrapping) {
    return <PageLoader />;
  }

  if (isAuthenticated) {
    const to =
      destination === 'partnerStart'
        ? resolvePartnerStartPath({ isAuthenticated, partnerships, locale })
        : RESOLVERS[destination]({
            redirect:
              destination === 'confirmed'
                ? getRegistrationReturn()
                : searchParams.get('redirect'),
            roles,
            partnerships,
            locale,
          });
    return <Navigate to={to} replace />;
  }

  return children;
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
RedirectIfAuthenticated.propTypes = {
  destination: PropTypes.oneOf(DESTINATIONS),
  children: PropTypes.node.isRequired,
};
/* eslint-enable react/require-default-props */
