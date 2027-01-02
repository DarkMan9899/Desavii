/**
 * ModeratorAccountContent — `/:locale/moderator/account`. The person's own
 * password, two-step sign-in, open sessions and notification choices: the
 * settings every account has, without leaving the workspace.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { StaffPage } from '../../../admin/index.js';
import { AccountSettings } from '../../../profile/index.js';

export default function ModeratorAccountContent() {
  const { t } = useTranslation();
  const { locale } = useParams();

  return (
    <StaffPage
      title={t('moderator.nav.account')}
      description={t('moderator.account.description')}
      actions={
        <TextLink href={`/${locale}/account/profile`}>
          {t('moderator.account.profile')}
        </TextLink>
      }
    >
      <AccountSettings />
    </StaffPage>
  );
}
