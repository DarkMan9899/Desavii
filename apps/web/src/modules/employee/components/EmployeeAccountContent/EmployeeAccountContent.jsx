/**
 * EmployeeAccountContent — `/:locale/employee/account`. The person's own
 * password, two-step sign-in, open sessions and notification choices: the
 * settings every account has, without leaving the workspace.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { PartnerPage } from '../../../partner/index.js';
import { AccountSettings } from '../../../profile/index.js';

export default function EmployeeAccountContent() {
  const { t } = useTranslation();
  const { locale } = useParams();

  return (
    <PartnerPage
      title={t('employee.nav.account')}
      description={t('employee.account.description')}
      actions={
        <TextLink href={`/${locale}/account/profile`}>
          {t('employee.account.profile')}
        </TextLink>
      }
    >
      <AccountSettings />
    </PartnerPage>
  );
}
