/**
 * MovedAddress — stands before a workspace some people have left for one of
 * their own: moderators left `/admin` (Phase 2.4), a company's employees
 * left `/partner` (Phase 2.5). An address they kept opens the same page
 * where it is now (`resolveMovedAddress`). Everybody else, and every address
 * without a counterpart, goes on to the workspace's own guard.
 *
 * Composed inside `RequireAuth`: only a signed-in person has roles.
 */

import PropTypes from 'prop-types';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { resolveMovedAddress } from '../utils/authDestinations.js';

export default function MovedAddress({ children }) {
  const { roles, partnerships } = useAuth();
  const { pathname, search, hash } = useLocation();
  const path = `${pathname}${search}${hash}`;
  const address = resolveMovedAddress(path, { roles, partnerships });

  return address === path ? children : <Navigate to={address} replace />;
}

MovedAddress.propTypes = {
  children: PropTypes.node.isRequired,
};
