/**
 * RecoveryCodesPanel — shows new recovery codes, once. The API keeps only
 * their hashes, so the way forward opens only after the person says they
 * have saved them.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import CopyButton from '../../../../components/CopyButton/CopyButton.jsx';
import text from '../../styles/text.module.scss';
import styles from './RecoveryCodesPanel.module.scss';

export default function RecoveryCodesPanel({
  codes,
  isPending = false,
  onContinue,
}) {
  const { t } = useTranslation();
  const [isSaved, setIsSaved] = useState(false);

  return (
    <Stack gap="4">
      <p className={text.text}>{t('auth.twoFactor.recoveryHint')}</p>
      <ul
        className={styles.codes}
        aria-label={t('auth.twoFactor.recoveryListLabel')}
      >
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <div>
        <CopyButton
          text={codes.join('\n')}
          label={t('auth.twoFactor.copyCodes')}
        />
      </div>
      <Checkbox
        checked={isSaved}
        onChange={() => setIsSaved((previous) => !previous)}
        label={t('auth.twoFactor.recoverySaved')}
      />
      <Button
        fullWidth
        disabled={!isSaved}
        loading={isPending}
        onClick={onContinue}
      >
        {t('auth.twoFactor.continue')}
      </Button>
    </Stack>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 defaults above */
RecoveryCodesPanel.propTypes = {
  codes: PropTypes.arrayOf(PropTypes.string).isRequired,
  isPending: PropTypes.bool,
  onContinue: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */
