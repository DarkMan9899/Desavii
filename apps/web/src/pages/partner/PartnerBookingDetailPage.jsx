/**
 * Partner booking detail. Phase 1.5 (multi-company): a booking opened by
 * a direct link (notification, email) switches the workspace to the
 * booking's own company when the user belongs to it
 * (`useAlignActiveCompany`); `useBookingQuery` shares its cache entry
 * with the content component, so this adds no request.
 */

import { useParams } from 'react-router-dom';
import { PartnerBookingDetailContent } from '../../modules/partner/index.js';
import { useBookingQuery } from '../../modules/bookings/index.js';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';
import useAlignActiveCompany from '../../hooks/useAlignActiveCompany.js';

export default function PartnerBookingDetailPage() {
  const { id } = useParams();
  const { data: booking } = useBookingQuery(Number(id));
  const { activePartnerId, setActivePartnerId } = usePartnerContext();
  useAlignActiveCompany(
    booking?.partner_id,
    activePartnerId,
    setActivePartnerId,
  );
  return <PartnerBookingDetailContent />;
}
