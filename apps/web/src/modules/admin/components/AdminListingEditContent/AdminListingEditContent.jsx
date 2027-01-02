/**
 * AdminListingEditContent — `/:locale/admin/listings/:id/edit`: an admin
 * corrects a listing's information through the very same Listing Wizard a
 * partner uses (`PartnerListingWizard`), so every field, validation rule
 * and per-language editor is identical and no listing ever needs a
 * database edit (docs/LISTING_DETAIL_FIELD_GAP.md §7).
 *
 * The API decides who may write (`listing.update`) and when (a listing
 * under review or published is locked for everyone); this page only opens
 * the Wizard for a role holding that permission, on an editable listing,
 * and sends anything else back to the admin detail page, which explains
 * the lock. The Wizard keeps its position in the URL (`?listingId=&step=`),
 * so the edit link only needs this route; the listing id is filled in
 * here.
 *
 * Leaving the editor refreshes the admin's own view of the listing (the
 * Wizard's saves refresh the listing itself, not the admin queries).
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import PageLoader from '../../../../components/PageLoader/PageLoader.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  PartnerListingWizard,
  getLocalizedTranslation,
  isListingEditable,
} from '../../../listings/index.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminPage from '../shared/AdminPage.jsx';

const FIRST_EDIT_STEP_ID = 'basicInfo';

export default function AdminListingEditContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const listingQuery = useAdminListingDetailQuery(id);
  const listing = listingQuery.data;

  const isEditing = Boolean(listing) && isListingEditable(listing.status);
  useEffect(() => {
    if (!isEditing) return undefined;
    return () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'listings'] });
    };
  }, [isEditing, queryClient]);

  const trail = [
    { label: t('admin.listingModeration.heading'), path: 'listings' },
  ];
  const detailPath = `/${locale}/admin/listings/${id}`;

  // Only a role that may update listings edits them (the API refuses the
  // rest); anyone else in the admin area is sent back to the detail page.
  if (!permissions.includes('listing.update')) {
    return <Navigate replace to={detailPath} />;
  }

  if (searchParams.get('listingId') !== id) {
    return (
      <Navigate
        replace
        to={{ search: `?listingId=${id}&step=${FIRST_EDIT_STEP_ID}` }}
      />
    );
  }

  if (listingQuery.isError) {
    return (
      <AdminPage title={t('admin.listingDetail.edit.action')} trail={trail}>
        <AdminDetailState
          query={listingQuery}
          errorTitle={t('admin.listingModeration.error.title')}
        />
      </AdminPage>
    );
  }

  if (listingQuery.isPending) return <PageLoader />;

  if (!isEditing) {
    return <Navigate replace to={detailPath} />;
  }

  const title =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;

  return (
    <AdminPage
      title={t('admin.listingDetail.edit.heading', { title })}
      trail={[...trail, { label: title, path: `listings/${id}` }]}
    >
      {/* The partner choice is only asked when creating a listing; an
          existing listing already belongs to its partner. */}
      <PartnerListingWizard partnerships={[]} exitPath={detailPath} />
    </AdminPage>
  );
}
