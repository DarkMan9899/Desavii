/**
 * AdminAiModerationPageContent — `/:locale/admin/ai/moderation`. Recent
 * listings that look like spam or a duplicate, the most suspicious first.
 * It only points at them: a listing is approved or returned on its own
 * page.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminAiModerationQueueQuery } from '../../queries/useAdminAiModerationQueueQuery.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import ListingScoreDrawer from './ListingScoreDrawer.jsx';

const PREFIX = 'admin.aiModeration';

export default function AdminAiModerationPageContent() {
  const { t } = useTranslation();
  const query = useAdminAiModerationQueueQuery();
  const [scored, setScored] = useState(null);

  const describeSignals = (signals) =>
    signals
      .map((code) => t(`${PREFIX}.signals.${code}`, { defaultValue: code }))
      .join(', ');

  const columns = [
    {
      key: 'title',
      header: t(`${PREFIX}.table.title`),
      render: (entry) => (
        <RecordLink kind="listing" id={entry.listing_id}>
          {entry.title}
        </RecordLink>
      ),
    },
    {
      key: 'partner_display_name',
      header: t(`${PREFIX}.table.partner`),
      render: (entry) => (
        <RecordLink kind="partner" id={entry.partner_id}>
          {entry.partner_display_name}
        </RecordLink>
      ),
    },
    {
      key: 'score',
      header: t(`${PREFIX}.table.score`),
      isNoWrap: true,
      render: (entry) => t(`${PREFIX}.scoreValue`, { score: entry.score }),
    },
    {
      key: 'signals',
      header: t(`${PREFIX}.table.signals`),
      render: (entry) =>
        describeSignals(entry.signals) || t(`${PREFIX}.similarTitle`),
    },
    {
      key: 'actions',
      header: '',
      render: (entry) => (
        <ActionButton
          action={{
            label: t(`${PREFIX}.scoreAction`),
            run: () => setScored(entry),
          }}
        />
      ),
    },
  ];

  return (
    <AdminPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <AdminTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={query.data ?? []}
        rowKey="listing_id"
        query={query}
        emptyTitle={t(`${PREFIX}.empty.title`)}
        emptyDescription={t(`${PREFIX}.empty.description`)}
      />
      {scored && (
        <ListingScoreDrawer
          entry={scored}
          describeSignals={describeSignals}
          onClose={() => setScored(null)}
        />
      )}
    </AdminPage>
  );
}
