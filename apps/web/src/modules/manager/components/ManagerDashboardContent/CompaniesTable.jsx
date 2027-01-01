/** How each assigned company stands today, one row for each. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useOpenCompany, usePartnerHref } from '../../../partner/index.js';
import { companySummaryShape } from '../shared/companySummaryShape.js';
import CompanyName from '../shared/CompanyName.jsx';

const PREFIX = 'manager.dashboard.portfolio.table';
// The rows came with the section, which shows its own loading and failure.
const LOADED = {};

export default function CompaniesTable({ companies }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const managerHref = usePartnerHref();
  const openCompany = useOpenCompany();
  const { activePartnerId } = usePartnerContext();

  const count = (
    key,
    valueOf,
    show = (company) => formatNumber(valueOf(company)),
  ) => ({ key, header: t(`${PREFIX}.${key}`), align: 'right', render: show });
  // What waits for the manager stands out, unless nothing does.
  const attention = (key, valueOf) =>
    count(key, valueOf, (company) => {
      const value = formatNumber(valueOf(company));
      return valueOf(company) > 0 ? (
        <Badge size="sm" variant="warning" label={value} />
      ) : (
        value
      );
    });

  const columns = [
    {
      key: 'company',
      header: t(`${PREFIX}.company`),
      render: (company) => (
        <CompanyName
          company={company}
          isSelected={company.partner_id === activePartnerId}
          openLabel={t(`${PREFIX}.openCompany`, {
            company: company.display_name,
          })}
          onOpen={() =>
            openCompany(company.partner_id, managerHref('bookings'))
          }
        />
      ),
    },
    attention('pending', ({ bookings }) => bookings.pending),
    count('today', ({ bookings }) => bookings.today),
    count('upcoming', ({ bookings }) => bookings.upcoming),
    attention('attention', ({ listings }) => listings.need_attention),
    count('unavailable', ({ availability }) => availability.unavailable_today),
  ];

  return (
    <Panel title={t(`${PREFIX}.heading`)} isFlush>
      <RecordTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={companies}
        query={LOADED}
        rowKey="partner_id"
        emptyTitle={t('manager.companies.none.title')}
        isFramed={false}
      />
    </Panel>
  );
}

CompaniesTable.propTypes = {
  companies: PropTypes.arrayOf(companySummaryShape).isRequired,
};
