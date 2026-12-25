/**
 * Reuses `PartnerBookingDetailContent` with `basePath="manager"`, which
 * points its breadcrumbs, back-link and "Message customer" conversation at
 * the Manager Workspace. A platform Manager is the D24 Company Manager of
 * each assigned company (Phase 1.4), so the booking actions are offered
 * here exactly as in the Partner Workspace; the API enforces both the
 * company assignment and each action's status rules. Phase 1.5: a booking
 * opened by a direct link makes its own company the active one when it is
 * one of the Manager's assigned companies (`useAlignActiveCompany`).
 */
import { useParams } from 'react-router-dom';
import { PartnerBookingDetailContent } from '../../modules/partner/index.js';
import { useBookingQuery } from '../../modules/bookings/index.js';
import { useManagerContext } from '../../contexts/ManagerContext.jsx';
import useAlignActiveCompany from '../../hooks/useAlignActiveCompany.js';

export default function ManagerBookingDetailPage() {
  const { id } = useParams();
  const { data: booking } = useBookingQuery(Number(id));
  const { activeCompanyId, setActiveCompanyId } = useManagerContext();
  useAlignActiveCompany(
    booking?.partner_id,
    activeCompanyId,
    setActiveCompanyId,
  );
  return <PartnerBookingDetailContent basePath="manager" />;
}
