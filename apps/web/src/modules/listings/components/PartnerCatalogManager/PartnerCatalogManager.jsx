/**
 * PartnerCatalogManager — Phase B5. The Partner editor of a listing's
 * catalog, grouped by the kinds of offering the listing's category allows
 * (food & drinks, services & equipment, packages): sections in order, each
 * with its offerings. Everything is optional — a listing with no catalog is
 * complete — and nothing here is charged online: items offered for
 * pre-order are requests the guest settles at the venue.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card, Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import { Spinner, ErrorState } from '@desavii/ui/components/feedback-overlays';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { useListingCatalogManagementQuery } from '../../queries/useListingCatalogManagementQuery.js';
import { useListingCatalogMutations } from '../../mutations/useListingCatalogMutations.js';
import { moveInOrder } from '../../utils/moveInOrder.js';
import CatalogSectionForm from './CatalogSectionForm.jsx';
import CatalogSectionCard from './CatalogSectionCard.jsx';
import styles from './PartnerCatalogManager.module.scss';

/** A car rental's services are its extras and equipment. */
function offeringTypeLabelKey(listingType, offeringType) {
  if (listingType === 'CAR_RENTAL' && offeringType === 'SERVICE') {
    return 'partner.catalog.offeringTypes.SERVICE_VEHICLE';
  }
  return `partner.catalog.offeringTypes.${offeringType}`;
}

export default function PartnerCatalogManager({ listingId }) {
  const { t } = useTranslation();
  const catalogQuery = useListingCatalogManagementQuery(listingId);
  const mutations = useListingCatalogMutations(listingId);
  const [addingType, setAddingType] = useState(null);

  if (catalogQuery.isPending) {
    return <Spinner label={t('partner.catalog.loading')} />;
  }
  if (catalogQuery.isError) {
    return (
      <ErrorState
        title={t('partner.catalog.errorTitle')}
        retryLabel={t('partner.listingWizard.retry')}
        onRetry={catalogQuery.refetch}
      />
    );
  }

  const catalog = catalogQuery.data;
  if (catalog.offering_types.length === 0) {
    return <p>{t('partner.catalog.notApplicable')}</p>;
  }
  const allSectionIds = catalog.sections.map((section) => section.id);

  function moveSection(section, delta) {
    const sameType = catalog.sections.filter(
      (candidate) => candidate.offering_type === section.offering_type,
    );
    const neighbour = sameType[sameType.indexOf(section) + delta];
    if (!neighbour) return Promise.resolve();
    const orderedIds = moveInOrder(
      allSectionIds,
      section.id,
      allSectionIds.indexOf(neighbour.id) - allSectionIds.indexOf(section.id),
    );
    return orderedIds
      ? mutations.reorderSections.mutateAsync({ orderedIds })
      : Promise.resolve();
  }

  return (
    <Stack gap="6">
      <p className={styles.intro}>{t('partner.catalog.intro')}</p>
      {mutations.reorderSections.isError && (
        <ApiErrorAlert error={mutations.reorderSections.error} />
      )}
      {catalog.offering_types.map((offeringType) => {
        const sections = catalog.sections.filter(
          (section) => section.offering_type === offeringType,
        );
        return (
          <section
            key={offeringType}
            className={styles.group}
            aria-labelledby={`catalog-group-${offeringType}`}
          >
            <h2
              id={`catalog-group-${offeringType}`}
              className={styles.groupTitle}
            >
              {t(offeringTypeLabelKey(catalog.listing_type, offeringType))}
            </h2>
            {sections.length === 0 && addingType !== offeringType && (
              <p className={styles.hint}>{t('partner.catalog.noSections')}</p>
            )}
            <Stack gap="3">
              {sections.map((section, index) => (
                <CatalogSectionCard
                  key={section.id}
                  section={section}
                  index={index}
                  count={sections.length}
                  listingId={listingId}
                  pricingBases={catalog.pricing_bases}
                  mutations={mutations}
                  onMoveSection={(delta) => moveSection(section, delta)}
                />
              ))}
            </Stack>
            {addingType === offeringType ? (
              <Card padding="md">
                <CatalogSectionForm
                  isSubmitting={mutations.createSection.isPending}
                  submitLabel={t('partner.catalog.addSection')}
                  onSubmit={(values) =>
                    mutations.createSection.mutate(
                      { offeringType, ...values },
                      { onSuccess: () => setAddingType(null) },
                    )
                  }
                  onCancel={() => setAddingType(null)}
                  serverError={mutations.createSection.error}
                />
              </Card>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  mutations.createSection.reset();
                  setAddingType(offeringType);
                }}
              >
                {t('partner.catalog.addSection')}
              </Button>
            )}
          </section>
        );
      })}
    </Stack>
  );
}

PartnerCatalogManager.propTypes = {
  listingId: PropTypes.number.isRequired,
};
