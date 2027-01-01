/** Who works in the company, in which role, and how to write to them. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';

export default function ColleaguesPanel({ query }) {
  const { t } = useTranslation();

  const columns = [
    {
      key: 'name',
      header: t('partner.staff.table.name'),
      render: ({ first_name: first, last_name: last }) => `${first} ${last}`,
    },
    {
      key: 'role',
      header: t('partner.staff.table.role'),
      render: ({ role }) => t(`partner.staff.roles.${role}`),
    },
    {
      key: 'email',
      header: t('partner.staff.table.email'),
      render: ({ email }) => (
        <TextLink href={`mailto:${email}`}>{email}</TextLink>
      ),
    },
  ];

  return (
    <Panel title={t('employee.company.colleagues')} isFlush>
      <RecordTable
        caption={t('employee.company.colleagues')}
        columns={columns}
        rows={query.data ?? []}
        query={query}
        emptyTitle={t('employee.company.noColleagues')}
        isFramed={false}
      />
    </Panel>
  );
}

ColleaguesPanel.propTypes = {
  // What React Query returned for the company's staff.
  query: PropTypes.shape({
    data: PropTypes.arrayOf(PropTypes.shape({ email: PropTypes.string })),
  }).isRequired,
};
