/** The latest conversations of a traveller, on the account's Overview. */

import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useCustomerConversationSubject from '../../hooks/useCustomerConversationSubject.js';
import { useConversationsQuery } from '../../queries/useConversationsQuery.js';
import ConversationListItem from '../ConversationListItem/ConversationListItem.jsx';
import styles from './RecentConversationsPanel.module.scss';

const SHOWN = 3;

export default function RecentConversationsPanel() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const describeSubject = useCustomerConversationSubject();
  const query = useConversationsQuery({ status: 'all', limit: SHOWN });
  const conversations = query.data?.pages[0].results ?? [];
  const isEmpty = conversations.length === 0;
  const listPath = `/${locale}/account/messages`;

  return (
    <Panel
      title={t('dashboard.messages.heading')}
      actions={
        !isEmpty && (
          <TextLink href={listPath}>{t('dashboard.viewAll')}</TextLink>
        )
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={isEmpty ? t('dashboard.messages.empty') : undefined}
      isFlush={!isEmpty}
    >
      <ul className={styles.list}>
        {conversations.map((conversation) => (
          <ConversationListItem
            key={conversation.id}
            conversation={conversation}
            subject={describeSubject(conversation)?.text}
            onClick={() => navigate(`${listPath}/${conversation.id}`)}
          />
        ))}
      </ul>
    </Panel>
  );
}
