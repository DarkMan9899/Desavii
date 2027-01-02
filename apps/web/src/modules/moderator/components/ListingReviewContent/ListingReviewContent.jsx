/**
 * ListingReviewContent — `/:locale/moderator/listings/:id`. The whole
 * listing as it was submitted, with the decision beside it: where it
 * stands, what can be decided now, the company, and every earlier decision.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import {
  ListingContentPanels,
  ListingStatePanel,
  ModerationHistoryPanel,
  RecordLink,
  StaffPage,
  StaffRecordFallback,
  useAdminListingDetailQuery,
  useAdminListingsQuery,
  useAdminPartnerDetailQuery,
  useListingModeration,
} from '../../../admin/index.js';
import {
  getLocalizedTranslation,
  useListingCategoriesQuery,
} from '../../../listings/index.js';
import { LISTING_QUEUE, QUEUE_PREVIEW_SIZE } from '../../constants/queues.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import DecisionLayout from '../shared/DecisionLayout.jsx';
import NextWaiting from '../shared/NextWaiting.jsx';
import CategoryPanels from './CategoryPanels.jsx';

export default function ListingReviewContent() {
  const { t } = useTranslation();
  const { locale, id } = useParams();
  const href = useModeratorHref();
  const { getActions, dialog } = useListingModeration();
  const listingQuery = useAdminListingDetailQuery(id);
  const listing = listingQuery.data;
  const companyQuery = useAdminPartnerDetailQuery(listing?.partner_id);
  const queueQuery = useAdminListingsQuery({
    ...LISTING_QUEUE,
    limit: QUEUE_PREVIEW_SIZE,
  });
  const { data: categories } = useListingCategoriesQuery(locale);
  const trail = [{ label: t('moderator.nav.listings'), path: 'listings' }];

  if (!listing) {
    return (
      <StaffRecordFallback
        trail={trail}
        query={listingQuery}
        errorTitle={t('moderator.listing.error')}
      />
    );
  }

  const title =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;
  const category = categories?.find(
    (row) => row.id === listing.category_ids?.[0],
  );
  const company = companyQuery.data;
  const actions = getActions({
    id: listing.id,
    status: listing.status,
    updated_at: listing.updated_at,
    title,
  });

  return (
    <StaffPage title={title} trail={trail}>
      <DecisionLayout
        decision={
          <>
            <ListingStatePanel
              listing={listing}
              categoryName={category?.name}
              actions={
                actions.length > 0 && (
                  <ActionButtons actions={actions} size="md" align="start" />
                )
              }
            />
            <NextWaiting
              query={queueQuery}
              currentId={listing.id}
              hrefOf={(next) => href(`listings/${next.id}`)}
              nameOf={(next) =>
                next.title || t('admin.listingModeration.untitled')
              }
            />
            <Panel
              title={t('admin.listingDetail.partner.heading')}
              isLoading={companyQuery.isPending}
              isError={companyQuery.isError}
              onRetry={companyQuery.refetch}
            >
              {company && (
                <DetailList
                  items={[
                    {
                      label: t('admin.partners.table.name'),
                      value: (
                        <RecordLink kind="partner" id={company.id}>
                          {company.display_name}
                        </RecordLink>
                      ),
                    },
                    {
                      label: t('admin.partners.table.verification'),
                      value: (
                        <StatusBadge
                          kind="partnerVerification"
                          status={company.verification_status}
                        />
                      ),
                    },
                  ]}
                />
              )}
            </Panel>
            <ModerationHistoryPanel listingId={listing.id} canModerate />
          </>
        }
      >
        <ListingContentPanels
          listing={listing}
          title={title}
          photosFallback={
            <Alert variant="info" title={t('moderator.listing.noPhotos')} />
          }
        >
          <CategoryPanels
            listing={listing}
            missingText={t('moderator.listing.partMissing')}
          />
        </ListingContentPanels>
      </DecisionLayout>
      {dialog}
    </StaffPage>
  );
}
