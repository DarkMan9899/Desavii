/**
 * What the listing's category asks for: attributes, amenities, rules. The
 * same components the public page uses, so a moderator sees what guests
 * will see. Nothing here names a category.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card } from '@desavii/ui/components/primitives';
import {
  ListingAmenitiesSection,
  ListingAttributesSection,
  ListingPoliciesSection,
  useListingMetadataQuery,
} from '../../../listings/index.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import GuestSections from '../shared/GuestSections.jsx';

export default function ListingDetailsPanel({
  listing,
  categoryId = undefined,
  locale,
}) {
  const { t } = useTranslation();
  const query = useListingMetadataQuery(categoryId, locale);
  const metadata = query.data;
  const hasAttributes = listing.attribute_values?.length > 0;
  const hasAmenities = listing.amenity_ids?.length > 0;
  const hasPolicies = listing.policy_values?.length > 0;

  if (!metadata || !(hasAttributes || hasAmenities || hasPolicies)) {
    return (
      <AdminPanel
        title={t('admin.listingDetail.sections.details')}
        isLoading={query.isPending && Boolean(categoryId)}
        isError={query.isError}
        onRetry={query.refetch}
        emptyText={t('admin.listingDetail.detailsEmpty')}
      />
    );
  }

  return (
    <Card padding="lg">
      <GuestSections>
        {hasAttributes && (
          <ListingAttributesSection
            attributes={metadata.attributes}
            listing={listing}
            sectionId="attributes"
          />
        )}
        {hasAmenities && (
          <ListingAmenitiesSection
            amenityGroups={metadata.amenity_groups}
            amenityIds={listing.amenity_ids}
            sectionId="amenities"
          />
        )}
        {hasPolicies && (
          <ListingPoliciesSection
            policies={metadata.policies}
            listing={listing}
            sectionId="policies"
          />
        )}
      </GuestSections>
    </Card>
  );
}

ListingDetailsPanel.propTypes = {
  listing: PropTypes.shape({
    attribute_values: PropTypes.arrayOf(PropTypes.shape({})),
    amenity_ids: PropTypes.arrayOf(PropTypes.number),
    policy_values: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  categoryId: PropTypes.number,
  locale: PropTypes.string.isRequired,
};
