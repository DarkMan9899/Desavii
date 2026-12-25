/**
 * State of a second-factor field: a code from the authenticator app or one
 * of the saved recovery codes. `read()` returns the request fields the API
 * expects, or `null` after marking the field when nothing usable is typed.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const CODE_LENGTH = 6;

export const SECOND_FACTOR_METHOD = Object.freeze({
  AUTHENTICATOR: 'authenticator',
  RECOVERY_CODE: 'recoveryCode',
});

/** Codes are often shown or pasted as "123 456". */
export function toAuthenticatorCode(text) {
  return text.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

export function isAuthenticatorCode(text) {
  return text.length === CODE_LENGTH;
}

export default function useSecondFactor() {
  const { t } = useTranslation();
  const [method, setMethod] = useState(SECOND_FACTOR_METHOD.AUTHENTICATOR);
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const usesAuthenticator = method === SECOND_FACTOR_METHOD.AUTHENTICATOR;

  function handleChange(text) {
    setValue(usesAuthenticator ? toAuthenticatorCode(text) : text);
    setError(null);
  }

  function toggleMethod() {
    setMethod(
      usesAuthenticator
        ? SECOND_FACTOR_METHOD.RECOVERY_CODE
        : SECOND_FACTOR_METHOD.AUTHENTICATOR,
    );
    setValue('');
    setError(null);
  }

  function read() {
    if (usesAuthenticator) {
      if (isAuthenticatorCode(value)) return { code: value };
      setError(t('auth.validation.codeRequired'));
      return null;
    }
    if (value.trim() !== '') return { recovery_code: value.trim() };
    setError(t('auth.validation.recoveryCodeRequired'));
    return null;
  }

  /** A refused code is used up either way, so it is not kept for editing. */
  function reject(message) {
    setValue('');
    setError(message);
  }

  return {
    fieldProps: {
      usesAuthenticator,
      value,
      error,
      onChange: handleChange,
      onToggleMethod: toggleMethod,
    },
    read,
    reject,
  };
}
