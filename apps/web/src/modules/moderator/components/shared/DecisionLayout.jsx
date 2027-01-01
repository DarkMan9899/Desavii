/**
 * A record under review: its content, and beside it the decision, which
 * stays in sight while the content scrolls. On a narrow screen the decision
 * follows the content, one press away from the top.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { ArrowDown } from 'lucide-react';
import styles from './DecisionLayout.module.scss';

const DECISION_ID = 'decision';
const ICON_SIZE = 16;

export default function DecisionLayout({ decision, children }) {
  const { t } = useTranslation();

  return (
    <div className={styles.container}>
      <a href={`#${DECISION_ID}`} className={styles.jump}>
        <ArrowDown size={ICON_SIZE} aria-hidden="true" />
        {t('moderator.record.toDecision')}
      </a>
      <div className={styles.columns}>
        <div className={styles.column}>{children}</div>
        <div id={DECISION_ID} tabIndex={-1} className={styles.decision}>
          {decision}
        </div>
      </div>
    </div>
  );
}

DecisionLayout.propTypes = {
  decision: PropTypes.node.isRequired,
  children: PropTypes.node.isRequired,
};
