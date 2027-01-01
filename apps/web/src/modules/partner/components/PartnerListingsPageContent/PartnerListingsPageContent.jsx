/**
 * PartnerListingsPageContent — `/:locale/partner/listings`. Everything the
 * company offers: found by name, status or order, each row opening the
 * listing's own page. Creating and changing them is offered only to those
 * who may.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import ListFilters from '../../../../components/workspace/ListFilters.jsx';
import SearchField from '../../../../components/workspace/SearchField.jsx';
import {
  DEFAULT_SORT_KEY,
  SORT_KEYS,
  SORT_OPTION_META,
} from '../../../../constants/sortOptions.js';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useListFilters } from '../../../../hooks/useListFilters.js';
import { statusOptions } from '../../../../utils/recordStatus.js';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import {
  LISTING_STATUS_KEYS,
  useMyListingsQuery,
} from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import ListingsTable from './ListingsTable.jsx';

const PREFIX = 'partner.listings';
const ICON_SIZE = 16;
const DEFAULT_FILTERS = { keyword: '', status: '', sort: DEFAULT_SORT_KEY };

export default function PartnerListingsPageContent() {
  const { t } = useTranslation();
  const workspace = useCompanyWorkspace();
  const { locale } = useParams();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const canManage = usePartnerCapability(PARTNER_CAPABILITIES.MANAGE_LISTINGS);
  const { filters, updateFilters, activeCount, clearFilters } =
    useListFilters(DEFAULT_FILTERS);
  const { keyword } = filters;
  // "Best match" orders nothing until something is searched for.
  const sortKeys = SORT_KEYS.filter(
    (key) => keyword || !SORT_OPTION_META[key].requiresKeyword,
  );
  const sort = sortKeys.includes(filters.sort)
    ? filters.sort
    : DEFAULT_SORT_KEY;
  const query = useMyListingsQuery({
    partnerId: activePartnerId,
    ...filters,
    sort,
    locale,
  });
  const listings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  return (
    <PartnerPage
      title={t(`${workspace}.listings.heading`)}
      description={t(`${workspace}.listings.description`)}
      actions={
        canManage && (
          <Button
            iconLeft={<Plus size={ICON_SIZE} aria-hidden="true" />}
            onClick={() => navigate(partnerHref('listings/new'))}
          >
            {t(`${PREFIX}.create`)}
          </Button>
        )
      }
    >
      <ListFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <SearchField
            label={t(`${PREFIX}.filters.keywordLabel`)}
            placeholder={t(`${PREFIX}.filters.keywordPlaceholder`)}
            value={keyword}
            onSearch={(text) => updateFilters({ keyword: text })}
          />
        }
      >
        <FilterSelect
          label={t(`${PREFIX}.filters.statusLabel`)}
          allLabel={t(`${PREFIX}.filters.statusAll`)}
          options={statusOptions(t, 'listing', LISTING_STATUS_KEYS)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <FilterSelect
          label={t(`${PREFIX}.filters.sortLabel`)}
          options={sortKeys.map((key) => ({
            value: key,
            label: t(`search.filters.sort.${key}`),
          }))}
          value={sort}
          onChange={(key) => updateFilters({ sort: key })}
        />
      </ListFilters>

      <ListingsTable
        listings={listings}
        query={query}
        emptyKey={activeCount > 0 ? 'empty' : 'none'}
        canManage={canManage}
      />
    </PartnerPage>
  );
}
