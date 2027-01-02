/**
 * MessagingPageContent — the full `/:locale/{account,partner,admin}/
 * messages(/:conversationId)` page. Role-agnostic (the backend already
 * scopes by participation/`messaging.view_all`), reused across all three
 * route wrappers exactly like `NotificationsPageContent`.
 *
 * Desktop: two-pane layout (`ConversationList` + `ChatWindow`). Mobile:
 * single-pane — the list until a conversation is selected, then the
 * thread, matching the brief's "Responsive mobile layout" requirement.
 * The selected conversation lives in the URL (`:conversationId`), not
 * local-only state, so a thread is directly linkable/bookmarkable and
 * survives a refresh.
 *
 * `variant="workspace"` (Customer Account, Partner Workspace): the page
 * spacing of the pages around it, a height that follows its taller header,
 * and below a laptop a way back from the thread to the list. Admin keeps the
 * default.
 *
 * `breadcrumbs` and `summary`: optional, for the workspaces.
 *
 * `describeSubject(conversation)` names what a conversation is about, as
 * `{text, href}` or `null`; the workspace knows where its records are.
 */

import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { Section } from '@desavii/ui/components/layout';
import { Tabs } from '@desavii/ui/components/navigation';
import { Input } from '@desavii/ui/components/form-controls';
import PageHeader from '../../../../components/PageHeader/PageHeader.jsx';
import ConversationList from '../ConversationList/ConversationList.jsx';
import MessageSearchResults from '../MessageSearchResults/MessageSearchResults.jsx';
import ChatWindow from '../ChatWindow/ChatWindow.jsx';
import styles from './MessagingPageContent.module.scss';

const DEBOUNCE_MS = 300;
const ICON_SIZE = 16;

export default function MessagingPageContent({
  variant = 'default',
  breadcrumbs = [],
  summary = undefined,
  describeSubject = undefined,
}) {
  const { t } = useTranslation();
  const isWorkspace = variant === 'workspace';
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [status, setStatus] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timeout = setTimeout(
      () => setDebouncedSearch(searchInput),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timeout);
  }, [searchInput]);

  const activeConversationId = conversationId
    ? Number(conversationId)
    : undefined;

  const listPath = location.pathname.replace(/\/\d+$/, '');
  const selectConversation = useCallback(
    (id) => navigate(`${listPath}/${id}`),
    [listPath, navigate],
  );

  const tabs = [
    { id: 'all', label: t('messaging.list.tabsAll') },
    { id: 'archived', label: t('messaging.list.tabsArchived') },
  ];

  return (
    <Section spacing={isWorkspace ? 'default' : 'none'}>
      <PageHeader
        title={t('messaging.page.heading')}
        breadcrumbs={breadcrumbs}
        summary={summary}
      />
      <div
        className={[styles.layout, isWorkspace && styles['layout--workspace']]
          .filter(Boolean)
          .join(' ')}
      >
        <div
          className={[
            styles.listPane,
            activeConversationId && styles['listPane--hiddenOnMobile'],
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className={styles.filters}>
            <Tabs
              tabs={tabs}
              activeTabId={status}
              onChange={setStatus}
              ariaLabel={t('messaging.list.tabsAriaLabel')}
            />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('messaging.list.searchPlaceholder')}
              aria-label={t('messaging.list.searchPlaceholder')}
              size="sm"
            />
          </div>
          {debouncedSearch && (
            <MessageSearchResults
              query={debouncedSearch}
              onSelectConversation={selectConversation}
            />
          )}
          <ConversationList
            activeConversationId={activeConversationId}
            onSelectConversation={selectConversation}
            status={status}
            search={debouncedSearch || undefined}
            describeSubject={describeSubject}
          />
        </div>
        <div
          className={[
            styles.chatPane,
            !activeConversationId && styles['chatPane--hiddenOnMobile'],
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {isWorkspace && activeConversationId && (
            <div className={styles.back}>
              <Button
                variant="ghost"
                size="sm"
                iconLeft={<ArrowLeft size={ICON_SIZE} aria-hidden="true" />}
                onClick={() => navigate(listPath)}
              >
                {t('messaging.thread.backToList')}
              </Button>
            </div>
          )}
          {activeConversationId ? (
            <ChatWindow
              conversationId={activeConversationId}
              describeSubject={describeSubject}
              isWorkspace={isWorkspace}
            />
          ) : (
            <p className={styles.selectPrompt}>
              {t('messaging.thread.selectPrompt')}
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

MessagingPageContent.propTypes = {
  variant: PropTypes.oneOf(['default', 'workspace']),
  breadcrumbs: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      href: PropTypes.string.isRequired,
    }),
  ),
  summary: PropTypes.string,
  describeSubject: PropTypes.func,
};
