/**
 * AdminCmsPageContent — `/:locale/admin/cms`. The content pages, which of
 * them the public site shows and where. The text itself is edited on a
 * page of its own.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useAdminAction from '../../hooks/useAdminAction.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminCmsPagesQuery } from '../../queries/useAdminCmsPagesQuery.js';
import { useCreateCmsPageMutation } from '../../mutations/useCreateCmsPageMutation.js';
import { useDeleteCmsPageMutation } from '../../mutations/useDeleteCmsPageMutation.js';
import { cmsPageName, cmsPublicHref } from '../../utils/cmsPages.js';
import SLUG_PATTERN from '../../utils/slugPattern.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordFormDialog from '../shared/RecordFormDialog.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const ICON_SIZE = 18;

export default function AdminCmsPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { permissions } = useAuth();
  const canManageCms = permissions.includes('cms.manage');
  const { formatDate } = useAdminFormat();
  const runAction = useAdminAction();
  const query = useAdminCmsPagesQuery();
  const createMutation = useCreateCmsPageMutation();
  const deleteMutation = useDeleteCmsPageMutation();
  const [isAdding, setIsAdding] = useState(false);

  const deleteAction = (page) => ({
    label: t('admin.cms.deleteAction'),
    isRunning: deleteMutation.isPending && deleteMutation.variables === page.id,
    run: () =>
      runAction({
        confirmation: {
          title: t('admin.cms.deleteConfirmTitle', {
            slug: cmsPageName(t, page.slug),
          }),
          description: t(
            cmsPublicHref(locale, page.slug)
              ? 'admin.cms.deleteShownConfirmDescription'
              : 'admin.cms.deleteConfirmDescription',
          ),
          confirmLabel: t('admin.cms.deleteAction'),
          isDestructive: true,
        },
        perform: () => deleteMutation.mutateAsync(page.id),
        successMessage: t('admin.cms.deleteSuccess'),
        errorMessage: t('admin.cms.deleteError'),
      }),
  });

  const columns = [
    {
      key: 'name',
      header: t('admin.cms.table.name'),
      render: (page) => (
        <RecordLink kind="cms_page" id={page.id}>
          {cmsPageName(t, page.slug)}
        </RecordLink>
      ),
    },
    {
      key: 'shownAt',
      header: t('admin.cms.table.shownAt'),
      render: (page) => {
        const href = cmsPublicHref(locale, page.slug);
        return href ? (
          <AdminLink href={href}>{href}</AdminLink>
        ) : (
          t('admin.cms.notShown')
        );
      },
    },
    {
      key: 'status',
      header: t('admin.cms.table.status'),
      render: (page) => (
        <AdminStatusBadge
          kind="cmsPage"
          status={page.is_published ? 'published' : 'unpublished'}
        />
      ),
    },
    {
      key: 'updated',
      header: t('admin.cms.table.updated'),
      isNoWrap: true,
      render: (page) => formatDate(page.updated_at),
    },
  ];
  if (canManageCms) {
    columns.push({
      key: 'actions',
      header: '',
      render: (page) => <ActionButton action={deleteAction(page)} />,
    });
  }

  return (
    <AdminPage
      title={t('admin.cms.heading')}
      description={t('admin.cms.description')}
      actions={
        canManageCms && (
          <Button
            onClick={() => setIsAdding(true)}
            iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
          >
            {t('admin.cms.addAction')}
          </Button>
        )
      }
    >
      <AdminTable
        caption={t('admin.cms.heading')}
        columns={columns}
        rows={query.data ?? []}
        query={query}
        emptyTitle={t('admin.cms.emptyTitle')}
        emptyDescription={t('admin.cms.emptyDescription')}
      />
      {isAdding && (
        <RecordFormDialog
          title={t('admin.cms.formCreateTitle')}
          fields={[
            {
              name: 'slug',
              label: t('admin.cms.table.slug'),
              helperText: t('admin.cms.slugHint'),
              invalidMessage: t('admin.cms.slugInvalid'),
              isRequired: true,
              pattern: SLUG_PATTERN,
            },
            {
              name: 'isPublished',
              label: t('admin.cms.published'),
              type: 'switch',
            },
          ]}
          successMessage={t('admin.cms.createSuccess')}
          onSave={(payload) => createMutation.mutateAsync(payload)}
          onClose={() => setIsAdding(false)}
        />
      )}
    </AdminPage>
  );
}
