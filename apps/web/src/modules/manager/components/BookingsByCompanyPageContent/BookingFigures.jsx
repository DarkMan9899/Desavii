/** What the filters left: by company, by status, by listing and by currency. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import BarList from '../../../../components/workspace/BarList.jsx';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import PanelPair from '../../../../components/workspace/PanelPair.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { statusLabelKey } from '../../../../utils/recordStatus.js';
import { usePartnerHref } from '../../../partner/index.js';

const PREFIX = 'manager.bookingsByCompany';
// The rows came with the page, which shows its own loading and failure.
const LOADED = {};

export default function BookingFigures({ figures, isUpdating }) {
  const { t } = useTranslation();
  const { formatAmount, formatNumber } = useWorkspaceFormat();
  const managerHref = usePartnerHref();
  const { partnerships } = usePartnerContext();
  const {
    total,
    by_company: byCompany,
    bookings_by_status: byStatus,
    by_listing: byListing,
    booking_value_by_currency: byCurrency,
  } = figures;
  const empty = total === 0 ? t(`${PREFIX}.empty`) : undefined;
  const companyName = (partnerId) =>
    partnerships.find(({ partner_id: id }) => id === partnerId)?.display_name;

  return (
    <DashboardSection
      title={t(`${PREFIX}.total`, { value: formatNumber(total) })}
      isUpdating={isUpdating}
    >
      <PanelPair>
        <Panel
          title={t(`${PREFIX}.byCompany.heading`)}
          description={t(`${PREFIX}.byCompany.description`)}
          emptyText={empty}
        >
          <BarList
            rows={byCompany.map((company) => ({
              key: String(company.partner_id),
              name: `${company.display_name} · ${t(
                `${PREFIX}.byCompany.accepted`,
                { value: formatNumber(company.accepted_booking_count) },
              )}`,
              value: company.booking_count,
            }))}
          />
        </Panel>
        <Panel title={t(`${PREFIX}.byStatus`)} emptyText={empty}>
          <BarList
            rows={byStatus.map((status) => ({
              key: status.status_code,
              name: t(statusLabelKey('booking', status.status_code)),
              value: status.total,
            }))}
          />
        </Panel>
      </PanelPair>
      <Panel
        title={t(`${PREFIX}.byListing.heading`)}
        description={t(`${PREFIX}.byListing.description`)}
        emptyText={empty}
        isFlush={total > 0}
      >
        <RecordTable
          caption={t(`${PREFIX}.byListing.heading`)}
          columns={[
            {
              key: 'listing',
              header: t(`${PREFIX}.byListing.listing`),
              render: (row) => (
                <TextLink href={managerHref(`listings/${row.listing_id}`)}>
                  {row.title ??
                    t('workspace.common.recordNumber', { id: row.listing_id })}
                </TextLink>
              ),
            },
            {
              key: 'company',
              header: t(`${PREFIX}.byListing.company`),
              render: (row) => companyName(row.partner_id),
            },
            {
              key: 'bookings',
              header: t(`${PREFIX}.byListing.bookings`),
              align: 'right',
              render: (row) => formatNumber(row.booking_count),
            },
          ]}
          rows={byListing}
          query={LOADED}
          rowKey="listing_id"
          emptyTitle={t(`${PREFIX}.empty`)}
          isFramed={false}
        />
      </Panel>
      <Panel
        title={t(`${PREFIX}.value.heading`)}
        description={t(`${PREFIX}.value.description`)}
        emptyText={
          byCurrency.length === 0 ? t(`${PREFIX}.value.empty`) : undefined
        }
        isFlush={byCurrency.length > 0}
      >
        <RecordTable
          caption={t(`${PREFIX}.value.heading`)}
          columns={[
            {
              key: 'currency',
              header: t(`${PREFIX}.value.currency`),
              render: (row) => row.currency_code,
            },
            {
              key: 'total',
              header: t(`${PREFIX}.value.total`),
              align: 'right',
              render: (row) => formatAmount(row.total, row.currency_code),
            },
            {
              key: 'average',
              header: t(`${PREFIX}.value.average`),
              align: 'right',
              render: (row) => formatAmount(row.average, row.currency_code),
            },
            {
              key: 'bookings',
              header: t(`${PREFIX}.value.bookings`),
              align: 'right',
              render: (row) => formatNumber(row.sample_size),
            },
          ]}
          rows={byCurrency}
          query={LOADED}
          rowKey="currency_code"
          emptyTitle={t(`${PREFIX}.value.empty`)}
          isFramed={false}
        />
      </Panel>
    </DashboardSection>
  );
}

BookingFigures.propTypes = {
  figures: PropTypes.shape({
    total: PropTypes.number.isRequired,
    by_company: PropTypes.arrayOf(
      PropTypes.shape({
        partner_id: PropTypes.number.isRequired,
        display_name: PropTypes.string.isRequired,
        booking_count: PropTypes.number.isRequired,
        accepted_booking_count: PropTypes.number.isRequired,
      }),
    ).isRequired,
    bookings_by_status: PropTypes.arrayOf(
      PropTypes.shape({
        status_code: PropTypes.string.isRequired,
        total: PropTypes.number.isRequired,
      }),
    ).isRequired,
    by_listing: PropTypes.arrayOf(
      PropTypes.shape({
        listing_id: PropTypes.number.isRequired,
        partner_id: PropTypes.number.isRequired,
        title: PropTypes.string,
        booking_count: PropTypes.number.isRequired,
      }),
    ).isRequired,
    booking_value_by_currency: PropTypes.arrayOf(
      PropTypes.shape({
        currency_code: PropTypes.string.isRequired,
        total: PropTypes.number.isRequired,
        average: PropTypes.number.isRequired,
        sample_size: PropTypes.number.isRequired,
      }),
    ).isRequired,
  }).isRequired,
  // Figures for the filters chosen just now are on their way.
  isUpdating: PropTypes.bool.isRequired,
};
