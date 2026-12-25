/**
 * TwoFactorOverview — whether the second factor is on, and what can be done
 * about it. An account whose role requires it is told so instead of being
 * offered a control the API would refuse.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge, Button } from '@desavii/ui/components/primitives';
import { Stack, Inline } from '@desavii/ui/components/layout';
import { createDateFormatter } from '@desavii/ui/utils/dateFormat';
import { TWO_FACTOR_ACTION } from '../../hooks/useTwoFactorSettingsFlow.js';
import text from '../../styles/text.module.scss';

export default function TwoFactorOverview({ status, onChoose }) {
  const { t, i18n } = useTranslation();
  const isOn = status.is_enabled;

  return (
    <Stack gap="4">
      <div>
        <Badge
          variant={isOn ? 'success' : 'neutral'}
          label={t(`auth.twoFactor.settings.${isOn ? 'on' : 'off'}`)}
        />
      </div>
      <p className={text.text}>{t('auth.twoFactor.settings.description')}</p>
      {isOn && (
        <p className={text.text}>
          {t('auth.twoFactor.settings.since', {
            date: createDateFormatter(i18n.language, {
              dateStyle: 'medium',
            }).format(new Date(status.enabled_at)),
          })}{' '}
          {t('auth.twoFactor.settings.codesLeft', {
            count: status.recovery_codes_remaining,
          })}
          {status.is_mandatory && ` ${t('auth.twoFactor.settings.mandatory')}`}
        </p>
      )}
      <Inline gap="3">
        {!isOn && (
          <Button onClick={() => onChoose(TWO_FACTOR_ACTION.ENABLE)}>
            {t('auth.twoFactor.settings.enable')}
          </Button>
        )}
        {isOn && (
          <>
            <Button
              variant="secondary"
              onClick={() => onChoose(TWO_FACTOR_ACTION.REGENERATE)}
            >
              {t('auth.twoFactor.settings.regenerate')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => onChoose(TWO_FACTOR_ACTION.REPLACE)}
            >
              {t('auth.twoFactor.settings.replace')}
            </Button>
          </>
        )}
        {isOn && !status.is_mandatory && (
          <Button
            variant="ghost"
            onClick={() => onChoose(TWO_FACTOR_ACTION.DISABLE)}
          >
            {t('auth.twoFactor.settings.disable')}
          </Button>
        )}
      </Inline>
    </Stack>
  );
}

TwoFactorOverview.propTypes = {
  status: PropTypes.shape({
    is_enabled: PropTypes.bool.isRequired,
    is_mandatory: PropTypes.bool.isRequired,
    enabled_at: PropTypes.string,
    recovery_codes_remaining: PropTypes.number,
  }).isRequired,
  onChoose: PropTypes.func.isRequired,
};
