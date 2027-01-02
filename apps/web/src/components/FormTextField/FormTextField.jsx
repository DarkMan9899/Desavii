/**
 * One text field of a react-hook-form form: its label, its limit and its
 * own check, with whatever is wrong shown under it.
 */

import PropTypes from 'prop-types';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';

export default function FormTextField({
  control,
  name,
  limit,
  validate = undefined,
  ...inputProps
}) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({
    name,
    control,
    rules: {
      validate,
      maxLength: {
        value: limit,
        message: t('apiErrors.issues.tooLong', { maximum: limit }),
      },
    },
  });

  return (
    <Input
      error={fieldState.error?.message}
      // eslint-disable-next-line react/jsx-props-no-spreading -- label, type and hint are the Input's own
      {...inputProps}
      // eslint-disable-next-line react/jsx-props-no-spreading -- react-hook-form's field
      {...field}
    />
  );
}

FormTextField.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- react-hook-form's own object
  control: PropTypes.object.isRequired,
  name: PropTypes.string.isRequired,
  // The most characters the server accepts.
  limit: PropTypes.number.isRequired,
  // Returns `true` or what is wrong.
  validate: PropTypes.func,
};
