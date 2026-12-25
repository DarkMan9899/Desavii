/**
 * SecondFactorField — one field for the second factor, with a switch
 * between the authenticator app and a recovery code (state:
 * `useSecondFactor`). A single input, not one box per digit: it can be
 * pasted into, filled by the browser (`one-time-code`) and read by a screen
 * reader as one value.
 */

import { forwardRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import { Button } from '@desavii/ui/components/primitives';
import { Stack } from '@desavii/ui/components/layout';

const SecondFactorField = forwardRef(function SecondFactorField(
  { usesAuthenticator, value, error = null, onChange, onToggleMethod },
  ref,
) {
  const { t } = useTranslation();
  const textKey = usesAuthenticator ? 'code' : 'recoveryCode';
  const inputHints = usesAuthenticator
    ? { inputMode: 'numeric', autoComplete: 'one-time-code' }
    : { autoComplete: 'off', autoCapitalize: 'characters', spellCheck: false };

  return (
    <Stack gap="2" align="flex-start">
      <Input
        ref={ref}
        key={textKey}
        name={textKey}
        label={t(`auth.twoFactor.${textKey}`)}
        helperText={error ? undefined : t(`auth.twoFactor.${textKey}Hint`)}
        error={error ?? undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        // Native attributes only (see Input's own header).
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...inputHints}
      />
      <Button variant="ghost" size="sm" onClick={onToggleMethod}>
        {t(
          usesAuthenticator
            ? 'auth.twoFactor.useRecoveryCode'
            : 'auth.twoFactor.useAuthenticator',
        )}
      </Button>
    </Stack>
  );
});

/* eslint-disable react/require-default-props -- inline ES6 defaults above */
SecondFactorField.propTypes = {
  usesAuthenticator: PropTypes.bool.isRequired,
  value: PropTypes.string.isRequired,
  error: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  onToggleMethod: PropTypes.func.isRequired,
};
/* eslint-enable react/require-default-props */

export default SecondFactorField;
