/**
 * AdminPartnerDetailContent — `/:locale/admin/partners/:id`. One company:
 * the decision on its application, whether it is visible to guests, its
 * details, listings and latest bookings. Bookings are requested and shown
 * only for a role that may see them.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useAdminPartnerDetailQuery } from '../../queries/useAdminPartnerDetailQuery.js';
import { useAdminPartnerBookingsQuery } from '../../queries/useAdminPartnerBookingsQuery.js';
import { canOpenRecord } from '../../utils/adminRecords.js';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import RecentBookingsPanel from '../shared/RecentBookingsPanel.jsx';
import CompanyDetailsPanel from './CompanyDetailsPanel.jsx';
import CompanyVisibilityPanel from './CompanyVisibilityPanel.jsx';
import PartnerReviewPanel from './PartnerReviewPanel.jsx';

export default function AdminPartnerDetailContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const { permissions } = useAuth();
  const canSeeBookings = canOpenRecord('booking', permissions);
  const canSeeListings = canOpenRecord('listing', permissions);

  const partnerQuery = useAdminPartnerDetailQuery(id);
  const bookingsQuery = useAdminPartnerBookingsQuery(id, {
    enabled: canSeeBookings,
  });

  const partner = partnerQuery.data;
  const trail = [{ label: t('admin.partners.heading'), path: 'partners' }];

  if (!partner) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={partnerQuery}
        errorTitle={t('admin.partnerDetail.error.title')}
      />
    );
  }

  const listingsHref = `/${locale}/admin/listings?${new URLSearchParams({
    status: '',
    keyword: partner.display_name,
  })}`;

  return (
    <AdminPage title={partner.display_name} trail={trail}>
      <DetailColumns
        aside={
          <>
            <PartnerReviewPanel partner={partner} />
            <CompanyVisibilityPanel partner={partner} />
          </>
        }
      >
        <CompanyDetailsPanel
          partner={partner}
          actions={
            canSeeListings &&
            partner.total_listing_count > 0 && (
              <AdminLink href={listingsHref}>
                {t('admin.partnerDetail.viewListings')}
              </AdminLink>
            )
          }
        />
        {canSeeBookings && (
          <RecentBookingsPanel
            title={t('admin.partnerDetail.bookings.heading')}
            emptyText={t('admin.partnerDetail.bookings.empty')}
            query={bookingsQuery}
          />
        )}
      </DetailColumns>
    </AdminPage>
  );
}
