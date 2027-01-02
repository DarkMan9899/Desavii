/**
 * AdminListingDetailContent — `/:locale/admin/listings/:id`. Everything an
 * administrator checks before deciding on a listing: its content
 * (`ListingContentPanels`), the company behind it, and the history of
 * earlier decisions.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  getLocalizedTranslation,
  isListingEditable,
  useListingCategoriesQuery,
} from '../../../listings/index.js';
import useListingModeration from '../../hooks/useListingModeration.jsx';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import { useAdminPartnerDetailQuery } from '../../queries/useAdminPartnerDetailQuery.js';
import { canOpenRecord, recordHref } from '../../utils/adminRecords.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminRecordFallback from '../shared/AdminRecordFallback.jsx';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import ListingContentPanels from './ListingContentPanels.jsx';
import ListingLifecyclePanel from './ListingLifecyclePanel.jsx';
import ListingStatePanel from './ListingStatePanel.jsx';
import ModerationHistoryPanel from './ModerationHistoryPanel.jsx';

export default function AdminListingDetailContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const { permissions } = useAuth();
  const { getActions, dialog } = useListingModeration();

  const listingQuery = useAdminListingDetailQuery(id);
  const listing = listingQuery.data;
  const canOpenPartner = canOpenRecord('partner', permissions);
  const partnerQuery = useAdminPartnerDetailQuery(listing?.partner_id, {
    enabled: canOpenPartner,
  });
  const categoriesQuery = useListingCategoriesQuery(locale);
  const trail = [
    { label: t('admin.listingModeration.heading'), path: 'listings' },
  ];

  if (!listing) {
    return (
      <AdminRecordFallback
        trail={trail}
        query={listingQuery}
        errorTitle={t('admin.listingModeration.error.title')}
      />
    );
  }

  const canModerate = permissions.includes('listing.moderate');
  const canSeeHistory = canModerate || permissions.includes('audit.view');
  // A correction goes through the partner's own editor, whenever the API
  // would accept it.
  const canEdit = permissions.includes('listing.update');
  const isEditable = isListingEditable(listing.status);

  const title =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;
  const category = categoriesQuery.data?.find(
    (row) => row.id === listing.category_ids?.[0],
  );

  return (
    <AdminPage
      title={title}
      trail={trail}
      actions={
        <ActionButtons
          actions={getActions({
            id: listing.id,
            status: listing.status,
            updated_at: listing.updated_at,
            title,
          })}
          size="md"
        />
      }
    >
      <DetailColumns
        aside={
          <>
            <ListingStatePanel
              listing={listing}
              categoryName={category?.name}
              editLockNote={
                canEdit && !isEditable
                  ? t(`admin.listingDetail.edit.locked.${listing.status}`)
                  : undefined
              }
            />
            {canOpenPartner && (
              <AdminPanel
                title={t('admin.listingDetail.partner.heading')}
                isLoading={partnerQuery.isPending}
                isError={partnerQuery.isError}
                onRetry={partnerQuery.refetch}
              >
                {partnerQuery.data && (
                  <DetailList
                    items={[
                      {
                        label: t('admin.partners.table.name'),
                        value: (
                          <RecordLink kind="partner" id={partnerQuery.data.id}>
                            {partnerQuery.data.display_name}
                          </RecordLink>
                        ),
                      },
                      {
                        label: t('admin.partners.table.email'),
                        value: partnerQuery.data.email,
                      },
                    ]}
                  />
                )}
              </AdminPanel>
            )}
            {listing.publication_period_days > 0 && (
              <ListingLifecyclePanel listing={listing} />
            )}
            {canSeeHistory && (
              <ModerationHistoryPanel
                listingId={listing.id}
                canModerate={canModerate}
              />
            )}
          </>
        }
      >
        <ListingContentPanels
          listing={listing}
          title={title}
          textActions={
            canEdit &&
            isEditable && (
              <AdminLink
                href={`${recordHref(locale, 'listing', listing.id)}/edit`}
              >
                {t('admin.listingDetail.edit.action')}
              </AdminLink>
            )
          }
          priceActions={
            <>
              {permissions.includes('inventory.view_all') && (
                <AdminLink
                  href={`/${locale}/admin/inventory?listingId=${listing.id}`}
                >
                  {t('admin.listingDetail.viewInventoryAction')}
                </AdminLink>
              )}
              {permissions.includes('promotion.mark_paid') && (
                <AdminLink
                  href={`/${locale}/admin/promotions?listingId=${listing.id}`}
                >
                  {t('admin.listingDetail.managePromotionAction')}
                </AdminLink>
              )}
            </>
          }
        />
      </DetailColumns>
      {dialog}
    </AdminPage>
  );
}
