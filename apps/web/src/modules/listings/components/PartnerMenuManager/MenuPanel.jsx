/**
 * MenuPanel — Pass 6 (Partner Menu Authoring). One menu's sections and
 * items: add/edit/delete a section, add/edit/delete an item within it.
 * Same accordion-style "summary row swaps for an inline form" UX
 * `BookableUnitsManager.jsx` already establishes, extended one level
 * deeper (menu -> section -> item) — `editingItemId` is a single,
 * menu-wide id (never scoped per section) since only one editor is ever
 * open at a time, the same one-open-editor discipline that component
 * follows.
 *
 * Every destructive delete goes through the shared `useConfirm()` modal
 * before calling its mutation — `BookableUnitsManager` never needed this
 * (units can't be deleted there), so this is the first real consumer of
 * that pattern in this component family.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card, Button, Badge } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import { PriceTag } from '@desavii/ui/components/data-display';
import { useConfirm } from '../../../../contexts/ConfirmContext.jsx';
import { useCreateListingMenuSectionMutation } from '../../mutations/useCreateListingMenuSectionMutation.js';
import { useUpdateListingMenuSectionMutation } from '../../mutations/useUpdateListingMenuSectionMutation.js';
import { useDeleteListingMenuSectionMutation } from '../../mutations/useDeleteListingMenuSectionMutation.js';
import { useCreateListingMenuItemMutation } from '../../mutations/useCreateListingMenuItemMutation.js';
import { useUpdateListingMenuItemMutation } from '../../mutations/useUpdateListingMenuItemMutation.js';
import { useDeleteListingMenuItemMutation } from '../../mutations/useDeleteListingMenuItemMutation.js';
import SectionForm from './SectionForm.jsx';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import ItemForm from './ItemForm.jsx';
import ReorderControls from '../OfferingManagement/ReorderControls.jsx';
import { useReorderListingMenuMutation } from '../../mutations/useReorderListingMenuMutation.js';
import { moveInOrder } from '../../utils/moveInOrder.js';
import styles from './MenuPanel.module.scss';

function ItemRow({ item, onEdit, onDelete, reorder = null }) {
  const { t, i18n } = useTranslation();
  return (
    <Card padding="sm">
      <Stack gap="1">
        <Inline justify="space-between" align="flex-start" gap="3">
          <span className={styles.itemHeading}>
            {item.media_url && (
              <img
                className={styles.thumb}
                src={item.media_thumbnail_url ?? item.media_url}
                alt=""
                width={48}
                height={36}
                loading="lazy"
                decoding="async"
              />
            )}
            <strong>{item.title}</strong>
          </span>
          <PriceTag
            locale={i18n.language}
            amount={item.price_amount}
            currencyCode={item.price_currency_code}
            size="sm"
          />
        </Inline>
        {item.description && <span>{item.description}</span>}
        {item.dietary_markers.length > 0 && (
          <Inline gap="1" wrap>
            {item.dietary_markers.map((marker) => (
              <Badge
                key={marker}
                variant="neutral"
                size="sm"
                label={t(`pages.listingDetail.menu.dietaryMarkers.${marker}`)}
              />
            ))}
          </Inline>
        )}
        {!item.is_active && (
          <Badge
            variant="warning"
            size="sm"
            label={t('partner.listingMenu.hiddenBadge')}
          />
        )}
        <Inline gap="2" align="center" wrap>
          <Button variant="ghost" size="sm" onClick={onEdit}>
            {t('partner.listingMenu.editAction')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete}>
            {t('partner.listingMenu.deleteAction')}
          </Button>
          {reorder}
        </Inline>
      </Stack>
    </Card>
  );
}

ItemRow.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- passthrough item DTO
  item: PropTypes.object.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  reorder: PropTypes.node,
};

export default function MenuPanel({ menu, listingId, locale }) {
  const { t } = useTranslation();
  const confirm = useConfirm();

  const [editingSectionId, setEditingSectionId] = useState(null);
  const [isAddingSection, setIsAddingSection] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [addingItemForSectionId, setAddingItemForSectionId] = useState(null);

  const createSection = useCreateListingMenuSectionMutation();
  const updateSection = useUpdateListingMenuSectionMutation();
  const deleteSection = useDeleteListingMenuSectionMutation();
  const createItem = useCreateListingMenuItemMutation();
  const updateItem = useUpdateListingMenuItemMutation();
  const deleteItem = useDeleteListingMenuItemMutation();
  const reorder = useReorderListingMenuMutation();

  /** Phase B5: one atomic move of a section (in its menu) or a dish (in its section). */
  function move(scope, parentId, rows, id, delta) {
    const orderedIds = moveInOrder(
      rows.map((row) => row.id),
      id,
      delta,
    );
    if (!orderedIds) return Promise.resolve();
    return reorder.mutateAsync({ scope, parentId, orderedIds, listingId });
  }

  async function handleDeleteSection(section) {
    const confirmed = await confirm({
      title: t('partner.listingMenu.deleteSectionConfirmTitle'),
      description: t('partner.listingMenu.deleteSectionConfirmDescription'),
      confirmLabel: t('partner.listingMenu.deleteSectionConfirmAction'),
      cancelLabel: t('partner.listingMenu.deleteSectionConfirmDismiss'),
      variant: 'danger',
    });
    if (!confirmed) return;
    deleteSection.mutate({ sectionId: section.id, listingId, locale });
  }

  async function handleDeleteItem(item) {
    const confirmed = await confirm({
      title: t('partner.listingMenu.deleteItemConfirmTitle'),
      description: t('partner.listingMenu.deleteItemConfirmDescription'),
      confirmLabel: t('partner.listingMenu.deleteItemConfirmAction'),
      cancelLabel: t('partner.listingMenu.deleteItemConfirmDismiss'),
      variant: 'danger',
    });
    if (!confirmed) return;
    deleteItem.mutate({ itemId: item.id, listingId, locale });
  }

  return (
    <Stack gap="3">
      <h2 className={styles.sectionsHeading}>
        {t('partner.listingMenu.sectionsHeading')}
      </h2>
      {menu.sections.length === 0 && !isAddingSection && (
        <p>{t('partner.listingMenu.noSections')}</p>
      )}
      {menu.sections.map((section) =>
        section.id === editingSectionId ? (
          <Card key={section.id} padding="md">
            <SectionForm
              initialValues={{ title: section.title }}
              isSubmitting={updateSection.isPending}
              submitLabel={t('partner.listingMenu.saveSection')}
              onSubmit={(values) =>
                updateSection.mutate(
                  { sectionId: section.id, listingId, locale, ...values },
                  { onSuccess: () => setEditingSectionId(null) },
                )
              }
              onCancel={() => setEditingSectionId(null)}
              serverError={
                updateSection.variables?.sectionId === section.id
                  ? updateSection.error
                  : null
              }
            />
          </Card>
        ) : (
          <Card key={section.id} padding="md">
            <Stack gap="3">
              <Inline justify="space-between" wrap>
                <strong>{section.title}</strong>
                <Inline gap="2" align="center" wrap>
                  <ReorderControls
                    label={section.title}
                    index={menu.sections.indexOf(section)}
                    count={menu.sections.length}
                    disabled={reorder.isPending}
                    onMove={(delta) =>
                      move(
                        'sections',
                        menu.id,
                        menu.sections,
                        section.id,
                        delta,
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsAddingSection(false);
                      setEditingSectionId(section.id);
                    }}
                  >
                    {t('partner.listingMenu.editAction')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deleteSection.isPending}
                    onClick={() => handleDeleteSection(section)}
                  >
                    {t('partner.listingMenu.deleteAction')}
                  </Button>
                </Inline>
              </Inline>
              {deleteSection.variables?.sectionId === section.id && (
                <ApiErrorAlert error={deleteSection.error} />
              )}

              {section.items.length === 0 &&
                addingItemForSectionId !== section.id && (
                  <p>{t('partner.listingMenu.noItems')}</p>
                )}
              <Stack gap="2">
                {section.items.map((item) =>
                  item.id === editingItemId ? (
                    <Card key={item.id} padding="sm">
                      <ItemForm
                        isEditing
                        initialValues={{
                          title: item.title,
                          description: item.description ?? '',
                          priceAmount: item.price_amount,
                          priceCurrencyCode: item.price_currency_code,
                          dietaryMarkers: item.dietary_markers,
                          mediaId: item.media_id ?? null,
                          isActive: item.is_active,
                        }}
                        listingId={listingId}
                        isSubmitting={updateItem.isPending}
                        submitLabel={t('partner.listingMenu.saveItem')}
                        onSubmit={(values) =>
                          updateItem.mutate(
                            { itemId: item.id, listingId, locale, ...values },
                            { onSuccess: () => setEditingItemId(null) },
                          )
                        }
                        onCancel={() => setEditingItemId(null)}
                        serverError={
                          updateItem.variables?.itemId === item.id
                            ? updateItem.error
                            : null
                        }
                      />
                    </Card>
                  ) : (
                    <ItemRow
                      key={item.id}
                      item={item}
                      reorder={
                        <ReorderControls
                          label={item.title}
                          index={section.items.indexOf(item)}
                          count={section.items.length}
                          disabled={reorder.isPending}
                          onMove={(delta) =>
                            move(
                              'items',
                              section.id,
                              section.items,
                              item.id,
                              delta,
                            )
                          }
                        />
                      }
                      onEdit={() => {
                        setAddingItemForSectionId(null);
                        setEditingItemId(item.id);
                      }}
                      onDelete={() => handleDeleteItem(item)}
                    />
                  ),
                )}
              </Stack>

              {addingItemForSectionId === section.id ? (
                <Card padding="sm">
                  <ItemForm
                    listingId={listingId}
                    isSubmitting={createItem.isPending}
                    submitLabel={t('partner.listingMenu.addItem')}
                    onSubmit={(values) =>
                      createItem.mutate(
                        { sectionId: section.id, listingId, locale, ...values },
                        { onSuccess: () => setAddingItemForSectionId(null) },
                      )
                    }
                    onCancel={() => setAddingItemForSectionId(null)}
                    serverError={
                      createItem.variables?.sectionId === section.id
                        ? createItem.error
                        : null
                    }
                  />
                </Card>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingItemId(null);
                    setAddingItemForSectionId(section.id);
                  }}
                >
                  {t('partner.listingMenu.addItem')}
                </Button>
              )}
            </Stack>
          </Card>
        ),
      )}

      {reorder.isError && <ApiErrorAlert error={reorder.error} />}
      {isAddingSection ? (
        <Card padding="md">
          <SectionForm
            isSubmitting={createSection.isPending}
            submitLabel={t('partner.listingMenu.addSection')}
            onSubmit={(values) =>
              createSection.mutate(
                { menuId: menu.id, listingId, locale, ...values },
                { onSuccess: () => setIsAddingSection(false) },
              )
            }
            onCancel={() => setIsAddingSection(false)}
            serverError={
              createSection.variables?.menuId === menu.id
                ? createSection.error
                : null
            }
          />
        </Card>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setEditingSectionId(null);
            setIsAddingSection(true);
          }}
        >
          {t('partner.listingMenu.addSection')}
        </Button>
      )}
    </Stack>
  );
}

MenuPanel.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- passthrough menu DTO
  menu: PropTypes.object.isRequired,
  listingId: PropTypes.number.isRequired,
  locale: PropTypes.string.isRequired,
};
