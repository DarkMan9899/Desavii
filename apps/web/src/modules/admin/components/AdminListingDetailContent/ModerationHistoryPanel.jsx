/**
 * What happened to a listing in moderation: every submission and decision,
 * from the audit history (the listing itself keeps only its latest reason).
 *
 * A moderator reads it through the listing's own scoped endpoint, a role
 * that holds only `audit.view` through the general audit history. Both
 * hooks are declared, one is enabled, so one request is made. The general
 * endpoint filters by one action at a time, so the two actions that matter
 * here are picked out after loading.
 */

import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminAuditLogsQuery } from '../../queries/useAdminAuditLogsQuery.js';
import { useListingModerationHistoryQuery } from '../../queries/useListingModerationHistoryQuery.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import StatusChange from '../shared/StatusChange.jsx';
import Timeline from '../shared/Timeline.jsx';

const DECISION = 'listing.moderation_status_changed';
const SUBMISSION = 'listing.submitted_for_review';

export default function ModerationHistoryPanel({
  listingId,
  canModerate = false,
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const scopedQuery = useListingModerationHistoryQuery(listingId, {
    enabled: canModerate,
  });
  const generalQuery = useAdminAuditLogsQuery({
    targetType: 'listing',
    targetId: listingId,
    enabled: !canModerate,
  });
  const query = canModerate ? scopedQuery : generalQuery;

  const entries = useMemo(
    () =>
      (query.data?.pages.flatMap((page) => page.results) ?? []).filter(
        ({ action }) => action === DECISION || action === SUBMISSION,
      ),
    [query.data],
  );

  function renderTitle(entry) {
    if (entry.action === SUBMISSION) {
      return (
        <>
          {t('admin.listingDetail.history.submittedForReview')}
          <StatusChange
            kind="listing"
            from={entry.before_snapshot?.statusCode}
            to={entry.after_snapshot?.statusCode}
          />
        </>
      );
    }
    return (
      <StatusChange
        kind="listingModeration"
        from={entry.before_snapshot?.moderationStatusCode}
        to={entry.after_snapshot?.moderationStatusCode}
      />
    );
  }

  return (
    <AdminPanel
      title={t('admin.listingDetail.history.heading')}
      isLoading={query.isPending}
      isError={query.isError && entries.length === 0}
      onRetry={query.refetch}
      emptyText={
        entries.length === 0 && !query.hasNextPage
          ? t('admin.listingDetail.history.empty')
          : undefined
      }
    >
      <Stack gap="4">
        <Timeline
          entries={entries.map((entry) => ({
            id: entry.id,
            title: renderTitle(entry),
            time: formatDateTime(entry.created_at),
            actor: entry.actor_name || t('admin.auditLogs.systemActor'),
            note: entry.after_snapshot?.notes,
          }))}
        />
        {query.hasNextPage && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => query.fetchNextPage()}
            loading={query.isFetchingNextPage}
          >
            {t('workspace.common.loadMore')}
          </Button>
        )}
      </Stack>
    </AdminPanel>
  );
}

ModerationHistoryPanel.propTypes = {
  listingId: PropTypes.number.isRequired,
  canModerate: PropTypes.bool,
};
