/**
 * Partner booking detail. Phase 1.5 (multi-company): a booking opened by
 * a direct link (notification, email) switches the workspace to the
 * booking's own company when the user belongs to it
 * (`useAlignActiveCompany`); `useBookingQuery` shares its cache entry
 * with the content component, so this adds no request.
 *
 * Phase 2.5: a booking of a company the person works for in their other
 * workspace (Partner or Employee) opens there. The Employee Workspace shows
 * no booking of a company the person is not a member of.
 */

import { Navigate, useParams } from 'react-router-dom';
import { PartnerBookingDetailContent } from '../../modules/partner/index.js';
import { useBookingQuery } from '../../modules/bookings/index.js';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import useAlignActiveCompany from '../../hooks/useAlignActiveCompany.js';
import useCompanyWorkspace, {
  COMPANY_WORKSPACES,
} from '../../hooks/useCompanyWorkspace.js';
import { workspaceOfCompany } from '../../utils/companyMemberships.js';
import ForbiddenPage from '../ForbiddenPage.jsx';

export default function PartnerBookingDetailPage() {
  const { locale, id } = useParams();
  const { partnerships } = useAuth();
  const workspace = useCompanyWorkspace();
  const { data: booking } = useBookingQuery(Number(id));
  const { activePartnerId, setActivePartnerId } = usePartnerContext();
  useAlignActiveCompany(
    booking?.partner_id,
    activePartnerId,
    setActivePartnerId,
  );

  if (booking && workspace !== COMPANY_WORKSPACES.MANAGER) {
    const own = workspaceOfCompany(booking.partner_id, partnerships);
    if (own && own !== workspace) {
      return <Navigate to={`/${locale}/${own}/bookings/${id}`} replace />;
    }
    if (!own && workspace === COMPANY_WORKSPACES.EMPLOYEE) {
      return <ForbiddenPage />;
    }
  }
  return <PartnerBookingDetailContent />;
}
