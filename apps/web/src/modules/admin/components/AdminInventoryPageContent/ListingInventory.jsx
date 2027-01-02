/**
 * One listing's availability: choose the unit and the first day, then see
 * what takes its places. Each tab asks only for its own records.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Button, Card } from '@desavii/ui/components/primitives';
import { EmptyState } from '@desavii/ui/components/feedback-overlays';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  addBusinessDays,
  getBusinessToday,
} from '../../../../utils/businessDate.js';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
} from '../../../../utils/apiErrorFeedback.js';
import {
  getLocalizedTranslation,
  useListingBookableUnitsQuery,
  useListingQuery,
} from '../../../listings/index.js';
import useAdminTab from '../../hooks/useAdminTab.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import { unitName, unitTimeWindow } from '../../utils/bookableUnits.js';
import AdminDateField from '../shared/AdminDateField.jsx';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTabs from '../shared/AdminTabs.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import BlocksTable from './BlocksTable.jsx';
import BreakdownTable from './BreakdownTable.jsx';
import ConnectionsTable from './ConnectionsTable.jsx';
import ExternalReservationsTable from './ExternalReservationsTable.jsx';
import HoldsTable from './HoldsTable.jsx';
import LedgerTable from './LedgerTable.jsx';
import styles from './ListingInventory.module.scss';

const WINDOW_DAYS = 14;
const HEADING_LEVEL = 2;
const TAB_IDS = [
  'breakdown',
  'holds',
  'ledger',
  'blocks',
  'external',
  'connections',
];

/**
 * Whoever may browse listings sees every one of them; another role sees
 * what the public site shows, that is published listings only.
 */
function useInspectedListing(listingId) {
  const { permissions } = useAuth();
  const canBrowse = permissions.includes('listing.moderate');
  const anyListing = useAdminListingDetailQuery(canBrowse ? listingId : null);
  const publishedListing = useListingQuery(canBrowse ? null : listingId);
  return { canBrowse, query: canBrowse ? anyListing : publishedListing };
}

export default function ListingInventory({ listingId }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { canBrowse, query } = useInspectedListing(listingId);
  const listing = query.data;
  const unitsQuery = useListingBookableUnitsQuery(listingId);
  const units = unitsQuery.data ?? [];
  const [chosenUnitId, setChosenUnitId] = useState(null);
  const [from, setFrom] = useState(getBusinessToday);
  // The public listing does not say whose it is, so there are no
  // connections to ask for.
  const tabIds = TAB_IDS.filter(
    (id) => id !== 'connections' || Boolean(listing?.partner_id),
  );
  const [activeTab, setActiveTab] = useAdminTab(tabIds);

  if (!listing) {
    const isMissing =
      query.isError &&
      getApiErrorKind(query.error) === API_ERROR_KINDS.NOT_FOUND;
    return isMissing ? (
      <Card padding="lg">
        <EmptyState
          title={t('admin.inventory.notFound.title')}
          description={t(
            canBrowse
              ? 'admin.inventory.notFound.description'
              : 'admin.inventory.notFound.publishedOnly',
          )}
          headingLevel={HEADING_LEVEL}
        />
      </Card>
    ) : (
      <AdminDetailState
        query={query}
        errorTitle={t('workspace.common.loadError')}
      />
    );
  }

  const unit = units.find(({ id }) => id === chosenUnitId) ?? units[0];
  const timeWindow = unit && unitTimeWindow(unit);
  const period = {
    unitId: unit?.id,
    from,
    to: addBusinessDays(from, WINDOW_DAYS - 1),
  };
  const title =
    getLocalizedTranslation(listing.translations, locale)?.title ??
    listing.slug;
  const panelById = {
    breakdown: <BreakdownTable period={period} />,
    holds: <HoldsTable period={period} />,
    ledger: <LedgerTable period={period} />,
    blocks: <BlocksTable listingId={listingId} unitId={unit?.id} />,
    external: (
      <ExternalReservationsTable listingId={listingId} unitId={unit?.id} />
    ),
    connections: <ConnectionsTable partnerId={listing.partner_id} />,
  };

  return (
    <AdminPanel
      title={title}
      actions={
        canBrowse && (
          <RecordLink kind="listing" id={listingId}>
            {t('admin.inventory.viewListingAction')}
          </RecordLink>
        )
      }
      isLoading={unitsQuery.isPending}
      isError={unitsQuery.isError}
      onRetry={unitsQuery.refetch}
      emptyText={unit ? undefined : t('admin.inventory.noUnits.description')}
    >
      {unit && (
        <>
          <p className={styles.context}>
            {timeWindow
              ? t('admin.inventory.unitContext.timeSlot', timeWindow)
              : t('admin.inventory.unitContext.dateOnly')}
          </p>
          <div className={styles.controls}>
            <AdminDateField
              label={t('admin.inventory.fromLabel', { days: WINDOW_DAYS })}
              value={from}
              onChange={setFrom}
            />
            {units.length > 1 && (
              <fieldset className={styles.group}>
                <legend className={styles.label}>
                  {t('partner.calendar.resourceLabel')}
                </legend>
                <div className={styles.units}>
                  {units.map((option) => (
                    <Button
                      key={option.id}
                      variant={option.id === unit.id ? 'primary' : 'secondary'}
                      size="sm"
                      ariaPressed={option.id === unit.id}
                      onClick={() => setChosenUnitId(option.id)}
                    >
                      {unitName(t, option)}
                    </Button>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
          <AdminTabs
            label={t('admin.inventory.detailTabsLabel')}
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={tabIds.map((id) => ({
              id,
              label: t(`admin.inventory.${id}.tabLabel`),
              panel: panelById[id],
            }))}
          />
        </>
      )}
    </AdminPanel>
  );
}

ListingInventory.propTypes = { listingId: PropTypes.number.isRequired };
