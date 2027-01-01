/**
 * DecisionHistoryContent — `/:locale/moderator/history`. Every decision
 * about a listing, a company or a review: what was decided, by whom, when
 * and why. Read from the audit log, which nobody can edit.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import DateRangeField from '../../../../components/workspace/DateRangeField.jsx';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import useWorkspaceFormat, {
  EMPTY_VALUE,
} from '../../../../hooks/useWorkspaceFormat.js';
import { StaffPage } from '../../../admin/index.js';
import { DECISIONS, SUBJECTS } from '../../constants/decisions.js';
import useModerationDecisionsQuery from '../../queries/useModerationDecisionsQuery.js';
import DecisionResult from '../shared/DecisionResult.jsx';
import DecisionSubject from '../shared/DecisionSubject.jsx';
import NameCell from '../shared/NameCell.jsx';

const PREFIX = 'moderator.history';
const OWN_ONLY = 'true';
const DEFAULT_FILTERS = {
  subject: '',
  decision: '',
  isOwn: '',
  dateFrom: '',
  dateTo: '',
};

export default function DecisionHistoryContent() {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const query = useModerationDecisionsQuery(filters);
  const decisions = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const options = (values, prefix) =>
    values.map((value) => ({ value, label: t(`${prefix}.${value}`) }));

  const columns = [
    {
      key: 'time',
      header: t(`${PREFIX}.table.time`),
      render: (decision) => formatDateTime(decision.created_at),
    },
    {
      key: 'record',
      header: t(`${PREFIX}.table.record`),
      render: (decision) => (
        <NameCell detail={t(`${PREFIX}.subjectOne.${decision.subject}`)}>
          <DecisionSubject decision={decision} />
        </NameCell>
      ),
    },
    {
      key: 'decision',
      header: t('moderator.common.decision'),
      render: (decision) => <DecisionResult decision={decision} />,
    },
    {
      key: 'notes',
      header: t(`${PREFIX}.table.notes`),
      render: ({ notes }) => notes ?? EMPTY_VALUE,
    },
    {
      key: 'actor',
      header: t(`${PREFIX}.table.actor`),
      render: (decision) =>
        decision.actor_name ?? t('admin.auditLogs.systemActor'),
    },
  ];

  return (
    <StaffPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <ListFilters activeCount={activeCount} onClear={clearFilters}>
        <FilterSelect
          label={t(`${PREFIX}.table.subject`)}
          allLabel={t(`${PREFIX}.allSubjects`)}
          options={options(Object.values(SUBJECTS), `${PREFIX}.subject`)}
          value={filters.subject}
          onChange={(subject) => updateFilters({ subject })}
        />
        <FilterSelect
          label={t('moderator.common.decision')}
          allLabel={t('moderator.common.allDecisions')}
          options={options(DECISIONS, `${PREFIX}.result`)}
          value={filters.decision}
          onChange={(decision) => updateFilters({ decision })}
        />
        <FilterSelect
          label={t(`${PREFIX}.table.actor`)}
          allLabel={t(`${PREFIX}.everyone`)}
          options={[{ value: OWN_ONLY, label: t(`${PREFIX}.onlyMine`) }]}
          value={filters.isOwn}
          onChange={(isOwn) => updateFilters({ isOwn })}
        />
        <DateRangeField
          label={t('workspace.period.dates')}
          from={filters.dateFrom}
          to={filters.dateTo}
          onChange={({ from, to }) =>
            updateFilters({ dateFrom: from ?? '', dateTo: to })
          }
        />
      </ListFilters>

      <RecordTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={decisions}
        query={query}
        emptyTitle={t('moderator.record.noHistory')}
        emptyDescription={
          activeCount > 0 ? t(`${PREFIX}.emptyNote`) : undefined
        }
      />
    </StaffPage>
  );
}
