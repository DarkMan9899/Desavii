/**
 * SetupCodeForm — before the first authenticator of an account that must
 * have one, the one-time code from the server operator (Phase 1.8 closure):
 * without it, whoever learned the password first could add their own.
 */

import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';
import text from '../../styles/text.module.scss';

export default function SetupCodeForm({
  isPending,
  codeError = null,
  onSubmit,
}) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [code, setCode] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const error = isMissing ? t('auth.validation.setupCodeRequired') : codeError;

  useEffect(() => {
    if (codeError) inputRef.current?.focus();
  }, [codeError]);

  function handleSubmit(event) {
    event.preventDefault();
    const typed = code.trim();
    setIsMissing(typed === '');
    if (typed === '') inputRef.current?.focus();
    else onSubmit(typed);
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="4">
        <p className={text.text}>{t('auth.twoFactor.setupCodeReason')}</p>
        <Input
          ref={inputRef}
          name="setupCode"
          label={t('auth.twoFactor.setupCode')}
          helperText={error ? undefined : t('auth.twoFactor.setupCodeHint')}
          error={error ?? undefined}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setIsMissing(false);
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
        <Button type="submit" fullWidth loading={isPending}>
          {t('auth.twoFactor.setupCodeSubmit')}
        </Button>
      </Stack>
    </form>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
SetupCodeForm.propTypes = {
  isPending: PropTypes.bool.isRequired,
  codeError: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */
