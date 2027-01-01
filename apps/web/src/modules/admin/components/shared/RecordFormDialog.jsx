/** Adds or changes one small record, field by field. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Input,
  Select,
  Switch,
  Textarea,
} from '@desavii/ui/components/form-controls';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import useSelectTexts from '../../../../hooks/useSelectTexts.js';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
} from '../../../../utils/apiErrorFeedback.js';
import FormDialog from './FormDialog.jsx';
import {
  SWITCHED_ON,
  findProblems,
  toFormValues,
  toPayload,
} from './recordFields.js';

const TEXTAREA_ROWS = 4;

function RecordField({ field, value, error = undefined, isLocked, onChange }) {
  const selectTexts = useSelectTexts();
  const shared = {
    label: field.label,
    helperText: field.helperText,
    required: field.isRequired,
    disabled: isLocked,
    value,
    error,
  };
  const handleInput = (event) => onChange(event.target.value);
  if (field.type === 'switch') {
    return (
      <Switch
        label={field.label}
        checked={value === SWITCHED_ON}
        disabled={isLocked}
        onChange={(event) => onChange(String(event.target.checked))}
      />
    );
  }
  /* eslint-disable react/jsx-props-no-spreading -- the three controls take the same texts and state */
  if (field.type === 'select') {
    return (
      <Select
        {...selectTexts}
        {...shared}
        options={field.options}
        onChange={onChange}
      />
    );
  }
  if (field.type === 'textarea') {
    return <Textarea {...shared} rows={TEXTAREA_ROWS} onChange={handleInput} />;
  }
  return (
    <Input
      {...shared}
      type={field.type ?? 'text'}
      step={field.type === 'number' ? 'any' : undefined}
      onChange={handleInput}
    />
  );
  /* eslint-enable react/jsx-props-no-spreading */
}

export const recordFieldShape = PropTypes.shape({
  name: PropTypes.string.isRequired,
  rowKey: PropTypes.string,
  label: PropTypes.string.isRequired,
  helperText: PropTypes.string,
  type: PropTypes.oneOf(['text', 'textarea', 'number', 'select', 'switch']),
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ),
  isRequired: PropTypes.bool,
  // Chosen once, when the record is added.
  isLocked: PropTypes.bool,
  pattern: PropTypes.instanceOf(RegExp),
  min: PropTypes.number,
  max: PropTypes.number,
  format: PropTypes.func,
  parse: PropTypes.func,
  invalidMessage: PropTypes.string,
});

RecordField.propTypes = {
  field: recordFieldShape.isRequired,
  value: PropTypes.string.isRequired,
  error: PropTypes.string,
  isLocked: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
};

export default function RecordFormDialog({
  title,
  fields,
  row = null,
  successMessage,
  onSave,
  onClose,
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [values, setValues] = useState(() => toFormValues(fields, row));
  const [problems, setProblems] = useState({});
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  function change(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setProblems((current) => ({ ...current, [name]: undefined }));
  }

  const handleSubmit = async () => {
    const found = findProblems(t, fields, values);
    setProblems(found);
    setError(null);
    if (Object.keys(found).length > 0) return;
    setIsSaving(true);
    try {
      await onSave(toPayload(fields, values));
      showToast(successMessage, { variant: 'success' });
      onClose();
    } catch (failure) {
      setError(failure);
      setIsSaving(false);
    }
  };

  return (
    <FormDialog
      onClose={onClose}
      title={title}
      submitLabel={t('common.save')}
      onSubmit={handleSubmit}
      isSending={isSaving}
    >
      {getApiErrorKind(error) === API_ERROR_KINDS.CONFLICT ? (
        <Alert variant="danger" title={t('admin.records.duplicate')} />
      ) : (
        <ApiErrorAlert
          error={error}
          fieldLabels={Object.fromEntries(
            fields.map(({ name, label }) => [name, label]),
          )}
        />
      )}
      {fields.map((field) => (
        <RecordField
          key={field.name}
          field={field}
          value={values[field.name]}
          error={problems[field.name]}
          isLocked={Boolean(field.isLocked && row)}
          onChange={(value) => change(field.name, value)}
        />
      ))}
    </FormDialog>
  );
}

RecordFormDialog.propTypes = {
  title: PropTypes.string.isRequired,
  fields: PropTypes.arrayOf(recordFieldShape).isRequired,
  // The record to change; nothing to add a new one.
  row: PropTypes.shape({ id: PropTypes.number.isRequired }),
  successMessage: PropTypes.string.isRequired,
  // Rejects when it failed; the dialog then stays open and says why.
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
