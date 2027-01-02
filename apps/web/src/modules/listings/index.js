/**
 * `listings` module public export surface (FRONTEND_ARCHITECTURE.md
 * §6.2) — the ONLY entry point another module may import from
 * (§6.3's cross-module rule).
 */

export { default as useListingQuery } from './queries/useListingQuery.js';
export { default as usePublishReadiness } from './hooks/usePublishReadiness.js';
export { default as useListingMetadataQuery } from './queries/useListingMetadataQuery.js';
export { default as useListingCategoriesQuery } from './queries/useListingCategoriesQuery.js';
export { default as useListingBookableUnitsQuery } from './queries/useListingBookableUnitsQuery.js';
export { default as listingKeys } from './constants/queryKeys.js';
export { default as ListingDetailPageContent } from './components/ListingDetailPageContent/ListingDetailPageContent.jsx';
export { default as PartnerListingWizard } from './components/PartnerListingWizard/PartnerListingWizard.jsx';
export {
  default as ListingSectionEditor,
  LISTING_SECTIONS,
} from './components/ListingSectionEditor/ListingSectionEditor.jsx';
export { default as ListingReadinessPanel } from './components/ListingReadinessPanel/ListingReadinessPanel.jsx';
export { default as ListingSubmissionStatus } from './components/PartnerListingWizard/ListingSubmissionStatus.jsx';
export { localizeLocation } from './utils/localizeLocation.js';
export { useBookableUnitProfile } from './hooks/useBookableUnitProfile.js';
export {
  PRESENTATION_GROUPS,
  resolvePresentationGroup,
} from './utils/categoryPresentation.js';

// Phase 5 (Partner Listing Wizard) mutations.
export { default as useCreateListingMutation } from './mutations/useCreateListingMutation.js';
export { default as useUpdateListingMutation } from './mutations/useUpdateListingMutation.js';
export { default as usePublishListingMutation } from './mutations/usePublishListingMutation.js';
// Phase A1: submit for review (partner/manager) vs publish (admin).
export { default as useSubmitListingForReviewMutation } from './mutations/useSubmitListingForReviewMutation.js';
export {
  default as useListingSubmission,
  SUBMISSION_MODES,
} from './hooks/useListingSubmission.js';
export { default as useUnpublishListingMutation } from './mutations/useUnpublishListingMutation.js';
export { default as useAttachListingMediaMutation } from './mutations/useAttachListingMediaMutation.js';
export { default as useUpdateListingMediaMutation } from './mutations/useUpdateListingMediaMutation.js';
export { default as useRemoveListingMediaMutation } from './mutations/useRemoveListingMediaMutation.js';

// Phase 9 (Partner Dashboard).
export { default as useMyListingsQuery } from './queries/useMyListingsQuery.js';
export {
  companyListingsQuery,
  default as useCompanyListingsQuery,
} from './queries/useCompanyListingsQuery.js';
export { default as useArchiveListingMutation } from './mutations/useArchiveListingMutation.js';
export { default as useDeleteListingMutation } from './mutations/useDeleteListingMutation.js';
export { default as useListingCalendarQuery } from './queries/useListingCalendarQuery.js';
export { default as useSetAvailabilityMutation } from './mutations/useSetAvailabilityMutation.js';
export { default as ListingStatusBadge } from './components/ListingStatusBadge/ListingStatusBadge.jsx';
export { LISTING_STATUS_KEYS } from './constants/listingStatuses.js';
export {
  PUBLICATION_PERIOD_DAYS_OPTIONS,
  DEFAULT_PUBLICATION_PERIOD_DAYS,
} from './constants/publicationPeriod.js';

// Listing Lifetime / Renewal, Step B5.
export { default as useRenewListingMutation } from './mutations/useRenewListingMutation.js';
export { default as RenewListingModal } from './components/RenewListingModal/RenewListingModal.jsx';
export { default as ListingLifecycleStatus } from './components/ListingLifecycleStatus/ListingLifecycleStatus.jsx';
export {
  LISTING_LIFECYCLE_STATES,
  EXPIRING_SOON_THRESHOLD_DAYS,
  resolveListingLifecycleState,
  daysUntilExpiry,
  isRenewEligible,
  resolveDefaultRenewalPeriod,
} from './utils/listingLifecyclePresentation.js';
// Listing Detail rebuild: who-can-edit-when, shared by partner and admin.
export {
  EDIT_LOCKED_STATUSES,
  isListingEditable,
} from './utils/listingEditability.js';

// P2.1 (Admin Listing Detail): the read-only Listing Detail sections,
// exposed so the admin module can render the same metadata-driven
// attribute/amenity/policy/itinerary/content display a customer sees,
// rather than a second, duplicated rendering of the same data.
export { default as ListingAttributesSection } from './components/ListingDetailPageContent/ListingAttributesSection/ListingAttributesSection.jsx';
export { default as ListingAmenitiesSection } from './components/ListingDetailPageContent/ListingAmenitiesSection/ListingAmenitiesSection.jsx';
export { default as ListingPoliciesSection } from './components/ListingDetailPageContent/ListingPoliciesSection/ListingPoliciesSection.jsx';
export { default as ListingItinerarySection } from './components/ListingDetailPageContent/ListingItinerarySection/ListingItinerarySection.jsx';
export { default as ListingIncludedSection } from './components/ListingDetailPageContent/ListingIncludedSection/ListingIncludedSection.jsx';
export { default as ListingFaqSection } from './components/ListingDetailPageContent/ListingFaqSection/ListingFaqSection.jsx';
export { default as ListingGuestNotesSection } from './components/ListingDetailPageContent/ListingGuestNotesSection/ListingGuestNotesSection.jsx';
export { default as ListingLocationSection } from './components/ListingDetailPageContent/ListingLocationSection/ListingLocationSection.jsx';
export { default as ListingAboutSection } from './components/ListingDetailPageContent/ListingAboutSection/ListingAboutSection.jsx';
export { default as getLocalizedTranslation } from './utils/getLocalizedTranslation.js';
// Step L6.3A: the one bed-setup wording (admin listing detail reuses it).
export { formatBedConfiguration } from './utils/bedConfigurationDisplay.js';
export {
  default as getLocalizedItems,
  DEFAULT_CONTENT_LOCALE,
  getLocalizedItemsExact,
} from './utils/getLocalizedItems.js';
export { default as resolveHighlightIcon } from './utils/highlightIcons.js';
export { default as AuthoringLocaleTabs } from './components/PartnerListingWizard/AuthoringLocaleTabs/AuthoringLocaleTabs.jsx';
export {
  isAccommodationUnitType,
  resolveConsumedRange,
} from './utils/accommodationDateSemantics.js';
export { validatePriceAmount } from './utils/priceAmountValidation.js';

// What some categories have besides the common content, for the moderator's
// page of a listing.
export { useListingMenusByLocale } from './queries/useListingMenusByLocale.js';
export { default as useListingCatalogQuery } from './queries/useListingCatalogQuery.js';
export { default as useListingOpeningHoursQuery } from './queries/useListingOpeningHoursQuery.js';
export { groupCatalogSections } from './utils/listingCatalog.js';
export { default as ListingMenuSection } from './components/ListingDetailPageContent/ListingMenuSection/ListingMenuSection.jsx';
export { default as ListingCatalogSection } from './components/ListingDetailPageContent/ListingCatalogSection/ListingCatalogSection.jsx';
export { default as ListingOpeningHoursSection } from './components/ListingDetailPageContent/ListingOpeningHoursSection/ListingOpeningHoursSection.jsx';
