/**
 * AdminMarketplaceConfigPageContent — `/:locale/admin/marketplace-config`.
 * The lists every listing chooses from: categories, amenities, pricing
 * models and places. A role without `marketplace.configure` reads them.
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useAdminTab from '../../hooks/useAdminTab.js';
import AdminPage from '../shared/AdminPage.jsx';
import AdminTabs from '../shared/AdminTabs.jsx';
import {
  AmenitiesTab,
  CategoriesTab,
  CitiesTab,
  CountriesTab,
  PricingModelsTab,
  RegionsTab,
} from './ConfigTabs.jsx';

const TABS = {
  categories: CategoriesTab,
  amenities: AmenitiesTab,
  pricingModels: PricingModelsTab,
  countries: CountriesTab,
  regions: RegionsTab,
  cities: CitiesTab,
};
const TAB_IDS = Object.keys(TABS);

export default function AdminMarketplaceConfigPageContent() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const canWrite = permissions.includes('marketplace.configure');
  const [activeTab, setActiveTab] = useAdminTab(TAB_IDS);

  return (
    <AdminPage
      title={t('admin.marketplaceConfig.heading')}
      description={t('admin.marketplaceConfig.description')}
    >
      <AdminTabs
        label={t('admin.marketplaceConfig.heading')}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={TAB_IDS.map((id) => {
          const Tab = TABS[id];
          return {
            id,
            label: t(`admin.marketplaceConfig.tabs.${id}`),
            panel: <Tab canWrite={canWrite} />,
          };
        })}
      />
    </AdminPage>
  );
}
