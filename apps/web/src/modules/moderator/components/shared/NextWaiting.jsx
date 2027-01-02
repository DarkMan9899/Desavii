/**
 * The way on after a record: the one that waits longest among the others,
 * or word that nothing else does.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import styles from './NextWaiting.module.scss';

export default function NextWaiting({ query, currentId, hrefOf, nameOf }) {
  const { t } = useTranslation();
  if (!query.data) return null;
  const next = query.data.pages[0].results.find(({ id }) => id !== currentId);

  return (
    <p className={styles.next}>
      {next ? (
        <>
          <span className={styles.label}>{t('moderator.record.next')}</span>
          <TextLink href={hrefOf(next)}>{nameOf(next)}</TextLink>
        </>
      ) : (
        t('moderator.record.noNext')
      )}
    </p>
  );
}

NextWaiting.propTypes = {
  // The queue, the longest waiting first (`constants/queues.js`).
  query: PropTypes.shape({
    data: PropTypes.shape({
      pages: PropTypes.arrayOf(
        PropTypes.shape({ results: PropTypes.arrayOf(PropTypes.shape({})) }),
      ),
    }),
  }).isRequired,
  currentId: PropTypes.number.isRequired,
  hrefOf: PropTypes.func.isRequired,
  nameOf: PropTypes.func.isRequired,
};
