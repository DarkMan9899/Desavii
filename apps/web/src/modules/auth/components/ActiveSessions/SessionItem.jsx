/** SessionItem — one device the user is signed in on. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge, Button } from '@desavii/ui/components/primitives';
import { createDateFormatter } from '@desavii/ui/utils/dateFormat';
import { describeDevice } from '../../utils/describeDevice.js';
import styles from './ActiveSessions.module.scss';

export default function SessionItem({ session, isEnding, onEnd }) {
  const { t, i18n } = useTranslation();
  const device = describeDevice(session.user_agent);
  const name = device
    ? t('auth.sessions.device', device)
    : t('auth.sessions.unknownDevice');
  const lastUsed = createDateFormatter(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(session.last_used_at));

  return (
    <li className={styles.item}>
      <div>
        <p className={styles.device}>
          {name}
          {session.is_current && (
            <Badge
              variant="info"
              size="sm"
              label={t('auth.sessions.current')}
            />
          )}
        </p>
        <p className={styles.lastUsed}>
          {t('auth.sessions.lastUsed', { date: lastUsed })}
        </p>
      </div>
      {!session.is_current && (
        <Button
          variant="secondary"
          size="sm"
          loading={isEnding}
          ariaLabel={t('auth.sessions.endNamed', { device: name })}
          onClick={() => onEnd(session.id)}
        >
          {t('auth.sessions.end')}
        </Button>
      )}
    </li>
  );
}

SessionItem.propTypes = {
  session: PropTypes.shape({
    id: PropTypes.string.isRequired,
    is_current: PropTypes.bool.isRequired,
    user_agent: PropTypes.string,
    last_used_at: PropTypes.string.isRequired,
  }).isRequired,
  isEnding: PropTypes.bool.isRequired,
  onEnd: PropTypes.func.isRequired,
};
