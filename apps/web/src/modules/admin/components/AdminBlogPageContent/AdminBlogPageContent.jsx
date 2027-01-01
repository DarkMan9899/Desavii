/**
 * AdminBlogPageContent — `/:locale/admin/blog`. Every blog post in any
 * state, and who else may write them. A post is written on its own page,
 * the one the Marketing workspace uses too.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import {
  useAdminPostPagesQuery,
  useCreateDraftMutation,
  usePublicCategoriesQuery,
} from '../../../blog/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { statusOptions } from '../../utils/adminStatus.js';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordFormDialog from '../shared/RecordFormDialog.jsx';
import MarketingAccessPanel from './MarketingAccessPanel.jsx';

const DEFAULT_FILTERS = { search: '', status: '' };
const STATUSES = ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'];
const ICON_SIZE = 18;

/** The title in the interface's language, else in the first it is written in. */
function postTitle({ titles, slug }, locale) {
  const written = [locale, ...SUPPORTED_LOCALES].find((code) => titles[code]);
  return written ? titles[written] : slug;
}

export default function AdminBlogPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const { permissions } = useAuth();
  const { formatDate } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminPostPagesQuery(filters);
  const { data: categories = [] } = usePublicCategoriesQuery(locale);
  const createMutation = useCreateDraftMutation();
  const [isAdding, setIsAdding] = useState(false);
  const posts = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'title',
      header: t('marketing.posts.columns.title'),
      render: (post) => (
        <AdminLink href={`/${locale}/admin/blog/${post.id}`}>
          {postTitle(post, locale)}
        </AdminLink>
      ),
    },
    {
      key: 'languages',
      header: t('admin.blog.languagesColumn'),
      render: (post) =>
        SUPPORTED_LOCALES.filter((code) => post.titles[code])
          .map((code) => t(`partner.listingWizard.contentLocale.${code}`))
          .join(', ') || EMPTY_VALUE,
    },
    {
      key: 'status',
      header: t('marketing.posts.columns.status'),
      render: (post) => (
        <AdminStatusBadge kind="blogPost" status={post.status} />
      ),
    },
    { key: 'author', header: t('marketing.posts.columns.author') },
    {
      key: 'category',
      header: t('marketing.posts.columns.category'),
      render: (post) =>
        categories.find(({ slug }) => slug === post.category_slug)?.name ??
        post.category_slug ??
        EMPTY_VALUE,
    },
    {
      key: 'updated',
      header: t('marketing.posts.columns.updated'),
      isNoWrap: true,
      render: (post) => formatDate(post.updated_at),
    },
  ];

  return (
    <AdminPage
      title={t('admin.blog.heading')}
      description={t('admin.blog.description')}
      actions={
        <Button
          onClick={() => setIsAdding(true)}
          iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('marketing.posts.createAction')}
        </Button>
      }
    >
      <AdminFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <AdminSearchField
            label={t('marketing.posts.filters.search')}
            value={filters.search}
            onSearch={(search) => updateFilters({ search })}
          />
        }
      >
        <AdminFilterSelect
          label={t('marketing.posts.filters.status')}
          allLabel={t('marketing.posts.filters.allStatuses')}
          options={statusOptions(t, 'blogPost', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
      </AdminFilters>
      <AdminTable
        caption={t('admin.blog.heading')}
        columns={columns}
        rows={posts}
        query={query}
        emptyTitle={t(
          activeCount > 0
            ? 'admin.blog.noMatches'
            : 'marketing.posts.empty.title',
        )}
        emptyDescription={
          activeCount > 0 ? undefined : t('marketing.posts.empty.description')
        }
      />
      {permissions.includes('marketing.assign') && <MarketingAccessPanel />}
      {isAdding && (
        <RecordFormDialog
          title={t('marketing.posts.createModalTitle')}
          fields={[
            {
              name: 'title',
              label: t('marketing.posts.titleLabel'),
              isRequired: true,
            },
          ]}
          successMessage={t('marketing.posts.createSuccess')}
          onSave={async ({ title }) => {
            const post = await createMutation.mutateAsync({
              title,
              languageCode: locale,
            });
            navigate(`/${locale}/admin/blog/${post.id}`);
          }}
          onClose={() => setIsAdding(false)}
        />
      )}
    </AdminPage>
  );
}
