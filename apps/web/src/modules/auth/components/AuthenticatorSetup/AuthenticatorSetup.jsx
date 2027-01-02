/**
 * AuthenticatorSetup — connects an authenticator app: scan the QR code, or
 * type the key (the only way for someone setting it up on the phone they
 * are using, besides the app link), then prove it works with one code.
 * Shared by the login page's enrollment step and the account settings.
 */

import { lazy, Suspense, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import { Stack, Inline } from '@desavii/ui/components/layout';
import {
  isAuthenticatorCode,
  toAuthenticatorCode,
} from '../../hooks/useSecondFactor.js';
import CopyButton from '../../../../components/CopyButton/CopyButton.jsx';
import text from '../../styles/text.module.scss';
import styles from './AuthenticatorSetup.module.scss';

const AuthenticatorQrCode = lazy(() => import('./AuthenticatorQrCode.jsx'));

const KEY_GROUP = /.{1,4}/g;

export default function AuthenticatorSetup({
  secret,
  otpauthUri,
  isPending,
  codeError = null,
  onConfirm,
}) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [code, setCode] = useState('');
  const [isIncomplete, setIsIncomplete] = useState(false);
  const error = isIncomplete ? t('auth.validation.codeRequired') : codeError;

  async function handleSubmit(event) {
    event.preventDefault();
    setIsIncomplete(!isAuthenticatorCode(code));
    if (isAuthenticatorCode(code)) {
      const isAccepted = await onConfirm(code);
      if (isAccepted) return;
      setCode('');
    }
    inputRef.current?.focus();
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        <h3 className={styles.heading}>{t('auth.twoFactor.scanHeading')}</h3>
        <p className={text.text}>{t('auth.twoFactor.scanHint')}</p>
        <Suspense fallback={<Skeleton variant="rect" className={styles.qr} />}>
          <AuthenticatorQrCode
            value={otpauthUri}
            title={t('auth.twoFactor.qrLabel')}
            className={styles.qr}
          />
        </Suspense>
        <p className={text.text}>{t('auth.twoFactor.manualHint')}</p>
        <Inline gap="3">
          <code className={styles.key}>
            {secret.match(KEY_GROUP).join(' ')}
          </code>
          <CopyButton text={secret} label={t('auth.twoFactor.copyKey')} />
        </Inline>
        <a href={otpauthUri} className={text.link}>
          {t('auth.twoFactor.openApp')}
        </a>
        <Input
          ref={inputRef}
          name="code"
          label={t('auth.twoFactor.code')}
          helperText={error ? undefined : t('auth.twoFactor.codeHint')}
          error={error ?? undefined}
          value={code}
          onChange={(event) => {
            setCode(toAuthenticatorCode(event.target.value));
            setIsIncomplete(false);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          required
        />
        <Button type="submit" fullWidth loading={isPending}>
          {t('auth.twoFactor.confirmSetup')}
        </Button>
      </Stack>
    </form>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 defaults above */
AuthenticatorSetup.propTypes = {
  secret: PropTypes.string.isRequired,
  otpauthUri: PropTypes.string.isRequired,
  isPending: PropTypes.bool.isRequired,
  codeError: PropTypes.string,
  // Resolves to whether the code was accepted.
  onConfirm: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */
