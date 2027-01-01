/**
 * Everything the platform told one person, in the frame of the page it is
 * on: read, unread and archived, narrowed by what it is about or by text,
 * with the choice kept in the address.
 */

import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import ListFooter from '../../../../components/workspace/ListFooter.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import ScrollTabs from '../../../../components/workspace/ScrollTabs.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useMarkAllNotificationsReadMutation } from '../../mutations/useMarkAllNotificationsReadMutation.js';
import { useNotificationsQuery } from '../../queries/useNotificationsQuery.js';
import { useUnreadCountQuery } from '../../queries/useUnreadCountQuery.js';
import NotificationList from '../NotificationList/NotificationList.jsx';

const DEFAULT_FILTERS = { status: 'all', category: '', search: '' };
const STATUSES = ['all', 'unread', 'archived'];

export default function NotificationCenter({
  page: Page,
  audience,
  description,
  searchPlaceholder,
  categories,
  settingsHref = undefined,
}) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const { filters, updateFilters } = useListFilters(DEFAULT_FILTERS);
  const query = useNotificationsQuery({
    status: filters.status,
    category: filters.category || undefined,
    search: filters.search || undefined,
  });
  const { data: unreadCount = 0 } = useUnreadCountQuery();
  const markAllRead = useMarkAllNotificationsReadMutation();
  const notifications = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const isEmpty = notifications.length === 0;
  // The tabs choose a list; only these narrow it.
  const activeCount = [filters.category, filters.search].filter(Boolean).length;
  const statusName = t(`notifications.page.tabs.${filters.status}`, {
    defaultValue: t('notifications.page.tabs.all'),
  });

  return (
    <Page
      title={t('notifications.page.heading')}
      description={description}
      actions={
        <>
          {settingsHref && (
            <TextLink href={settingsHref}>
              {t('notifications.center.settings')}
            </TextLink>
          )}
          {unreadCount > 0 && (
            <ActionButtons
              actions={[
                {
                  id: 'readAll',
                  label: t('notifications.actions.markAllAsRead'),
                  isRunning: markAllRead.isPending,
                  run: () =>
                    runAction({
                      perform: () => markAllRead.mutateAsync(),
                      errorMessage: t('notifications.actions.error'),
                    }),
                },
              ]}
            />
          )}
        </>
      }
    >
      <ScrollTabs
        label={t('notifications.page.tabs.ariaLabel')}
        tabs={STATUSES.map((status) => ({
          id: status,
          label: t(`notifications.page.tabs.${status}`),
        }))}
        activeTab={filters.status}
        onChange={(status) => updateFilters({ status })}
      />
      <ListFilters
        search={
          <SearchField
            label={t('notifications.center.searchLabel')}
            placeholder={searchPlaceholder}
            value={filters.search}
            onSearch={(search) => updateFilters({ search })}
          />
        }
        activeCount={activeCount}
        onClear={() => updateFilters({ category: '', search: '' })}
      >
        <FilterSelect
          label={t('notifications.center.categoryLabel')}
          allLabel={t('notifications.center.categoryAll')}
          options={categories.map((category) => ({
            value: category,
            label: t(`notifications.categories.${category}`),
          }))}
          value={filters.category}
          onChange={(category) => updateFilters({ category })}
        />
      </ListFilters>

      <Panel
        title={statusName}
        isLoading={query.isPending}
        isError={query.isError && isEmpty}
        onRetry={query.refetch}
        isFlush={!isEmpty}
      >
        {isEmpty ? (
          <EmptyState
            title={t('notifications.page.emptyTitle')}
            description={t(
              activeCount > 0
                ? 'notifications.page.emptyDescription'
                : 'notifications.dropdown.emptyDescription',
            )}
          />
        ) : (
          <>
            <NotificationList
              notifications={notifications}
              audience={audience}
            />
            <ListFooter query={query} count={notifications.length} />
          </>
        )}
      </Panel>
    </Page>
  );
}

NotificationCenter.propTypes = {
  // The workspace's own page frame.
  page: PropTypes.elementType.isRequired,
  audience: PropTypes.oneOf(['customer', 'partner', 'employee', 'manager'])
    .isRequired,
  description: PropTypes.string.isRequired,
  searchPlaceholder: PropTypes.string.isRequired,
  // What this person's notifications can be about.
  categories: PropTypes.arrayOf(PropTypes.string).isRequired,
  // Where they choose which of these they get.
  settingsHref: PropTypes.string,
};
