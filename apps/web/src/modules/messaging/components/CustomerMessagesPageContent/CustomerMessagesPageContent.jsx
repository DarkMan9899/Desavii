/** `/:locale/account/messages` — a traveller's conversations with companies. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import useCustomerConversationSubject from '../../hooks/useCustomerConversationSubject.js';
import MessagingPageContent from '../MessagingPageContent/MessagingPageContent.jsx';

export default function CustomerMessagesPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const accountPath = `/${locale}/account`;

  return (
    <MessagingPageContent
      variant="workspace"
      summary={t('messaging.page.customerDescription')}
      breadcrumbs={[
        { label: t('account.nav.dashboard'), href: accountPath },
        {
          label: t('messaging.page.heading'),
          href: `${accountPath}/messages`,
        },
      ]}
      describeSubject={useCustomerConversationSubject()}
    />
  );
}
