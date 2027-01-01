/**
 * EmployeeListingContent — `/:locale/employee/listings/:id`. One listing of
 * the company, to answer a guest's question from: what guests see, its
 * rooms, tables, menu or services, its hours and its bookings. Nothing here
 * changes it: that is done by the company's Owner and Managers.
 *
 * A direct link to a listing of another of the person's companies opens in
 * that company; one of none of them is not found.
 */

import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import { Card } from '@desavii/ui/components/primitives';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useAlignActiveCompany from '../../../../hooks/useAlignActiveCompany.js';
import { ListingContentPanels } from '../../../admin/index.js';
import {
  getLocalizedTranslation,
  useListingQuery,
} from '../../../listings/index.js';
import { CategoryPanels } from '../../../moderator/index.js';
import {
  ListingBookingsPanel,
  PartnerPage,
  usePartnerHref,
} from '../../../partner/index.js';
import useCompanyOfListing from '../../hooks/useCompanyOfListing.js';
import ListingStatePanel from './ListingStatePanel.jsx';

const PREFIX = 'employee.listing';
const HEADING_LEVEL = 2;

export default function EmployeeListingContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const listingId = Number(id);
  const { activePartnerId, setActivePartnerId } = usePartnerContext();
  const owner = useCompanyOfListing(listingId);
  const isHere = owner.companyId === activePartnerId;
  const query = useListingQuery(isHere ? listingId : undefined);
  const { data: listing } = query;
  const trail = [{ label: t('employee.nav.listings'), path: 'listings' }];
  useAlignActiveCompany(owner.companyId, activePartnerId, setActivePartnerId);

  // Shown while the listing loads too, as its title is: so nothing moves
  // when it arrives.
  const actions = (
    <ActionButtons
      size="md"
      actions={[
        {
          id: 'calendar',
          label: t('employee.nav.calendar'),
          run: () => navigate(partnerHref('calendar', { listingId })),
        },
      ]}
    />
  );

  if (!listing) {
    const isForeign =
      owner.companyId === null && !owner.isPending && !owner.isError;
    const isLoading = !isForeign && !owner.isError && !query.isError;
    return (
      <PartnerPage
        title={owner.title ?? t(`${PREFIX}.title`)}
        trail={trail}
        actions={isLoading && actions}
      >
        {isForeign ? (
          <Card padding="lg">
            <EmptyState
              title={t('workspace.common.notFound.title')}
              description={t('workspace.common.notFound.description')}
              headingLevel={HEADING_LEVEL}
            />
          </Card>
        ) : (
          <DetailState
            query={owner.isError ? owner : query}
            errorTitle={t(`${PREFIX}.error`)}
          />
        )}
      </PartnerPage>
    );
  }

  const title =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;

  return (
    <PartnerPage title={title} trail={trail} actions={actions}>
      <DetailColumns
        aside={
          <>
            <ListingStatePanel listing={listing} />
            <ListingBookingsPanel listingId={listingId} />
          </>
        }
      >
        <ListingContentPanels listing={listing} title={title}>
          <CategoryPanels
            listing={listing}
            missingText={t(`${PREFIX}.partMissing`)}
          />
        </ListingContentPanels>
      </DetailColumns>
    </PartnerPage>
  );
}
