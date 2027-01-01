/**
 * AdminSettingsPageContent — `/:locale/admin/settings`. System settings and
 * feature flags. Nothing in the product reads either of them yet, and both
 * tabs say so.
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useAdminTab from '../../hooks/useAdminTab.js';
import AdminPage from '../shared/AdminPage.jsx';
import AdminTabs from '../shared/AdminTabs.jsx';
import FeatureFlagsTab from './FeatureFlagsTab.jsx';
import SystemSettingsTab from './SystemSettingsTab.jsx';

const TABS = {
  systemSettings: SystemSettingsTab,
  featureFlags: FeatureFlagsTab,
};
const TAB_IDS = Object.keys(TABS);

export default function AdminSettingsPageContent() {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const canWrite = permissions.includes('settings.manage');
  const [activeTab, setActiveTab] = useAdminTab(TAB_IDS);

  return (
    <AdminPage title={t('admin.settings.heading')}>
      <AdminTabs
        label={t('admin.settings.heading')}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={TAB_IDS.map((id) => {
          const Tab = TABS[id];
          return {
            id,
            label: t(`admin.settings.tabs.${id}`),
            panel: <Tab canWrite={canWrite} />,
          };
        })}
      />
    </AdminPage>
  );
}
