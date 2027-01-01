/**
 * AdminInventoryPageContent — `/:locale/admin/inventory`. Why a date is or
 * is not available. Without a listing the page shows what needs attention
 * across every company: calendar connections and unresolved conflicts.
 * With one (`?listingId=`) it shows that listing's availability instead.
 */

import { useTranslation } from 'react-i18next';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import AdminPage from '../shared/AdminPage.jsx';
import ConflictsOverviewPanel from './ConflictsOverviewPanel.jsx';
import ConnectionsOverviewPanel from './ConnectionsOverviewPanel.jsx';
import ListingInventory from './ListingInventory.jsx';
import ListingLookup from './ListingLookup.jsx';

const DEFAULT_FILTERS = { listingId: '', connectionStatus: '' };

export default function AdminInventoryPageContent() {
  const { t } = useTranslation();
  const { filters, updateFilters } = useAdminListFilters(DEFAULT_FILTERS);
  const listingId = Number(filters.listingId) || null;
  const openListing = (id) =>
    updateFilters({ listingId: id ? String(id) : '' });

  return (
    <AdminPage
      title={t('admin.inventory.heading')}
      description={t('admin.inventory.description')}
    >
      <ListingLookup listingId={listingId} onOpen={openListing} />
      {listingId ? (
        <ListingInventory key={listingId} listingId={listingId} />
      ) : (
        <>
          <ConflictsOverviewPanel />
          <ConnectionsOverviewPanel
            status={filters.connectionStatus}
            onStatusChange={(connectionStatus) =>
              updateFilters({ connectionStatus })
            }
          />
        </>
      )}
    </AdminPage>
  );
}
