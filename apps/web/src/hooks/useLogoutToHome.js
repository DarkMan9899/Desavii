/**
 * Signs the person out and leaves for the public homepage.
 *
 * The page change happens in the same transition that ends the session
 * (`AuthProvider`'s `logout`). Navigating first and letting the session
 * clear later raced `RequireAuth`'s own redirect to the login page, which
 * won and left the person there with a stale `?redirect=`.
 */

import { useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

export default function useLogoutToHome() {
  const { locale } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  return useCallback(
    () => logout({ navigateAway: () => navigate(`/${locale}`) }),
    [logout, navigate, locale],
  );
}
