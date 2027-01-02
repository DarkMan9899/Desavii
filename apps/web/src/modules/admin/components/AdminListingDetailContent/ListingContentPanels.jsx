/**
 * What a listing says about itself, as it is reviewed: photos, the text of
 * each language, details, price, units and place. The same in the Admin and
 * the Moderator Workspace; each adds the links and sections of its own.
 *
 * The text is reviewed language by language without the public page's
 * fallback: a missing translation must read "Not translated", never as the
 * text of another language.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Gallery } from '@desavii/ui/components/listing-media';
import { Card } from '@desavii/ui/components/primitives';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import {
  AuthoringLocaleTabs,
  ListingLocationSection,
} from '../../../listings/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailList from '../shared/DetailList.jsx';
import GuestSections from '../shared/GuestSections.jsx';
import BookableUnitsPanel from './BookableUnitsPanel.jsx';
import ListingDetailsPanel from './ListingDetailsPanel.jsx';
import LocalizedContentPanel from './LocalizedContentPanel.jsx';

const GALLERY_MEDIA_TYPES = ['IMAGE', 'VIDEO'];

function toGalleryMedia(media = []) {
  return media
    .filter((item) => GALLERY_MEDIA_TYPES.includes(item.media_type))
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      id: item.id,
      url: item.url,
      mediaType: item.media_type,
      alt: item.alt_text ?? '',
    }));
}

export default function ListingContentPanels({
  listing,
  title,
  textActions = undefined,
  priceActions = undefined,
  photosFallback = undefined,
  children = undefined,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatAmount } = useAdminFormat();
  const [reviewLocale, setReviewLocale] = useState(locale);

  const media = toGalleryMedia(listing.media);
  const { pricing } = listing;
  const completionByLocale = Object.fromEntries(
    SUPPORTED_LOCALES.map((code) => [
      code,
      Boolean(
        listing.translations?.some(
          (row) => row.language_code === code && row.title,
        ),
      ),
    ]),
  );

  return (
    <>
      {media.length > 0 ? (
        <AdminPanel title={t('pages.listingDetail.gallery.heading')}>
          <Gallery
            media={media}
            viewImageLabel={t('pages.listingDetail.gallery.viewPhoto')}
            viewAllLabel={(count) =>
              t('pages.listingDetail.gallery.morePhotos', { count })
            }
            closeLabel={t('pages.listingDetail.gallery.closeLightbox')}
            previousLabel={t('pages.listingDetail.gallery.previousImage')}
            nextLabel={t('pages.listingDetail.gallery.nextImage')}
          />
        </AdminPanel>
      ) : (
        photosFallback
      )}

      <AdminPanel
        title={t('admin.listingDetail.sections.localizedContent')}
        actions={textActions}
      >
        <AuthoringLocaleTabs
          activeLocale={reviewLocale}
          onChange={setReviewLocale}
          completionByLocale={completionByLocale}
          ariaLabel={t('admin.listingDetail.localizedContent.tabsAriaLabel')}
        >
          <LocalizedContentPanel
            listing={listing}
            reviewLocale={reviewLocale}
          />
        </AuthoringLocaleTabs>
      </AdminPanel>

      <ListingDetailsPanel
        listing={listing}
        categoryId={listing.category_ids?.[0]}
        locale={locale}
      />

      {children}

      <AdminPanel
        title={t('admin.listingDetail.sections.commercial')}
        actions={priceActions}
        emptyText={pricing ? undefined : t('admin.listingDetail.pricing.empty')}
      >
        {pricing && (
          <DetailList
            items={[
              {
                label: t('admin.listingDetail.pricing.heading'),
                value: formatAmount(pricing.amount, pricing.currency),
              },
              {
                label: t('admin.listingDetail.pricing.model'),
                value: t(
                  `partner.listingWizard.pricingModels.${pricing.pricing_model}`,
                  { defaultValue: pricing.pricing_model },
                ),
              },
            ]}
          />
        )}
      </AdminPanel>

      <BookableUnitsPanel listingId={listing.id} />

      {listing.location && (
        <Card padding="lg">
          <GuestSections>
            <ListingLocationSection
              location={listing.location}
              title={title}
              sectionId="location"
            />
          </GuestSections>
        </Card>
      )}
    </>
  );
}

ListingContentPanels.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    category_ids: PropTypes.arrayOf(PropTypes.number),
    media: PropTypes.arrayOf(PropTypes.shape({})),
    translations: PropTypes.arrayOf(PropTypes.shape({})),
    pricing: PropTypes.shape({
      amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      currency: PropTypes.string,
      pricing_model: PropTypes.string,
    }),
    location: PropTypes.shape({}),
  }).isRequired,
  title: PropTypes.string.isRequired,
  textActions: PropTypes.node,
  priceActions: PropTypes.node,
  // Shown in the place of the photos when there are none.
  photosFallback: PropTypes.node,
  // What only some categories have, after the details.
  children: PropTypes.node,
};
