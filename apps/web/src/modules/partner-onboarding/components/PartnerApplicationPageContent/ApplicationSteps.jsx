/** What happens between the application and the first listing. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import styles from './ApplicationSteps.module.scss';

const PREFIX = 'partnerOnboarding.steps';
const STEPS = ['apply', 'review', 'start'];

export default function ApplicationSteps({ current }) {
  const { t } = useTranslation();

  return (
    <Panel title={t(`${PREFIX}.title`)}>
      <ol className={styles.steps}>
        {STEPS.map((step) => (
          <li
            key={step}
            className={styles.step}
            aria-current={step === current ? 'step' : undefined}
          >
            <p className={styles.name}>{t(`${PREFIX}.${step}.title`)}</p>
            <p className={styles.text}>{t(`${PREFIX}.${step}.text`)}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

ApplicationSteps.propTypes = {
  current: PropTypes.oneOf(STEPS).isRequired,
};
