/**
 * A page of the customer's own account: its path starts at the account's
 * Overview, which itself has none.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import WorkspacePage from '../workspace/WorkspacePage.jsx';

export default function AccountPage(props) {
  const { t } = useTranslation();
  const { locale } = useParams();
  return (
    <WorkspacePage
      home={{ label: t('account.nav.dashboard'), href: `/${locale}/account` }}
      // eslint-disable-next-line react/jsx-props-no-spreading -- the same page, with the account's home
      {...props}
    />
  );
}
