/**
 * ActiveSessions — the devices the user is signed in on, each of which can
 * be signed out, and a sign-out everywhere. A session left behind by a
 * sign-out that never reached the server shows up here too.
 */

import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import { Stack } from '@desavii/ui/components/layout';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { useConfirm } from '../../../../contexts/ConfirmContext.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import { useEndSessionMutation } from '../../mutations/useEndSessionMutation.js';
import { useSessionsQuery } from '../../queries/useSessionsQuery.js';
import SessionItem from './SessionItem.jsx';
import text from '../../styles/text.module.scss';
import styles from './ActiveSessions.module.scss';

const LOADING_LINES = 3;

export default function ActiveSessions() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { showToast } = useToast();
  const { logoutAll } = useAuth();
  const sessionsQuery = useSessionsQuery();
  const endSession = useEndSessionMutation();

  async function handleEnd(sessionId) {
    try {
      await endSession.mutateAsync(sessionId);
      showToast(t('auth.sessions.ended'), { variant: 'success' });
    } catch {
      showToast(t('auth.sessions.endFailed'), { variant: 'danger' });
    }
  }

  async function handleEndAll() {
    const isConfirmed = await confirm({
      title: t('auth.sessions.endAllTitle'),
      description: t('auth.sessions.endAllMessage'),
      confirmLabel: t('auth.sessions.endAll'),
      variant: 'danger',
    });
    if (isConfirmed) {
      await logoutAll({ navigateAway: () => navigate(`/${locale}`) });
    }
  }

  if (sessionsQuery.isLoading) return <Skeleton count={LOADING_LINES} />;
  if (sessionsQuery.isError) {
    return (
      <ErrorState
        title={t('auth.sessions.loadFailed')}
        retryLabel={t('auth.sessions.retry')}
        onRetry={() => sessionsQuery.refetch()}
      />
    );
  }

  return (
    <Stack gap="4">
      <p className={text.text}>{t('auth.sessions.description')}</p>
      <ul className={styles.list}>
        {sessionsQuery.data.map((session) => (
          <SessionItem
            key={session.id}
            session={session}
            isEnding={
              endSession.isPending && endSession.variables === session.id
            }
            onEnd={(id) => handleEnd(id)}
          />
        ))}
      </ul>
      <div>
        <Button variant="secondary" onClick={() => handleEndAll()}>
          {t('auth.sessions.endAll')}
        </Button>
      </div>
    </Stack>
  );
}
