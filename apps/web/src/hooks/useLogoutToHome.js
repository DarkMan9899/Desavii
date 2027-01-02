/**
 * Signs the person out and leaves for the public homepage.
 *
 * The page change happens in the same transition that ends the session
 * (`AuthProvider`'s `logout`). Navigating first and letting the session
 * clear later raced `RequireAuth`'s own redirect to the login page, which
 * won and left the person there with a stale `?redirect=`. Something unsaved
 * on the page is asked about before the session ends, not after.
 */

import { useCallback, useContext } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import LeaveGuardContext from '../contexts/LeaveGuardContext.jsx';

export default function useLogoutToHome() {
  const { locale } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { askToLeave } = useContext(LeaveGuardContext);
  return useCallback(async () => {
    if (!(await askToLeave())) return;
    await logout({ navigateAway: () => navigate(`/${locale}`) });
  }, [askToLeave, logout, navigate, locale]);
}
