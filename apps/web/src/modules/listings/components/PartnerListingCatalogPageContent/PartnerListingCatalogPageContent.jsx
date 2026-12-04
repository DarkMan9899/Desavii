/**
 * PartnerListingCatalogPageContent — Phase B5.
 * `/:locale/{partner|manager}/listings/:id/catalog`. A thin page shell, the
 * same shape as `PartnerListingMenuPageContent`: loads the listing, then
 * delegates to the lazily-loaded `PartnerCatalogManager` (kept out of the
 * dashboard chunk for the same bundle reason that page documents).
 */

import { lazy, Suspense } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router-dom';
import { Section } from '@desavii/ui/components/layout';
import {
  Spinner,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import PageHeader from '../../../../components/PageHeader/PageHeader.jsx';
import { useListingQuery } from '../../queries/useListingQuery.js';
import getLocalizedTranslation from '../../utils/getLocalizedTranslation.js';

const PartnerCatalogManager = lazy(
  () => import('../PartnerCatalogManager/PartnerCatalogManager.jsx'),
);

export default function PartnerListingCatalogPageContent({ listingId }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { pathname } = useLocation();
  const workspace = pathname.split('/')[2];
  const listingQuery = useListingQuery(listingId);

  if (listingQuery.isPending) {
    return <Spinner label={t('partner.catalog.loading')} />;
  }
  if (listingQuery.isError) {
    return (
      <ErrorState
        title={t('partner.catalog.errorTitle')}
        retryLabel={t('partner.listingWizard.retry')}
        onRetry={listingQuery.refetch}
      />
    );
  }

  const listing = listingQuery.data;
  const listingTitle =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;

  return (
    <Section>
      <PageHeader
        title={t('partner.catalog.heading', { title: listingTitle })}
        breadcrumbs={[
          {
            label: t('partner.nav.dashboard'),
            href: `/${locale}/${workspace}`,
          },
          {
            label: t('partner.listings.heading'),
            href: `/${locale}/${workspace}/listings`,
          },
          {
            label: listingTitle,
            href: `/${locale}/${workspace}/listings/${listingId}/catalog`,
          },
        ]}
      />
      <Suspense fallback={<Skeleton variant="rect" height={400} />}>
        <PartnerCatalogManager listingId={listingId} />
      </Suspense>
    </Section>
  );
}

PartnerListingCatalogPageContent.propTypes = {
  listingId: PropTypes.number.isRequired,
};
