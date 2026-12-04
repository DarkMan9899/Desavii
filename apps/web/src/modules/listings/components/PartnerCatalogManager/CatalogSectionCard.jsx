/**
 * CatalogSectionCard — Phase B5. One catalog section in the Partner editor:
 * its title (with edit, show/hide, reorder, delete) and its offerings (add,
 * edit, reorder, delete). Deletes go through the shared confirm dialog; a
 * section with offerings cannot be deleted (the API says so explicitly).
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card, Button, Badge } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import { useConfirm } from '../../../../contexts/ConfirmContext.jsx';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import ReorderControls from '../OfferingManagement/ReorderControls.jsx';
import { moveInOrder } from '../../utils/moveInOrder.js';
import { pickEditorText } from '../../utils/catalogTranslations.js';
import CatalogSectionForm from './CatalogSectionForm.jsx';
import CatalogItemForm from './CatalogItemForm.jsx';
import CatalogItemRow from './CatalogItemRow.jsx';
import styles from './PartnerCatalogManager.module.scss';

export default function CatalogSectionCard({
  section,
  index,
  count,
  listingId,
  pricingBases,
  mutations,
  onMoveSection,
}) {
  const { t, i18n } = useTranslation();
  const confirm = useConfirm();
  const [isEditing, setIsEditing] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const title = pickEditorText(section.translations, i18n.language)?.title;
  const itemTitle = (item) =>
    pickEditorText(item.translations, i18n.language)?.title ?? '';

  async function handleDeleteSection() {
    const confirmed = await confirm({
      title: t('partner.catalog.deleteSectionTitle'),
      description: t('partner.catalog.deleteSectionDescription'),
      confirmLabel: t('partner.listingMenu.deleteAction'),
      cancelLabel: t('partner.listingWizard.cancel'),
      variant: 'danger',
    });
    if (confirmed) mutations.deleteSection.mutate({ sectionId: section.id });
  }

  async function handleDeleteItem(item) {
    const confirmed = await confirm({
      title: t('partner.catalog.deleteItemTitle', { title: itemTitle(item) }),
      description: t('partner.catalog.deleteItemDescription'),
      confirmLabel: t('partner.listingMenu.deleteAction'),
      cancelLabel: t('partner.listingWizard.cancel'),
      variant: 'danger',
    });
    if (confirmed) mutations.deleteItem.mutate({ itemId: item.id });
  }

  function moveItem(item, delta) {
    const orderedIds = moveInOrder(
      section.items.map((row) => row.id),
      item.id,
      delta,
    );
    if (!orderedIds) return Promise.resolve();
    return mutations.reorderItems.mutateAsync({
      sectionId: section.id,
      orderedIds,
    });
  }

  return (
    <Card padding="md">
      <Stack gap="3">
        {isEditing ? (
          <CatalogSectionForm
            isEditing
            initialTranslations={section.translations}
            initialIsActive={section.is_active}
            isSubmitting={mutations.updateSection.isPending}
            submitLabel={t('partner.listingMenu.saveSection')}
            onSubmit={(values) =>
              mutations.updateSection.mutate(
                { sectionId: section.id, ...values },
                { onSuccess: () => setIsEditing(false) },
              )
            }
            onCancel={() => setIsEditing(false)}
            serverError={mutations.updateSection.error}
          />
        ) : (
          <Inline justify="space-between" align="center" wrap gap="2">
            <Inline gap="2" align="center" wrap>
              <h3 className={styles.sectionTitle}>{title}</h3>
              {!section.is_active && (
                <Badge
                  variant="warning"
                  size="sm"
                  label={t('partner.catalog.hidden')}
                />
              )}
            </Inline>
            <Inline gap="2" align="center" wrap>
              <ReorderControls
                label={title ?? ''}
                index={index}
                count={count}
                disabled={mutations.reorderSections.isPending}
                onMove={onMoveSection}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(true)}
              >
                {t('partner.listingMenu.editAction')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteSection()}
              >
                {t('partner.listingMenu.deleteAction')}
              </Button>
            </Inline>
          </Inline>
        )}
        {mutations.deleteSection.variables?.sectionId === section.id && (
          <ApiErrorAlert error={mutations.deleteSection.error} />
        )}

        {section.items.length === 0 && !isAddingItem && (
          <p className={styles.hint}>{t('partner.catalog.noItems')}</p>
        )}
        <ul className={styles.itemList}>
          {section.items.map((item, itemIndex) =>
            item.id === editingItemId ? (
              <li key={item.id} className={styles.itemEditor}>
                <CatalogItemForm
                  listingId={listingId}
                  offeringType={section.offering_type}
                  pricingBases={pricingBases}
                  initial={item}
                  isSubmitting={mutations.updateItem.isPending}
                  submitLabel={t('partner.listingMenu.saveItem')}
                  onSubmit={(values) =>
                    mutations.updateItem.mutate(
                      { itemId: item.id, ...values },
                      { onSuccess: () => setEditingItemId(null) },
                    )
                  }
                  onCancel={() => setEditingItemId(null)}
                  serverError={mutations.updateItem.error}
                />
              </li>
            ) : (
              <CatalogItemRow
                key={item.id}
                item={item}
                onEdit={() => {
                  setIsAddingItem(false);
                  setEditingItemId(item.id);
                }}
                onDelete={() => handleDeleteItem(item)}
                reorder={
                  <ReorderControls
                    label={itemTitle(item)}
                    index={itemIndex}
                    count={section.items.length}
                    disabled={mutations.reorderItems.isPending}
                    onMove={(delta) => moveItem(item, delta)}
                  />
                }
              />
            ),
          )}
        </ul>
        {mutations.deleteItem.isError && (
          <ApiErrorAlert error={mutations.deleteItem.error} />
        )}

        {isAddingItem ? (
          <div className={styles.itemEditor}>
            <CatalogItemForm
              listingId={listingId}
              offeringType={section.offering_type}
              pricingBases={pricingBases}
              isSubmitting={mutations.createItem.isPending}
              submitLabel={t('partner.catalog.addItem')}
              onSubmit={(values) =>
                mutations.createItem.mutate(
                  { sectionId: section.id, ...values },
                  { onSuccess: () => setIsAddingItem(false) },
                )
              }
              onCancel={() => setIsAddingItem(false)}
              serverError={mutations.createItem.error}
            />
          </div>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingItemId(null);
              mutations.createItem.reset();
              setIsAddingItem(true);
            }}
          >
            {t('partner.catalog.addItem')}
          </Button>
        )}
      </Stack>
    </Card>
  );
}

CatalogSectionCard.propTypes = {
  // A managed catalog section (`GET /listings/:id/catalog/manage`).
  // eslint-disable-next-line react/forbid-prop-types
  section: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  count: PropTypes.number.isRequired,
  listingId: PropTypes.number.isRequired,
  pricingBases: PropTypes.arrayOf(PropTypes.string).isRequired,
  // `useListingCatalogMutations` result.
  // eslint-disable-next-line react/forbid-prop-types
  mutations: PropTypes.object.isRequired,
  onMoveSection: PropTypes.func.isRequired,
};
